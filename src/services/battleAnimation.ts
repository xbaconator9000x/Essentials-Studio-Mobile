/**
 * The battle animations of Essentials v22. Each is a text file: what it is for,
 * then a list of particles, each with things that happen to it at given frames.
 */
export interface AnimationField { key: string; value: string }
export interface Particle { name: string; fields: AnimationField[] }
export interface AnimationDoc {
  /** Lines before the heading: the byte order mark and the usual comment. */
  intro: string[];
  kind: "Move" | "OppMove" | "Common" | "OppCommon";
  /** A move's ID, or the name of a common animation such as `Burn`. */
  id: string;
  /** Which hit it is for, when a move has more than one. */
  version: number;
  fields: AnimationField[];
  particles: Particle[];
}

const KINDS = ["Move", "OppMove", "Common", "OppCommon"] as const;
const INTRO = ["\ufeff# See the documentation on the wiki to learn how to edit this file.", "#-------------------------------"];

const isHeading = (line: string) => /^\s*\[.+\]\s*$/.test(line.replace(/^\ufeff/, ""));

/** Every animation in a file: one for each hit of some moves. Throws when it holds something this cannot write back. */
export function parseAnimations(text: string): AnimationDoc[] {
  const docs: AnimationDoc[] = [];
  let notes: string[] = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  while (lines.length && !lines.at(-1)!.trim()) lines.pop();
  for (const line of lines) {
    const plain = line.replace(/^\ufeff/, "").trim(), doc = docs.at(-1);
    if (isHeading(line)) {
      const [kind, id = "", version = ""] = plain.slice(1, -1).split(",").map((part) => part.trim());
      const known = KINDS.find((one) => one.toLowerCase() === kind.toLowerCase());
      if (!known || !id) throw new Error(`[${kind}] is not a kind of animation this knows`);
      docs.push({ intro: notes, kind: known, id, version: Number(version) || 0, fields: [], particles: [] });
      notes = [];
      continue;
    }
    // What comes before a heading is kept with it.
    if (!doc || !plain || plain.startsWith("#")) { notes.push(line); continue; }
    if (notes.some((note) => note.trim())) throw new Error("It has notes among its lines, which only the text view keeps");
    notes = [];
    const particle = /^<\s*(.+?)\s*>$/.exec(plain), field = /^(\w+)\s*=\s*(.*)$/.exec(plain);
    if (particle) doc.particles.push({ name: particle[1], fields: [] });
    else if (field) (doc.particles.at(-1)?.fields ?? doc.fields).push({ key: field[1], value: field[2] });
    else throw new Error(`This line is not understood: ${plain}`);
  }
  if (!docs.length) throw new Error("It has no heading such as [Move,TACKLE]");
  if (notes.some((note) => note.trim())) throw new Error("It has notes after its last line, which only the text view keeps");
  return docs;
}

export const writeAnimations = (docs: readonly AnimationDoc[], newline = "\n"): string => [...docs.flatMap(({ intro, kind, id, version, fields, particles }) => [
  ...intro, `[${kind},${id}${version ? `,${version}` : ""}]`,
  ...fields.map(({ key, value }) => `${key} = ${value}`),
  ...particles.flatMap((particle) => [`<${particle.name}>`, ...particle.fields.map(({ key, value }) => `    ${key} = ${value}`)]),
]), ""].join(newline);

export const valueOf = (fields: readonly AnimationField[], key: string) => fields.filter((field) => field.key === key).at(-1)?.value;
export const isOn = (fields: readonly AnimationField[], key: string) => /^(true|t|yes|y)$/i.test(valueOf(fields, key) ?? "");
/** Put in, change or, without a value, take out a setting. New ones go before anything that happens over time. */
export function withValue(fields: readonly AnimationField[], key: string, value: string | undefined): AnimationField[] {
  const at = fields.findIndex((field) => field.key === key);
  if (at >= 0) return value === undefined ? fields.filter((field) => field.key !== key) : fields.map((field) => field.key === key ? { key, value } : field);
  if (value === undefined) return [...fields];
  const timed = fields.findIndex((field) => isTimed(field.key)), place = timed < 0 ? fields.length : timed;
  return [...fields.slice(0, place), { key, value }, ...fields.slice(place)];
}

export const isTimed = (key: string) => /^(Set|Move)[A-Z]|^Play/.test(key);
const isMove = (key: string) => /^Move[A-Z]/.test(key);
/** The game writes who a move hits, who uses it, and sounds as particles with these names. */
export const isFixed = ({ name }: Particle) => name === "User" || name === "Target" || name === "SE";
export const isEmitter = ({ fields }: Particle) => (valueOf(fields, "Emitter") ?? "None") !== "None";

/** Everything that happens to a particle, that many frames later, or sooner where there is room. */
export function shiftParticle(particle: Particle, by: number): Particle {
  const first = Math.min(...particle.fields.filter(({ key }) => isTimed(key)).map(({ value }) => parseInt(value, 10) || 0));
  if (!Number.isFinite(first)) return particle;
  const step = Math.max(by, -first);
  return !step ? particle : { ...particle, fields: particle.fields.map((field) => isTimed(field.key)
    ? { ...field, value: field.value.replace(/^\s*\d+/, (frame) => String(parseInt(frame, 10) + step)) } : field) };
}

/** Make a particle bigger or smaller all the way through. */
export function scaleParticle(particle: Particle, by: number): Particle {
  const sized = (field: AnimationField): AnimationField => {
    const found = /^(Set|Move)Zoom([XY])$/.exec(field.key);
    if (!found) return field;
    const parts = field.value.split(","), at = found[1] === "Move" ? 2 : 1;
    parts[at] = String(Math.max(0, Math.round((parseInt(parts[at], 10) || 0) * by)));
    return { ...field, value: parts.join(",") };
  };
  let { fields } = particle;
  const times = fields.filter(({ key }) => isTimed(key)).map(({ value }) => parseInt(value, 10) || 0);
  if (!times.length) return particle;
  fields = fields.map(sized);
  // One that never said its size has always been at 100.
  for (const axis of ["Y", "X"]) if (!fields.some(({ key }) => key === `SetZoom${axis}`)) {
    const at = fields.findIndex(({ key }) => isTimed(key));
    fields = [...fields.slice(0, at), { key: `SetZoom${axis}`, value: `${Math.min(...times)},${Math.round(100 * by)}` }, ...fields.slice(at)];
  }
  return { ...particle, fields };
}

const COLOURS = /^(Set|Move)Color2?$/;
const colourAt = (key: string) => key.startsWith("Move") ? 2 : 1;
/** The colours laid over a particle, most used first, without how strong each is. */
export function coloursOf(doc: AnimationDoc): string[] {
  const counts = new Map<string, number>();
  for (const { fields } of doc.particles) for (const { key, value } of fields) {
    if (!COLOURS.test(key)) continue;
    const colour = value.split(",")[colourAt(key)]?.trim().slice(0, 6).toUpperCase();
    if (colour?.length === 6) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([colour]) => colour);
}
/** Change one colour for another all through, keeping how strong it is each time. */
export function recolourAnimation(doc: AnimationDoc, from: string, to: string): AnimationDoc {
  return { ...doc, particles: doc.particles.map((particle) => ({ ...particle, fields: particle.fields.map((field) => {
    if (!COLOURS.test(field.key)) return field;
    const parts = field.value.split(","), at = colourAt(field.key);
    if (parts[at]?.trim().slice(0, 6).toUpperCase() !== from) return field;
    parts[at] = to + parts[at].trim().slice(6);
    return { ...field, value: parts.join(",") };
  }) })) };
}

export interface AnimationSound { frame: number; key: string; name: string; volume: number; pitch: number }
export function soundsOf(doc: AnimationDoc): AnimationSound[] {
  return doc.particles.filter(({ name }) => name === "SE").flatMap(({ fields }) => fields.filter(({ key }) => key.startsWith("Play")).map(({ key, value }) => {
    const parts = value.split(",").map((part) => part.trim()), cry = key !== "Play";
    const [volume, pitch] = cry ? parts.slice(1) : parts.slice(2);
    return { key, frame: parseInt(parts[0], 10) || 0, name: cry ? "" : parts[1] ?? "", volume: Number(volume) || 100, pitch: Number(pitch) || 100 };
  }));
}
export function withSounds(doc: AnimationDoc, sounds: readonly AnimationSound[]): AnimationDoc {
  const fields = [...sounds].sort((a, b) => a.frame - b.frame).map(({ key, frame, name, volume, pitch }) => {
    const parts = [String(frame), ...(key === "Play" ? [name] : [])];
    if (volume !== 100 || pitch !== 100) parts.push(String(volume));
    if (pitch !== 100) parts.push(String(pitch));
    return { key, value: parts.join(",") };
  });
  const others = doc.particles.filter(({ name }) => name !== "SE");
  return { ...doc, particles: fields.length ? [...others, { name: "SE", fields }] : others };
}

/** A name for the file of a copy: the move's own, in the folder of its type, as the game's are. */
export function animationPath(folder: string, name: string, taken: ReadonlySet<string>): string {
  const plain = name.replace(/[\\/:*?"<>|.]+/g, "").trim() || "Animation";
  const lower = new Set([...taken].map((path) => path.toLowerCase()));
  for (let number = 1; ; number++) {
    const path = `${folder ? `${folder}/` : ""}${plain}${number > 1 ? ` ${number}` : ""}.txt`;
    if (!lower.has(path.toLowerCase())) return path;
  }
}
export const freshAnimation = (doc: AnimationDoc, id: string, name: string): AnimationDoc =>
  ({ ...structuredClone(doc), intro: INTRO, kind: "Move", id, version: 0, fields: withValue(doc.fields, "Name", name) });

/** Frames between the first thing that happens and the last. */
export const lastFrame = (particle: Particle, only?: (key: string) => boolean) => Math.max(0, ...particle.fields
  .filter(({ key }) => isTimed(key) && (!only || only(key)))
  .map(({ key, value }) => { const [frame, length] = value.split(",").map((part) => parseInt(part, 10) || 0); return frame + (isMove(key) ? length : 0); }));
