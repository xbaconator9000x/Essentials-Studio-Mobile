import { invoke, loadSystemData, saveSystemData } from "./tauriApi";

export interface GameSwitch { id: number; name: string }

/** Switches with a name. One that starts with `s:` is worked out by a script, so nothing can turn it on. */
export const namedSwitches = (names: readonly string[]): GameSwitch[] =>
  names.map((name, id) => ({ id, name })).filter(({ id, name }) => id > 0 && name?.trim() && !name.startsWith("s:"));

/** Where a new switch goes: after the last with a name, so one in use without a name isn't taken over. */
export const nextSwitch = (names: readonly string[]) => names.reduce((last, name, id) => name?.trim() ? id : last, 0) + 1;

export const readSwitches = async (projectPath: string) => namedSwitches((await loadSystemData(projectPath)).switches);

/** Variables with a name. */
export const readVariables = async (projectPath: string) => namedSwitches((await loadSystemData(projectPath)).variables);

/** Names a new switch and gives back its number. */
export const addSwitch = (projectPath: string, name: string) => addNamed(projectPath, "switches", name);
export const addVariable = (projectPath: string, name: string) => addNamed(projectPath, "variables", name);

async function addNamed(projectPath: string, what: "switches" | "variables", name: string): Promise<number> {
  const system = await loadSystemData(projectPath);
  const names = [...system[what]], id = nextSwitch(names);
  while (names.length <= id) names.push("");
  names[id] = name.trim();
  await saveSystemData(projectPath, { ...system, [what]: names });
  return id;
}

const listeners = new Set<(path: string, name: string) => void>();
/** Told when a game is given another name. */
export const onGameRenamed = (listener: (path: string, name: string) => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export async function renameGame(projectPath: string, title: string): Promise<void> {
  await invoke("rename_game", { projectPath, title });
  for (const listener of listeners) listener(projectPath, title.trim());
}
