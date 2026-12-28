import { compareVersions, essentialsVersion } from "./plugins";
import { invoke } from "./tauriApi";
import type { ScriptData } from "../types";

const known = new Map<string, Promise<string | null>>();

/** The version of Essentials a project is built on, such as `21.1`, or null when nothing says. */
export function projectVersion(projectPath: string): Promise<string | null> {
  let found = known.get(projectPath);
  if (!found) {
    found = (async () => {
      const scripts = await invoke<ScriptData[]>("load_all_script_sources", { projectPath }).catch(() => []);
      const version = essentialsVersion(scripts.map(({ source }) => source));
      if (version) return version;
      // Only v22 has these, and its scripts can be kept where they cannot be read here.
      return await invoke<unknown[] | null>("read_battle_animations", { projectPath }).catch(() => null) ? "22" : null;
    })();
    known.set(projectPath, found);
  }
  return found;
}
export const isAtLeast = (version: string | null, least: string) => version !== null && compareVersions(version, least) >= 0;
