/** Images from a project's Graphics folder, on every platform the editor runs on. */
import { convertFileSrc } from "@tauri-apps/api/core";
import { isNativeApp } from "./runtime";
import { invoke } from "./tauriApi";

/** Enough for a long scroll through a list, without holding a whole Pokédex in memory. */
const LIMIT = 400;
const cache = new Map<string, Promise<string>>();

/** Only the desktop app can point the page straight at a file. */
const canOpenFiles = () => isNativeApp() && !/Android/i.test(navigator.userAgent);

/** `path` is relative to Graphics, such as `Items/POTION.png`. Rejects when there is no such file. */
export function loadGraphic(projectPath: string, path: string): Promise<string> {
  if (canOpenFiles()) return Promise.resolve(convertFileSrc(`${projectPath}/Graphics/${path}`));
  const key = `${projectPath}\n${path}`;
  const known = cache.get(key);
  if (known) {
    cache.delete(key);
    cache.set(key, known);
    return known;
  }
  const loading = invoke<string>("read_project_graphic", { projectPath, path });
  cache.set(key, loading);
  if (cache.size > LIMIT) cache.delete(cache.keys().next().value!);
  return loading;
}

/** Forget what was loaded, after files may have changed. */
export function clearGraphics(): void {
  cache.clear();
}
