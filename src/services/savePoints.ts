import type { MapInfo } from "../types";
import { isNativeApp, isWebApp } from "./runtime";
import { invoke } from "./tauriApi";

export interface SavePoint { id: string; name: string; automatic: boolean; made: number; bytes: number }
export interface SavePointChanges { changed: string[]; added: string[]; removed: string[] }

/** The app keeps save points where it has storage of its own. */
export const canKeepSavePoints = () => isNativeApp() || isWebApp;

export const listSavePoints = (projectPath: string) => invoke<SavePoint[]>("list_save_points", { projectPath });
export const createSavePoint = (projectPath: string, name: string) => invoke<SavePoint>("create_save_point", { projectPath, name });
/** An automatic one, unless nothing changed since the last. */
export const keepSavePoint = (projectPath: string) => invoke<SavePoint | null>("keep_save_point", { projectPath });
export const compareSavePoint = (projectPath: string, id: string) => invoke<SavePointChanges>("compare_save_point", { projectPath, id });
export const restoreSavePoint = (projectPath: string, id: string) => invoke<SavePointChanges>("restore_save_point", { projectPath, id });
export const deleteSavePoint = (projectPath: string, id: string) => invoke<void>("delete_save_point", { projectPath, id });

const NAMES: Record<string, string> = {
  MapInfos: "the list of maps", System: "system settings", CommonEvents: "common events", Tilesets: "tilesets",
  Scripts: "scripts", Animations: "animations", Actors: "actors", Classes: "classes", Skills: "skills", Items: "RPG Maker items",
  Weapons: "weapons", Armors: "armours", Enemies: "enemies", Troops: "troops", States: "states",
};

/** Files as a person would name them, each once: maps first, then the rest. */
export function nameFiles(files: readonly string[], maps: Record<number, MapInfo>): string[] {
  const mapNames: string[] = [], others = new Set<string>();
  for (const file of files) {
    const [folder, ...rest] = file.split("/");
    const stem = rest.at(-1)!.replace(/\.[^.]+$/, "");
    const map = folder === "Data" && /^Map(\d{3,})$/.exec(stem);
    if (map) mapNames.push(maps[Number(map[1])]?.name || `map ${Number(map[1])}`);
    else if (folder === "Plugins") others.add(rest.length > 1 ? `the plugin ${rest[0]}` : rest[0]);
    else if (folder === "PBS") others.add(rest.join("/"));
    else if (rest.length > 1 && rest[0] === "Scripts") others.add(NAMES.Scripts);
    else if (/\.dat$/.test(file)) others.add("data the game made from the PBS files");
    else others.add(NAMES[stem] ?? rest.join("/"));
  }
  return [...mapNames, ...others];
}

export function shortList(words: readonly string[], most = 6): string {
  if (words.length > most) return `${words.slice(0, most - 1).join(", ")} and ${words.length - most + 1} more`;
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}
