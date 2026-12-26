/** Opening a picture to work on, and putting it back in the game. */
import { writeAsset } from "../assets";
import { clearBackground, readPixels, resize, toPng, type Pixels } from "../pokemonArt";
import { invoke } from "../tauriApi";
import { learnSwaps, swapColours } from "./colours";
import { keepDraft, mark, readDraft } from "./drafts";
import { shinyPath } from "./kinds";
import { flat, fromFile, newPicture, toFile, type Picture } from "./picture";

/** Tilesets are tall. */
const TALLEST = 16384;
/** A picture from the project, at the size of its file. `path` is under Graphics. */
export const readGraphic = async (projectPath: string, path: string): Promise<Pixels> =>
  readPixels(await invoke<string>("read_project_graphic", { projectPath, path }), TALLEST);
const tryGraphic = (projectPath: string, path: string) => readGraphic(projectPath, path).catch(() => null);

export interface Opened {
  picture: Picture;
  scale: number;
  limit: string | null;
  /** Not yet in the game as it is here. */
  dirty: boolean;
  base: string;
  /** Pixels of the shiny that are not just a change of colour, so it is left to itself. */
  oddShiny: number;
}

export async function openPicture(projectPath: string, path: string): Promise<Opened> {
  const [draft, read] = await Promise.all([readDraft(projectPath, path), readGraphic(projectPath, path).catch((cause: unknown) => cause as Error)]);
  const missing = !("data" in read);
  const base = missing ? "" : mark(read);
  if (missing && !(draft && !draft.saved)) throw read;
  let oddShiny = 0;
  // A drawing of a file that has since been changed elsewhere would undo that change.
  if (draft && draft.base === base) {
    if (!draft.picture.shiny && !missing) oddShiny = (await matchShiny(projectPath, path, flat(draft.picture), draft.scale)).odd;
    return { picture: draft.picture, scale: draft.scale, limit: draft.limit, dirty: !draft.saved, base, oddShiny };
  }
  if (missing) throw read;
  const { image, scale } = fromFile(read);
  const shiny = await matchShiny(projectPath, path, image, scale);
  return { picture: { ...newPicture(image), shiny: shiny.swaps }, scale, limit: null, dirty: false, base, oddShiny: shiny.odd };
}

/** The shiny in the project as a change of colours, when that is all it is. */
async function matchShiny(projectPath: string, path: string, image: Pixels, scale: number): Promise<{ swaps: ReadonlyMap<number, number> | null; odd: number }> {
  const other = shinyPath(path);
  const file = other && await tryGraphic(projectPath, other);
  if (!file) return { swaps: null, odd: 0 };
  if (file.width !== image.width * scale || file.height !== image.height * scale) return { swaps: null, odd: image.width * image.height };
  const { swaps, odd } = learnSwaps(toFile(image, scale), file);
  return odd ? { swaps: null, odd: Math.max(1, Math.round(odd / scale ** 2)) } : { swaps, odd };
}
/** The nearest change of colours to the shiny there is now, for joining the two. */
export async function nearestShiny(projectPath: string, path: string, image: Pixels, scale: number): Promise<Map<number, number>> {
  const other = shinyPath(path);
  const file = other && await tryGraphic(projectPath, other);
  return file ? learnSwaps(toFile(image, scale), file).swaps : new Map();
}

/** Write it, and its shiny when they are drawn together. Returns what the file is now. */
export async function savePicture(projectPath: string, path: string, picture: Picture, scale: number, limit: string): Promise<string> {
  const image = toFile(flat(picture), scale);
  await writeAsset(projectPath, `Graphics/${path}`, toPng(image).split(",", 2)[1], true);
  const other = shinyPath(path);
  if (other && picture.shiny) await writeAsset(projectPath, `Graphics/${other}`, toPng(swapColours(image, picture.shiny)).split(",", 2)[1], true);
  // As it reads back, so that a see-through edge does not look like somebody else's change.
  const base = mark(await readGraphic(projectPath, path));
  await keepDraft(projectPath, path, { picture, scale, limit, base, saved: true });
  return base;
}

/** A picture from the device at its real size, without its plain background, made to fit. */
export async function readFrom(file: Blob, room?: { width: number; height: number }): Promise<Pixels> {
  const url = URL.createObjectURL(file);
  try {
    const { image } = fromFile(clearBackground(await readPixels(url)));
    const by = room ? Math.min(1, room.width / image.width, room.height / image.height) : 1;
    return by === 1 ? image : resize(image, Math.max(1, Math.round(image.width * by)), Math.max(1, Math.round(image.height * by)));
  } finally {
    URL.revokeObjectURL(url);
  }
}
