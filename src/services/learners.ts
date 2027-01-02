/** Which Pokémon can learn a move from a TM or a move tutor. Essentials keeps both in `TutorMoves`. */
import { normalizePbsHeader, mergePbsText } from "./pbsText";
import { combineSections, readPbsFiles, readPbsSections } from "./pbsFiles";
import { writeRawPbsFile } from "./tauriApi";
import type { PbsSection } from "../types/pbsTypes";

export interface Learner {
  /** The record it is kept in, such as `PIKACHU` or `VULPIX,1`. */
  key: string;
  name: string;
  types: string[];
  knows: boolean;
}

const FIELD = "TutorMoves";
const value = (section: PbsSection, key: string) => section.fields.find((field) => field.key === key)?.value ?? "";
const list = (section: PbsSection, key: string) => value(section, key).split(",").map((one) => one.trim()).filter(Boolean);

/** Every Pokémon, and each form that has a list of its own. Other forms use their species' list. */
export async function readLearners(projectPath: string, move: string): Promise<Learner[]> {
  const [pokemon, forms] = (await readPbsFiles(projectPath, ["pokemon", "pokemon_forms"])).map((files) => combineSections(files).sections);
  const species = new Map(pokemon.map((section) => [normalizePbsHeader(section.header), section]));
  const own = new Map<string, Learner[]>();
  for (const section of forms) {
    if (!section.fields.some(({ key }) => key === FIELD)) continue;
    const key = normalizePbsHeader(section.header), [id, form] = key.split(",");
    const base = species.get(id);
    if (!base) continue;
    const types = list(section, "Types");
    own.set(id, [...own.get(id) ?? [], {
      key, name: `${value(base, "Name") || id} (${value(section, "FormName") || `form ${form}`})`,
      types: types.length ? types : list(base, "Types"), knows: list(section, FIELD).includes(move),
    }]);
  }
  return [...species].flatMap(([key, section]) => [
    { key, name: value(section, "Name") || key, types: list(section, "Types"), knows: list(section, FIELD).includes(move) },
    ...own.get(key) ?? [],
  ]);
}

/** One file with the move added to or taken from some records. Nothing else in it changes. */
export function teachIn(filename: string, text: string, move: string, changes: ReadonlyMap<string, boolean>): string {
  const before = readPbsSections(filename, text);
  let changed = false;
  const after = before.map((section) => {
    const learns = changes.get(normalizePbsHeader(section.header));
    const moves = list(section, FIELD);
    if (learns === undefined || learns === moves.includes(move)) return section;
    changed = true;
    const next = learns ? [...moves, move] : moves.filter((one) => one !== move);
    const at = section.fields.findIndex(({ key }) => key === FIELD);
    const fields = section.fields.filter((_, index) => index !== at);
    if (next.length) fields.splice(at < 0 ? fields.length : at, 0, { key: FIELD, value: next.join(",") });
    return { ...section, fields };
  });
  return changed ? mergePbsText(text, before, after).text : text;
}

export async function teachMove(projectPath: string, move: string, changes: ReadonlyMap<string, boolean>): Promise<void> {
  const files = (await readPbsFiles(projectPath, ["pokemon", "pokemon_forms"])).flat();
  // All of it is worked out before the first file is written.
  const writes = files.map(({ filename, text }) => ({ filename, text, next: teachIn(filename, text, move, changes) }));
  for (const { filename, text, next } of writes) if (next !== text) await writeRawPbsFile(projectPath, filename, next);
}
