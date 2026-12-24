import type { PbsSection } from "../types/pbsTypes";
import { assertCurrentPbsLayout, normalizePbsHeader, parsePbsText } from "./pbsText";
import { listPbsFiles, readRawPbsFile } from "./tauriApi";

/**
 * From v21, Essentials reads extra files beside each main one: a pack can add
 * `pokemon_Gen_9_Pack.txt` next to `pokemon.txt`. A record in a later file
 * replaces one with the same ID in an earlier file.
 */

/** Every base name Essentials knows. The longest match claims a file. */
const BASE_NAMES = [
  "abilities", "battle_facility_lists", "berry_plants", "dungeon_parameters", "dungeon_tilesets", "encounters",
  "items", "map_connections", "map_metadata", "metadata", "moves", "phone", "pokemon", "pokemon_forms",
  "pokemon_metrics", "regional_dexes", "ribbons", "shadow_pokemon", "town_map", "trainer_types", "trainers", "types",
].sort((a, b) => b.length - a.length);

/** The base name a file adds to, or null for files read some other way. */
export function pbsBaseName(filename: string): string | null {
  const stem = filename.replace(/\.txt$/, "");
  return BASE_NAMES.find((base) => stem === base || stem.startsWith(`${base}_`)) ?? null;
}

/** v20 ignores extra files, and a backup copy there must not hide the real data.
 * These two files arrived in the same version as extra files. */
const readsExtraFiles = (files: readonly string[]) =>
  files.includes("dungeon_parameters.txt") || files.includes("dungeon_tilesets.txt");

/** Files the game reads for one kind of record, main file first. */
export function filesFor(base: string, files: readonly string[]): string[] {
  const main = `${base}.txt`;
  if (!readsExtraFiles(files)) return [main];
  return [main, ...files.filter((name) => name !== main && pbsBaseName(name) === base).sort()];
}

export interface PbsFileText { filename: string; text: string }

export async function readPbsFiles(projectPath: string, bases: readonly string[]): Promise<PbsFileText[][]> {
  const files = await listPbsFiles(projectPath);
  return Promise.all(bases.map((base) => Promise.all(filesFor(base, files).map(async (filename) =>
    ({ filename, text: await readRawPbsFile(projectPath, filename) })))));
}

/** Read one PBS file, refusing layouts this editor would misread. */
export function readPbsSections(filename: string, text: string): PbsSection[] {
  const parsed = parsePbsText(text);
  assertCurrentPbsLayout(filename, text, parsed);
  return parsed.sections;
}

/** All records from a set of files. `hidden` holds those a later file replaces. */
export function combineSections(files: readonly PbsFileText[]): { sections: PbsSection[]; hidden: PbsSection[] } {
  const all = files.flatMap(({ filename, text }, index) =>
    readPbsSections(filename, text).map((section) => ({ ...section, source: index ? filename : undefined })));
  if (files.length === 1) return { sections: all, hidden: [] };
  const lastSource = new Map(all.map((section) => [normalizePbsHeader(section.header), section.source]));
  const isHidden = (section: PbsSection) => lastSource.get(normalizePbsHeader(section.header)) !== section.source;
  return { sections: all.filter((section) => !isHidden(section)), hidden: all.filter(isHidden) };
}

/** Combined records of several kinds, in the order asked for. */
export async function loadPbsKinds(projectPath: string, ...bases: string[]): Promise<PbsSection[][]> {
  return (await readPbsFiles(projectPath, bases)).map((files) => combineSections(files).sections);
}
