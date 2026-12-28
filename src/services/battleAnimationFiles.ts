import { parseAnimations, writeAnimations, type AnimationDoc } from "./battleAnimation";
import { invoke } from "./tauriApi";

export interface AnimationEntry {
  /** From PBS/Animations, such as `Fire/Ember.txt`. */
  path: string;
  text: string;
  /** Null when it can only be edited as text, and why. */
  docs: AnimationDoc[] | null;
  problem?: string;
}

const newlineOf = (text: string) => text.includes("\r\n") ? "\r\n" : "\n";
/** Only offered as parts when nothing at all would be lost by writing it back. */
export function readEntry(path: string, text: string): AnimationEntry {
  try {
    const docs = parseAnimations(text), whole = text.replace(/(\r?\n)*$/, "") + newlineOf(text);
    if (writeAnimations(docs, newlineOf(text)) !== whole) return { path, text, docs: null, problem: "It is laid out in a way only the text view keeps" };
    return { path, text, docs };
  } catch (cause) {
    return { path, text, docs: null, problem: cause instanceof Error ? cause.message : String(cause) };
  }
}
export const withDocs = ({ path, text }: AnimationEntry, docs: AnimationDoc[]): AnimationEntry => ({ path, text: writeAnimations(docs, newlineOf(text)), docs });

/** Null when the project is from before v22, which has none of these. */
export async function loadAnimations(projectPath: string): Promise<AnimationEntry[] | null> {
  const files = await invoke<{ path: string; text: string }[] | null>("read_battle_animations", { projectPath });
  return files && files.map(({ path, text }) => readEntry(path, text));
}

/** Write the ones that changed, and delete those of `known` that are gone. Returns the paths there are now. */
export async function saveAnimations(projectPath: string, entries: readonly AnimationEntry[], known: ReadonlyMap<string, string>): Promise<Map<string, string>> {
  const owners = new Map<string, string>(), changed = new Set(entries.filter(({ path, text }) => known.get(path) !== text).map(({ path }) => path));
  for (const { path, docs } of entries) for (const { kind, id, version } of docs ?? []) {
    const heading = `${kind},${id},${version}`, other = owners.get(heading);
    // Two that were already like that are no reason to refuse other work.
    if (other && other !== path && (changed.has(path) || changed.has(other))) throw new Error(`${path.replace(/\.txt$/, "")} and ${other.replace(/\.txt$/, "")} are both for ${id}${version ? ` (hit ${version + 1})` : ""}, and the game allows one`);
    owners.set(heading, path);
  }
  for (const { path, text } of entries) if (changed.has(path)) await invoke("write_battle_animation", { projectPath, path, text });
  const kept = new Map(entries.map(({ path, text }) => [path, text]));
  for (const path of known.keys()) if (!kept.has(path)) await invoke("write_battle_animation", { projectPath, path, text: null });
  return kept;
}
