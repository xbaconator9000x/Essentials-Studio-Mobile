/**
 * Work in progress, kept on the device. A PNG has no layers, and a phone may
 * close the app at any moment, so the layered picture is put away as it changes.
 */
import type { Pixels } from "../pokemonArt";
import type { Picture } from "./picture";

export interface Draft {
  key: string;
  picture: Picture;
  scale: number;
  /** Which colour limit it keeps to. */
  limit: string;
  /** The file as it was when this was last saved or opened: a draft of an older file is out of date. */
  base: string;
  saved: boolean;
  when: number;
}
const STORE = "drafts", MOST = 40;
const draftKey = (projectPath: string, path: string) => `${projectPath}\n${path}`;

/** Tells two pictures apart. Not for secrets. */
export function mark({ width, height, data }: Pixels): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ (data[i - i % 4 + 3] ? data[i] : 0), 0x01000193);
  return `${width}x${height}:${(hash >>> 0).toString(16)}`;
}

let opening: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  return opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("essentials-studio-workshop", 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(STORE, { keyPath: "key" }); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = null; reject(request.error); };
  });
}
async function run<T>(mode: IDBTransactionMode, job: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await open()).transaction(STORE, mode).objectStore(STORE);
  return new Promise((resolve, reject) => {
    const request = job(store);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Never in the way: without room or permission there is simply no draft. */
export async function keepDraft(projectPath: string, path: string, draft: Omit<Draft, "key" | "when">): Promise<void> {
  try {
    await run("readwrite", (store) => store.put({ ...draft, key: draftKey(projectPath, path), when: Date.now() }));
    const all = await run<Draft[]>("readonly", (store) => store.getAll() as IDBRequest<Draft[]>);
    for (const old of all.sort((a, b) => b.when - a.when).slice(MOST)) await run("readwrite", (store) => store.delete(old.key));
  } catch { /* See above. */ }
}
export async function readDraft(projectPath: string, path: string): Promise<Draft | null> {
  try { return await run<Draft>("readonly", (store) => store.get(draftKey(projectPath, path)) as IDBRequest<Draft>) ?? null; } catch { return null; }
}
export async function forgetDraft(projectPath: string, path: string): Promise<void> {
  try { await run("readwrite", (store) => store.delete(draftKey(projectPath, path)) as IDBRequest<undefined>); } catch { /* Nothing to forget. */ }
}
/** Pictures of this project worked on lately, newest first. */
export async function recentDrafts(projectPath: string): Promise<{ path: string; saved: boolean }[]> {
  try {
    const all = await run<Draft[]>("readonly", (store) => store.getAll() as IDBRequest<Draft[]>);
    return all.filter(({ key }) => key.startsWith(`${projectPath}\n`)).sort((a, b) => b.when - a.when)
      .map(({ key, saved }) => ({ path: key.slice(projectPath.length + 1), saved }));
  } catch { return []; }
}
