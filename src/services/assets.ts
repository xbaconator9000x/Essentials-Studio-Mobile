/** The pictures and sounds of a project (see src-tauri/src/commands/assets.rs). */
import { clearImageCache } from "./imageLoader";
import { clearGraphics } from "./projectGraphics";
import { invoke } from "./tauriApi";

export interface Asset {
  /** From the project's folder, such as `Audio/BGM/Battle.ogg`. */
  path: string;
  size: number;
}

export const listAssets = (projectPath: string) => invoke<Asset[]>("list_assets", { projectPath });

/** Anything already shown may now be another picture. */
function forget() {
  clearGraphics();
  clearImageCache();
}

/** `data` is base64. Refuses to touch a file of the same name unless `replace` is given. */
export async function writeAsset(projectPath: string, path: string, data: string, replace: boolean): Promise<void> {
  await invoke("write_asset", { projectPath, path, data, replace });
  forget();
}
export async function deleteAsset(projectPath: string, path: string): Promise<void> {
  await invoke("delete_asset", { projectPath, path });
  forget();
}

/** Change only the capitals of a file's name, given without its ending. */
export async function renameAsset(projectPath: string, path: string, name: string): Promise<void> {
  await invoke("rename_asset", { projectPath, path, name });
  forget();
}

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
    reader.onerror = () => reject(new Error("The file could not be read"));
    reader.readAsDataURL(blob);
  });
}

export const isSound = (path: string) => path.startsWith("Audio/");
export const isFont = (path: string) => path.startsWith("Fonts/");
export const FONT_FILES = ".ttf,.otf,font/ttf,font/otf";
export const PICTURE_FILES = "image/png,image/gif,image/jpeg,image/bmp";
export const SOUND_FILES = ".ogg,.mp3,.wav,.mid,.midi,.wma,audio/*,application/ogg";

/** What each folder is for, and what a new file in it should be called. */
const FOLDERS: Record<string, [name: string, about: string]> = {
  "Audio/BGM": ["Music", "Background music. Choose it for a map, a battle or an event."],
  "Audio/BGS": ["Background sounds", "Sounds that play under the music, such as rain."],
  "Audio/ME": ["Jingles", "Short tunes that pause the music, such as for getting an item."],
  "Audio/SE": ["Sound effects", "Short sounds, such as a door."],
  "Audio/SE/Cries": ["Cries", "Named after the Pokémon’s ID, such as PIKACHU."],
  "Graphics/Characters": ["Characters", "Walking sprites for people and things on maps: 4 rows, 4 steps each."],
  "Graphics/Tilesets": ["Tilesets", "Always 256 wide, eight 32-pixel tiles across. Set one up under Database, Tilesets."],
  "Graphics/Autotiles": ["Autotiles", "Tiles that join up by themselves, such as water and paths."],
  "Graphics/Items": ["Item icons", "48 by 48, named after the item’s ID, such as POTION."],
  "Graphics/Trainers": ["Trainers", "Named after the trainer type’s ID. Add _back for the player’s."],
  "Graphics/Pokemon/Front": ["Pokémon, front", "Named after the Pokémon’s ID, such as PIKACHU."],
  "Graphics/Pokemon/Back": ["Pokémon, back", "Named after the Pokémon’s ID, such as PIKACHU."],
  "Graphics/Pokemon/Front shiny": ["Shiny, front", "Named after the Pokémon’s ID, such as PIKACHU."],
  "Graphics/Pokemon/Back shiny": ["Shiny, back", "Named after the Pokémon’s ID, such as PIKACHU."],
  "Graphics/Pokemon/Icons": ["Pokémon icons", "Two 64 by 64 steps side by side, named after the Pokémon’s ID."],
  "Graphics/Battlebacks": ["Battle backgrounds", "Named by place, with _bg, _base0, _base1 and _message."],
  "Graphics/Panoramas": ["Panoramas", "Pictures behind a map."],
  "Graphics/Fogs": ["Fogs", "Pictures that drift over a map."],
  "Graphics/Pictures": ["Pictures", "Shown by events with Show Picture."],
  "Graphics/Titles": ["Titles", "The title screen and the pictures before it."],
  "Fonts": ["Fonts", "TTF or OTF files. Choose which one the game uses in Database, under System."],
};
const FIRST = Object.keys(FOLDERS);

export interface AssetFolder { path: string; name: string; about: string; count: number }

/** Folders to choose from: the usual ones first, whether or not they have anything in them yet. */
export function assetFolders(assets: readonly Asset[]): AssetFolder[] {
  const counts = new Map(FIRST.map((path) => [path, 0]));
  for (const { path } of assets) {
    const folder = path.slice(0, path.lastIndexOf("/"));
    counts.set(folder, (counts.get(folder) ?? 0) + 1);
  }
  return [...counts].filter(([path]) => path.includes("/") || path === "Fonts").map(([path, count]) => {
    const [name, about] = FOLDERS[path] ?? [path.replace(/^(Graphics|Audio)\//, "").replaceAll("/", ", "), ""];
    return { path, name, about, count };
  }).sort((a, b) => (FIRST.indexOf(a.path) + 1 || 99) - (FIRST.indexOf(b.path) + 1 || 99) || a.path.localeCompare(b.path));
}

/** A name the game and every system can use. IDs are taken from it, so accents stay. */
export const cleanName = (name: string) => name.normalize("NFC").replace(/[\p{Cc}<>:"|?*/\\]/gu, "").replace(/^[. ]+|[. ]+$/g, "");
