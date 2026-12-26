/** Pictures and a cry chosen for a Pokémon, and putting them in the project. */
import { toBase64, writeAsset } from "./assets";
import { SLOT_PATHS, type Pixels, type Slot } from "./pokemonArt";

/** Chosen but not saved yet. */
export interface Picked { pixels: Pixels; url: string; made?: boolean }
export interface PokemonArt { pictures: Partial<Record<Slot, Picked>>; cry: { name: string; file: Blob } | null }
export const noArt: PokemonArt = { pictures: {}, cry: null };

/** Write what was chosen. The cry keeps its kind of file. */
export async function saveArt(projectPath: string, id: string, art: PokemonArt): Promise<void> {
  for (const slot of Object.keys(SLOT_PATHS) as Slot[]) {
    const chosen = art.pictures[slot];
    if (chosen) await writeAsset(projectPath, `Graphics/${SLOT_PATHS[slot]}/${id}.png`, chosen.url.split(",", 2)[1], true);
  }
  if (art.cry) await writeAsset(projectPath, `Audio/SE/Cries/${id}.${art.cry.name.split(".").pop()!.toLowerCase()}`, await toBase64(art.cry.file), true);
}
