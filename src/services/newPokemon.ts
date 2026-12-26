/** Adding a Pokémon to a project: its data, its evolution, and its place in the Pokédexes. */
import type { PokemonEntry } from "../types/pbsEntityTypes";
import { savePokemon } from "./pbsDistributor";
import { readPbsFiles } from "./pbsFiles";
import { parsePbsText } from "./pbsText";
import { loadPokemon } from "./pbsUnified";
import { keepSavePoint } from "./savePoints";
import { writeRawPbsFile } from "./tauriApi";

export interface NewPokemon {
  id: string;
  name: string;
  type1: string;
  type2: string;
  category: string;
  pokedex: string;
  /** The Pokémon its stats, moves and everything else start from. */
  base: string;
  /** What it evolves from, and how. */
  from: { species: string; method: "Level" | "Item" | "Happiness"; level: number; item: string } | null;
  /** Regional Pokédexes to add it to. */
  dexes: number[];
}

/** An ID from a name, in the way Essentials' own are: "Mr. Glide-On" is MRGLIDEON. */
export const idFrom = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").replace("♀", "fE").replace("♂", "mA")
  .replace(/[^A-Za-z0-9_]/g, "").replace(/^\d+/, "").replace(/[a-z]/g, (letter) => letter.toUpperCase());

export function whatIsWrong(pokemon: NewPokemon, taken: readonly string[]): string | null {
  if (!pokemon.name.trim()) return "Give it a name";
  if (!/^[A-Za-z_]\w*$/.test(pokemon.id)) return "Its ID needs letters or numbers from the English alphabet, starting with a letter";
  if (taken.some((id) => id.toUpperCase() === pokemon.id.toUpperCase())) return `There is already a ${pokemon.id}`;
  if (!pokemon.base) return "Choose a Pokémon to start from";
  if (pokemon.from && !pokemon.from.species) return "Choose what it evolves from";
  if (pokemon.from?.method === "Item" && !pokemon.from.item) return "Choose the item that evolves it";
  return null;
}

/** The new Pokémon's entry. What belongs to the first one alone is left behind. */
export function entryFor(pokemon: NewPokemon, base: PokemonEntry): PokemonEntry {
  return {
    ...structuredClone(base),
    id: pokemon.id, name: pokemon.name.trim(), sourceFile: undefined,
    type1: pokemon.type1, type2: pokemon.type2 && pokemon.type2 !== pokemon.type1 ? pokemon.type2 : undefined,
    category: pokemon.category.trim() || "???", pokedex: pokemon.pokedex.trim() || "???",
    evolutions: [], forms: [], metrics: undefined, generation: undefined, incense: undefined, offspring: undefined, wildItems: undefined,
    flags: base.flags?.filter((flag) => !/^(DefaultForm|InheritFormFromMother|InheritFormWithEverStone|HasGenderedSprites)/i.test(flag)),
  };
}

export function withNewPokemon(all: readonly PokemonEntry[], pokemon: NewPokemon): PokemonEntry[] {
  const base = all.find(({ id }) => id === pokemon.base);
  if (!base) throw new Error(`${pokemon.base} is no longer in the project`);
  if (all.some(({ id }) => id === pokemon.id)) throw new Error(`There is already a ${pokemon.id}`);
  const entry = entryFor(pokemon, base);
  const { from } = pokemon;
  // Last in the file, so last in the National Pokédex: nothing else changes its number.
  const parent = from ? all.findIndex(({ id }) => id === from.species) : -1;
  if (from && parent < 0) throw new Error(`${from.species} is no longer in the project`);
  if (!from) return [...all, entry];
  return [...all.map((one, index) => index === parent
    ? { ...one, evolutions: [...one.evolutions, { species: pokemon.id, method: from.method, parameter: from.method === "Level" ? String(from.level) : from.method === "Item" ? from.item : "" }] } : one), entry];
}

export interface Dex { number: number; species: string[] }
export function readDexes(text: string): Dex[] {
  const dexes: Dex[] = [];
  const { lines, sections } = parsePbsText(text);
  sections.forEach(({ header, line: start }, index) => {
    const end = sections[index + 1]?.line ?? lines.length;
    dexes.push({ number: Number(header), species: lines.slice(start + 1, end).flatMap(inLine) });
  });
  return dexes;
}
const inLine = (line: string) => line.replace(/#.*$/, "").split(",").map((part) => part.trim()).filter(Boolean);

/** Put a species in some Pokédexes: next to its earlier stage if that is there, otherwise last. */
export function addToDexes(text: string, id: string, after: string | null, dexes: readonly number[]): string {
  const { lines, sections, newline } = parsePbsText(text);
  const added = new Map<number, string>();
  sections.forEach(({ header, line: start }, index) => {
    if (!dexes.includes(Number(header))) return;
    const end = sections[index + 1]?.line ?? lines.length;
    const rows = Array.from({ length: end - start - 1 }, (_, i) => start + 1 + i).filter((row) => inLine(lines[row]).length);
    if (rows.some((row) => inLine(lines[row]).includes(id))) return;
    const beside = after ? rows.find((row) => inLine(lines[row]).includes(after)) : undefined;
    if (beside !== undefined) added.set(beside, lines[beside].replace(new RegExp(`(^|,)(\\s*)${after}(?=\\s*(,|#|$))`), `$&,${id}`));
    else {
      const last = rows.at(-1) ?? start;
      added.set(last, `${added.get(last) ?? lines[last]}\n${id}`);
    }
  });
  return lines.map((line, index) => added.get(index) ?? line).join("\n").replaceAll(/\r?\n/g, newline);
}

/** Write it into the project, on top of whatever the files say by now. */
export async function savePokemonData(projectPath: string, pokemon: NewPokemon, positions: { front: number; back: number }): Promise<void> {
  const all = withNewPokemon(await loadPokemon(projectPath), pokemon);
  const [dexFiles] = pokemon.dexes.length ? await readPbsFiles(projectPath, ["regional_dexes"]) : [[]];
  const dex = dexFiles.at(0);
  const next = dex && addToDexes(dex.text, pokemon.id, pokemon.from?.species ?? null, pokemon.dexes);
  await keepSavePoint(projectPath);
  await savePokemon(projectPath, all.map((one) => one.id !== pokemon.id ? one : {
    ...one, metrics: { frontSpriteOffset: [0, positions.front], backSpriteOffset: [0, positions.back], shadowX: 0, shadowSize: 2 },
  }));
  if (dex && next !== dex.text) await writeRawPbsFile(projectPath, dex.filename, next!);
}
