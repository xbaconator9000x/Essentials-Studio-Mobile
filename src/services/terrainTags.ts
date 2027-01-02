/** What each terrain tag number means in a game. */
import { loadAllScriptSources } from "./tauriApi";

export interface TerrainTag { id: number; name: string }

/** The ones Essentials v19 to v21 come with. */
const KNOWN = ["None", "Ledge", "Grass", "Sand", "Rock", "DeepWater", "StillWater", "Water", "Waterfall", "WaterfallCrest",
  "TallGrass", "UnderwaterGrass", "Ice", "Neutral", "SootGrass", "Bridge", "Puddle", "NoEffect"];
const CLEARER: Record<string, string> = { None: "Nothing special", Grass: "Grass (wild Pokémon)", TallGrass: "Very tall grass", DeepWater: "Deep water (dive)", NoEffect: "No effect" };
const words = (id: string) => CLEARER[id] ?? id.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`);

export const USUAL_TAGS: readonly TerrainTag[] = KNOWN.map((name, id) => ({ id, name: words(name) }));

/** Tags the scripts set up, so a newer Essentials or a game's own tags are there too. */
export function tagsIn(sources: Iterable<string>): TerrainTag[] {
  const found = new Map<number, string>();
  for (const source of sources) {
    for (const [, body] of source.matchAll(/TerrainTag\.register\(\{([\s\S]*?)\}\)/g)) {
      const id = /(?::id\s*=>|\bid:)\s*:(\w+)/.exec(body)?.[1], number = /(?::id_number\s*=>|\bid_number:)\s*(\d+)/.exec(body)?.[1];
      if (id && number) found.set(Number(number), words(id));
    }
  }
  return [...found].map(([id, name]) => ({ id, name })).sort((a, b) => a.id - b.id);
}

export async function readTerrainTags(projectPath: string): Promise<readonly TerrainTag[]> {
  const found = await loadAllScriptSources(projectPath).then((all) => tagsIn(all.map(({ source }) => source)), () => []);
  return found.length ? found : USUAL_TAGS;
}
