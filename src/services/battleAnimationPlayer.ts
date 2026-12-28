/**
 * Plays an animation the way the game's own AnimationPlayer does, giving back
 * what to draw. Left out: masks, tiled backdrops, and the few run by scripts.
 */
import { isOn, isTimed, lastFrame, valueOf, type AnimationDoc, type Particle } from "./battleAnimation";

type Value = number | boolean | string;
type Values = Record<string, Value>;
interface Step { key: string; start: number; length: number; to: Value; ease: string; from?: Value; state?: "running" | "done" }
type Spot = [x: number, y: number];

export interface Drawn {
  /** A file under Graphics/Battle animations, or who it is. */
  graphic: string;
  battler: "User" | "Target" | null;
  x: number; y: number; z: number;
  zoomX: number; zoomY: number;
  angle: number; flip: boolean;
  opacity: number;
  /** RRGGBBAA, laid over it. */
  colour: string;
  tone: string;
  invert: boolean;
  frame: number;
  /** 0 as it is, 1 added to what is behind, 2 taken from it. */
  blend: number;
  /** For the whole screen rather than somebody on it. */
  screen: boolean;
}

/** Between the user and the target in an animation's own measure. */
const APART = [200, -200, -100];
/** The middle of each side's Pokémon, then its feet, on a screen of 512 by 384. */
export const SIDES: readonly { middle: Spot; feet: Spot }[] = [{ middle: [128, 208], feet: [128, 304] }, { middle: [384, 80], feet: [384, 176] }];

const DEFAULTS: Values = {
  x: 0, y: 0, r: 0, theta: 0, z: 0, zoomx: 100, zoomy: 100, angle: 0, flip: false, visible: false, opacity: 255,
  color: "00000000", tone: "+00+00+00+00", invertcolor: false, frame: 0, blending: 0,
  x2: 0, y2: 0, z2: 0, zoomx2: 100, zoomy2: 100, angle2: 0, flip2: false, opacity2: 0, color2: "00000000", tone2: "+00+00+00+00", invertcolor2: false, frame2: 0, blending2: 0,
  emitterx: 0, emittery: 0, emitterr: 0, emittertheta: 0, emitting: false,
  spawnx: 0, spawnxrange: 0, spawny: 0, spawnyrange: 0, spawnr: 0, spawnrrange: 0, spawntheta: 0, spawnthetarange: 0,
  emitspeed: 0, emitspeedrange: 0, emitdirection: 0, emitdirectionrange: 0, emitgravity: 0, emitgravityrange: 0, emitdeceleration: 0, emitdecelerationrange: 0,
  emitradiusxrange: 0, emitradiusyrange: 0, emitradiuszrange: 0, emitperiodx: 100, emitperiodxrange: 0, emitperiody: 100, emitperiodyrange: 0, emitperiodz: 100, emitperiodzrange: 0,
  emitclockwise: false, emitxmultiplier: 100, emitymultiplier: 100, emitzoffset: 0, emitzoomrange: 0, emitzoommultiplier: 100, emitzoomxrange: 0, emitzoomyrange: 0,
  emitangleoffset: 0, emitopacitymultiplier: 100,
  spawnxoffset: 0, spawnxmultiplier: 100, spawnyoffset: 0, spawnymultiplier: 100, spawnroffset: 0, spawnrmultiplier: 100, spawnthetaoffset: 0, radiusx: 0, radiusy: 0, radiusz: 0,
};
/** Belong to the emitter itself. Everything else is about each thing it sends out. */
const ofEmitter = (key: string) => /^(emit|spawn)/.test(key) && !/^spawn(x|y|r|theta)(offset|multiplier)$/.test(key);
const propertyOf = (key: string) => key.replace(/^(Set|Move)/, "").toLowerCase();
const isPlaced = (key: string, polar: boolean) => polar ? key !== "x" && key !== "y" : key !== "r" && key !== "theta";

const radians = (degrees: number) => degrees * Math.PI / 180;
export function ease(kind: string, from: number, to: number, length: number, start: number, now: number): number {
  if (now <= start) return from;
  if (now >= start + length) return to;
  const at = (now - start) / length, change = to - from;
  switch (kind.toLowerCase()) {
    case "easein": return Math.round(from + change * at * at);
    case "easeout": return Math.round(from + change * (1 - (1 - at) ** 2));
    case "easeboth": return Math.round(from + change * (at < 0.5 ? at * at * 2 : 1 - (2 - 2 * at) ** 2 / 2));
    default: return Math.trunc(from + change * at);
  }
}
const between = (step: Step, now: number): Value => {
  const { from, to } = step;
  if (typeof to !== "string" || typeof from !== "string") return ease(step.ease, Number(from), Number(to), step.length, step.start, now);
  if (/^[+-]/.test(to)) return (to.match(/[+-]\w\w/g) ?? []).map((part, index) => {
    const value = ease(step.ease, parseInt(from.slice(index * 3, index * 3 + 3), 16) || 0, parseInt(part, 16), step.length, step.start, now);
    return `${value < 0 ? "-" : "+"}${Math.abs(value).toString(16).padStart(2, "0")}`;
  }).join("");
  return [0, 2, 4, 6].map((at) => ease(step.ease, parseInt(from.slice(at, at + 2), 16) || 0, parseInt(to.slice(at, at + 2), 16) || 0, step.length, step.start, now).toString(16).padStart(2, "0")).join("");
};

function stepsOf(particle: Particle): Step[] {
  const polar = isOn(particle.fields, "PolarCoordinates");
  return particle.fields.filter(({ key }) => /^(Set|Move)/.test(key)).map(({ key, value }) => {
    const parts = value.split(",").map((part) => part.trim()), moving = key.startsWith("Move");
    const text = parts[moving ? 2 : 1] ?? "", property = propertyOf(key), usual = DEFAULTS[property];
    return {
      key: property, start: parseInt(parts[0], 10) || 0, length: moving ? parseInt(parts[1], 10) || 0 : 0, ease: parts[3] ?? "Linear",
      to: typeof usual === "boolean" ? /^(true|t|yes|y)$/i.test(text) : typeof usual === "string" ? text : parseInt(text, 10) || 0,
    };
  }).filter(({ key }) => key in DEFAULTS && isPlaced(key, polar));
}
const run = (steps: Step[], values: Values, now: number, onSet?: (step: Step) => void) => {
  for (const step of steps) {
    if (step.start > now || step.state === "done") continue;
    if (!step.length) { values[step.key] = step.to; step.state = "done"; onSet?.(step); continue; }
    if (!step.state) { step.from = values[step.key]; step.state = "running"; }
    values[step.key] = between(step, now);
    if (now >= step.start + step.length) step.state = "done";
  }
};

/** The same every time, so that going back and forth shows the same thing. */
function dice(seed: number) {
  let state = seed;
  return () => { state = Math.imul(state ^ state >>> 15, 2246822519) + 0x9e3779b9 | 0; return ((state ^ state >>> 13) >>> 0) / 4294967296; };
}

interface Sent { type: string; start: number; speedX: number; speedY: number; speed: number; direction: number; gravity: number; deceleration: number; slowX: number; slowY: number; period: number[]; radius: number[]; zoom: number; zoomX: number; zoomY: number; clockwise: boolean; z: number; angle: number; timesX: number; timesY: number; timesZoom: number; timesOpacity: number }
interface Sprite { particle: Particle; values: Values; steps: Step[]; sent: Sent | null; at: { emitter: Spot; spawn: Spot; /** The spawn point as a distance and direction, where that is how it was given. */ polar?: Spot; angle: number }; invertAngle: boolean; flipped: boolean }

export class AnimationPlayer {
  readonly seconds: number;
  private readonly doc: AnimationDoc;
  private readonly fps: number;
  /** 0 on the player's side, 1 on the foe's. */
  private readonly user: number;
  private sprites: Sprite[] = [];
  private emitters: { particle: Particle; values: Values; steps: Step[]; each: Step[]; next: number; gap: number }[] = [];
  private time = 0;
  private random = dice(1);

  constructor(doc: AnimationDoc, foeUses: boolean) {
    this.doc = doc;
    this.user = foeUses ? 1 : 0;
    this.fps = Number(valueOf(doc.fields, "FPS")) || 20;
    this.seconds = Math.max(0, ...doc.particles.map((particle) => {
      const emitting = particle.fields.filter(({ key }) => key === "SetEmitting");
      if ((valueOf(particle.fields, "Emitter") ?? "None") === "None") return lastFrame(particle);
      if (!emitting.length) return 0;
      const each = particle.fields.filter(({ key }) => isTimed(key) && !ofEmitter(propertyOf(key))).map(({ value }) => parseInt(value, 10) || 0);
      return Math.max(...emitting.map(({ value }) => parseInt(value, 10) || 0)) + lastFrame(particle, (key) => !ofEmitter(propertyOf(key))) - Math.min(...each, Infinity);
    }).filter(Number.isFinite)) / this.fps;
    this.start();
  }

  private start() {
    this.time = 0;
    this.random = dice(7);
    this.sprites = [];
    this.emitters = [];
    for (const particle of this.doc.particles) {
      if (particle.name === "SE") continue;
      const steps = stepsOf(particle).map((step) => ({ ...step, start: step.start / this.fps, length: step.length / this.fps }));
      const emits = valueOf(particle.fields, "Emitter") ?? "None";
      if (emits !== "None") {
        const each = steps.filter(({ key }) => !ofEmitter(key)), first = each.length ? Math.min(...each.map((step) => step.start)) : 0;
        this.emitters.push({ particle, values: { ...DEFAULTS }, steps: steps.filter(({ key }) => ofEmitter(key)), each: each.map((step) => ({ ...step, start: step.start - first })), next: -1, gap: 1 / (Number(valueOf(particle.fields, "EmitterRate")) || 1) });
        continue;
      }
      const isBattler = particle.name === "User" || particle.name === "Target";
      const values: Values = { ...DEFAULTS, visible: isBattler };
      if (!isBattler && steps.length) steps.unshift({ key: "visible", start: Math.min(...steps.map((step) => step.start)), length: 0, to: true, ease: "" });
      this.sprites.push({ particle, values, steps, sent: null, at: { emitter: [0, 0], spawn: [0, 0], angle: this.firstAngle(particle, null) + this.spread(particle, "RandomAngleRange") }, invertAngle: isOn(particle.fields, "RandomInvertAngle"), flipped: isOn(particle.fields, "RandomInvertFlip") });
    }
  }

  private between(least: number, most: number) { return Math.round(least + this.random() * (most - least)); }
  private spread(particle: Particle, key: string) { const range = Number(valueOf(particle.fields, key)) || 0; return range ? this.between(-range, range) : 0; }
  private frameOf(particle: Particle) { const most = Number(valueOf(particle.fields, "RandomFrameMax")) || 0; return most ? this.between(0, most) : 0; }

  /** Where a particle is measured from: nobody, one side, or a line between the two. */
  private focus(particle: Particle): Spot[] | null {
    const [user, target] = [SIDES[this.user], SIDES[1 - this.user]];
    switch (valueOf(particle.fields, "Focus") ?? (particle.name === "User" || particle.name === "Target" ? particle.name : "Foreground")) {
      case "User": return [user.middle];
      case "UserPosition": case "UserSideForeground": case "UserSideBackground": return [user.feet];
      case "Target": return [target.middle];
      case "TargetPosition": case "TargetSideForeground": case "TargetSideBackground": case "NonUserSideForeground": case "NonUserSideBackground": return [target.feet];
      case "UserAndTarget": return [user.middle, target.middle];
      case "UserPositionAndTarget": return [user.feet, target.middle];
      case "UserAndTargetPosition": case "UserAndOtherSide": return [user.middle, target.feet];
      case "UserPositionAndTargetPosition": return [user.feet, target.feet];
      default: return null;
    }
  }
  private depth(particle: Particle, z: number): number {
    const side = (which: number) => 1000 + (which === 0 ? 100 : -100), [user, target] = [side(this.user), side(1 - this.user)];
    const focus = valueOf(particle.fields, "Focus") ?? particle.name;
    const mix = (from: number, to: number) => z >= 0 ? from + (from > to ? z : -z) : z <= APART[2] ? to + (from > to ? z : -z) + APART[2] : from + Math.trunc(z / APART[2] * (to - from));
    switch (focus) {
      case "Midground": return 1000 + z;
      case "Background": return z;
      case "User": case "UserPosition": return user + z;
      case "Target": case "TargetPosition": return target + z;
      case "UserSideForeground": return (this.user ? 1000 : 2000) + z;
      case "UserSideBackground": return (this.user ? 0 : 1000) + z;
      case "TargetSideForeground": case "NonUserSideForeground": return (this.user ? 2000 : 1000) + z;
      case "TargetSideBackground": case "NonUserSideBackground": return (this.user ? 1000 : 0) + z;
      case "UserAndOtherSide": return mix(user, this.user ? 2000 : 1000);
      case "UserAndTarget": case "UserPositionAndTarget": case "UserAndTargetPosition": case "UserPositionAndTargetPosition": return mix(user, target);
      default: return 2000 + z;
    }
  }
  private place(focus: Spot[] | null, x: number, y: number): Spot {
    if (!focus) return [x, y];
    if (focus.length === 1) return [x + focus[0][0], y + focus[0][1]];
    return [focus[0][0] + Math.trunc(x / APART[0] * (focus[1][0] - focus[0][0])), focus[0][1] + Math.trunc(y / APART[1] * (focus[1][1] - focus[0][1]))];
  }
  /** Mirrored when the foe is the one it happens to. */
  private mirrored(particle: Particle, key: string): boolean {
    const focus = valueOf(particle.fields, "Focus") ?? particle.name;
    if (!isOn(particle.fields, key)) return false;
    if (key !== "FoeInvertZ" && (this.focus(particle)?.length ?? 0) > 1 && focus !== "UserAndOtherSide") return false;
    const about = /^Target/.test(focus) ? 1 - this.user : /User/.test(focus) ? this.user : isOn(this.doc.fields, "NoUser") ? 0 : this.user;
    return about === 1;
  }
  private angleTo(particle: Particle, [x, y]: Spot): number {
    const focus = this.focus(particle), to = focus?.at(-1) ?? [0, 0], [fromX, fromY] = this.place(focus, x, y);
    return (-Math.atan2(to[1] - fromY, to[0] - fromX) * 180 / Math.PI + 360) % 360;
  }
  private firstAngle(particle: Particle, spawn: Spot | null): number {
    const kind = valueOf(particle.fields, "InitialAngle") ?? "None", emitter = spawn !== null;
    if (!/^(Target|.*User)/.test(valueOf(particle.fields, "Focus") ?? "")) return 0;
    const set = (key: string) => { const found = particle.fields.find((field) => field.key === `Set${key}`); return found ? parseInt(found.value.split(",")[1], 10) || 0 : 0; };
    if (kind === "ParticleToFocus") return this.angleTo(particle, spawn ?? [set("X"), set("Y")]);
    if (kind === "EmitterToFocus" && emitter) return this.angleTo(particle, [set("EmitterX"), set("EmitterY")]);
    return 0;
  }

  private emit(emitter: (typeof this.emitters)[number], start: number) {
    const { particle, values } = emitter, { fields } = particle;
    const value = (key: string) => Number(values[key]);
    const about = (key: string) => { const range = value(`${key}range`); return value(key) + (range > 0 ? this.between(-range, range) : 0); };
    const times = (key: string) => { const range = value(key); return ((range > 0 ? this.between(-range, range) : range) + 100) / 100; };
    const direction = about("emitdirection"), speed = about("emitspeed"), deceleration = about("emitdeceleration");
    const speedX = speed * Math.cos(radians(direction)), speedY = -speed * Math.sin(radians(direction));
    const sent: Sent = {
      type: valueOf(fields, "Emitter") ?? "NoMovement", start, speed, speedX, speedY, direction, gravity: about("emitgravity"), deceleration,
      slowX: deceleration * Math.abs(Math.cos(radians(direction))) * (speedX > 0 ? -1 : 1), slowY: deceleration * Math.abs(Math.sin(radians(direction))) * (speedY > 0 ? -1 : 1),
      period: ["x", "y", "z"].map((axis) => about(`emitperiod${axis}`) / 100), radius: ["x", "y", "z"].map((axis) => times(`emitradius${axis}range`)),
      zoom: times("emitzoomrange"), zoomX: times("emitzoomxrange"), zoomY: times("emitzoomyrange"), clockwise: !!values.emitclockwise,
      z: value("emitzoffset"), angle: value("emitangleoffset"), timesX: value("emitxmultiplier") / 100, timesY: value("emitymultiplier") / 100,
      timesZoom: value("emitzoommultiplier") / 100, timesOpacity: value("emitopacitymultiplier") / 100,
    };
    let polar: Spot | undefined, spawn: Spot = [0, 0], from: Spot = [value("emitterx"), value("emittery")];
    if (isOn(fields, "EmitterSpawnPolarCoordinates")) {
      const r = about("spawnr"), theta = about("spawntheta");
      polar = [r, theta];
      spawn = [Math.round(r * Math.cos(radians(theta))), Math.round(-r * Math.sin(radians(theta)))];
    } else spawn = [about("spawnx"), about("spawny")];
    if (isOn(fields, "EmitterPositionPolarCoordinates")) from = [Math.round(value("emitterr") * Math.cos(radians(value("emittertheta")))), Math.round(-value("emitterr") * Math.sin(radians(value("emittertheta"))))];
    const invertAngle = isOn(fields, "RandomInvertAngle") && this.random() < 0.5, flipped = isOn(fields, "RandomInvertFlip") && this.random() < 0.5;
    let angle = this.firstAngle(particle, spawn);
    if (valueOf(fields, "InitialAngle") === "EmittedDirection") {
      const aimed = fields.some(({ key }) => /^(Set|Move)EmitDirection(Range)?$/.test(key));
      angle = (aimed ? direction : Math.round(Math.atan2(-spawn[1], spawn[0]) * 180 / Math.PI)) * (invertAngle ? -1 : 1);
      if (sent.timesX !== 1 || sent.timesY !== 1) angle = Math.atan2(Math.sin(radians(angle)) * sent.timesY, Math.cos(radians(angle)) * sent.timesX) * 180 / Math.PI;
    }
    const steps = emitter.each.map((step) => ({ ...step, start: step.start + start }));
    if (steps.length) steps.unshift({ key: "visible", start, length: 0, to: true, ease: "" });
    this.sprites.push({ particle, values: { ...DEFAULTS, frame: this.frameOf(particle) }, steps, sent, at: { emitter: from, spawn, polar, angle: angle + this.spread(particle, "RandomAngleRange") }, invertAngle, flipped });
  }

  /** What is on the screen at a time, in seconds, back to front. */
  at(seconds: number): Drawn[] {
    if (seconds < this.time) this.start();
    // In the game's own steps, as some of it depends on what came before.
    while (this.time < seconds) { this.time = Math.min(seconds, this.time + 1 / 60); this.tick(); }
    if (!seconds) this.tick();
    return [...this.sprites.flatMap((sprite) => this.draw(sprite)), ...this.bystanders()].sort((a, b) => a.z - b.z);
  }
  /** A Pokémon the animation says nothing about just stands there. */
  private bystanders(): Drawn[] {
    return (["User", "Target"] as const).filter((who) => !this.doc.particles.some(({ name }) => name === who)).map((who) => {
      const side = who === "User" ? this.user : 1 - this.user, [x, y] = SIDES[side].middle;
      return { graphic: "", battler: who, x, y, z: side ? 900 : 1100, zoomX: 1, zoomY: 1, angle: 0, flip: false, opacity: 255, colour: "00000000", tone: "+00+00+00+00", invert: false, frame: 0, blend: 0, screen: false };
    });
  }
  private tick() {
    const now = this.time;
    for (const emitter of this.emitters) {
      run(emitter.steps, emitter.values, now, (step) => { if (step.key === "emitting" && step.to) emitter.next = step.start; });
      while (emitter.next >= 0 && emitter.next <= now) {
        if (emitter.values.emitting) for (let i = Number(valueOf(emitter.particle.fields, "EmitterIntensity")) || 1; i > 0; i--) this.emit(emitter, emitter.next);
        else { emitter.next = -1; break; }
        emitter.next += emitter.gap;
      }
    }
    for (const sprite of this.sprites) run(sprite.steps, sprite.values, now);
  }

  private draw({ particle, values, sent, at, invertAngle, flipped }: Sprite): Drawn[] {
    if (!values.visible) return [];
    const { fields } = particle, value = (key: string) => Number(values[key]), focus = this.focus(particle);
    let x = value("x"), y = value("y"), z = value("z");
    if (isOn(fields, "PolarCoordinates")) { x = Math.round(value("r") * Math.cos(radians(value("theta")))); y = Math.round(-value("r") * Math.sin(radians(value("theta")))); }
    if (sent) {
      const time = this.time - sent.start, turned = (axis: number) => radians(sent.direction + 360 * time / sent.period[axis] * (sent.clockwise && axis !== 1 ? -1 : 1));
      if (sent.type === "Straight") { x += sent.speedX * time; y += sent.speedY * time; }
      if (sent.type === "Projectile") { x += sent.speedX * time; y += sent.speedY * time + sent.gravity * time * time / 2; }
      if (sent.type === "Dampened") {
        const until = sent.deceleration > 0 ? Math.min(time, Math.abs(sent.speed / sent.deceleration)) : time;
        x += sent.speedX * until + sent.slowX * until * until / 2;
        y += sent.speedY * until + sent.slowY * until * until / 2;
      }
      if (sent.type === "Helix") {
        if (sent.period[0]) x += value("radiusx") * sent.radius[0] * Math.sin(turned(0));
        y += sent.speed * time;
        if (sent.period[2]) z += value("radiusz") * sent.radius[2] * Math.cos(turned(2));
      }
      if (sent.type === "Polar") {
        if (sent.period[0]) x += value("radiusx") * sent.radius[0] * Math.cos(turned(0));
        if (sent.period[1]) y -= value("radiusy") * sent.radius[1] * Math.sin(turned(1));
      }
      let [spawnX, spawnY] = at.spawn;
      if (at.polar && (value("spawnroffset") || value("spawnthetaoffset") || value("spawnrmultiplier") !== 100)) {
        const r = (at.polar[0] + value("spawnroffset")) * value("spawnrmultiplier") / 100, theta = radians(at.polar[1] + value("spawnthetaoffset"));
        [spawnX, spawnY] = [r * Math.cos(theta), -r * Math.sin(theta)];
      }
      x = (x + (spawnX + value("spawnxoffset")) * value("spawnxmultiplier") / 100 + at.emitter[0]) * sent.timesX;
      y = (y + (spawnY + value("spawnyoffset")) * value("spawnymultiplier") / 100 + at.emitter[1]) * sent.timesY;
      z += sent.z;
    }
    if (this.mirrored(particle, "FoeInvertX")) x = -x;
    if (this.mirrored(particle, "FoeInvertY")) y = -y;
    if (this.mirrored(particle, "FoeInvertZ")) z = (focus?.length ?? 0) > 1 ? APART[2] - z : -z;
    const [placeX, placeY] = this.place(focus, x, y);
    const zoom = sent ? sent.timesZoom * sent.zoom : 1;
    let angle = value("angle") + at.angle + (sent?.angle ?? 0);
    if (valueOf(fields, "InitialAngle") === "AlwaysParticleToFocus" && focus) {
      const to = focus.at(-1)!;
      angle = -Math.atan2(to[1] - placeY, to[0] - placeX) * 180 / Math.PI + at.angle + value("angle");
    }
    if (invertAngle) angle = -angle;
    const graphic = valueOf(fields, "Graphic") ?? "", who = particle.name === "User" || /^USER/.test(graphic) ? "User" : particle.name === "Target" || /^TARGET/.test(graphic) ? "Target" : null;
    const first: Drawn = {
      graphic, battler: who, x: placeX, y: placeY, z: this.depth(particle, z),
      zoomX: value("zoomx") * zoom * (sent?.zoomX ?? 1) / 100, zoomY: value("zoomy") * zoom * (sent?.zoomY ?? 1) / 100, angle,
      flip: (!!values.flip !== this.mirrored(particle, "FoeFlip")) !== flipped, opacity: value("opacity") * (sent?.timesOpacity ?? 1),
      colour: String(values.color), tone: String(values.tone), invert: !!values.invertcolor, frame: Math.floor(value("frame")), blend: value("blending"), screen: !focus,
    };
    if (!isOn(fields, "SecondLayer")) return [first];
    return [first, {
      ...first, x: placeX + value("x2"), y: placeY + value("y2"), z: first.z + value("z2") + 0.5, zoomX: first.zoomX * value("zoomx2") / 100, zoomY: first.zoomY * value("zoomy2") / 100,
      angle: angle + value("angle2") * (invertAngle ? -1 : 1), flip: first.flip !== !!values.flip2, opacity: first.opacity + value("opacity2") * (sent?.timesOpacity ?? 1),
      colour: String(values.color2), tone: String(values.tone2), invert: first.invert !== !!values.invertcolor2, frame: Math.floor(value("frame2")), blend: value("blending2"),
    }];
  }
}
