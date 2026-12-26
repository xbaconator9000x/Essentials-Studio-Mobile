/** The page's side of the web app's worker. */
import type { WebReply, WebRequest, WebStorage } from "./protocol";

type Outgoing = WebRequest extends infer Request ? Request extends { id: number } ? Omit<Request, "id"> : never : never;
interface Waiting { resolve(value: unknown): void; reject(error: Error): void; onProgress?(fraction: number): void }

let worker: Worker | null = null;
let nextId = 1;
const waiting = new Map<number, Waiting>();

function failAll(message: string) {
  for (const { reject } of waiting.values()) reject(new Error(message));
  waiting.clear();
}

function send<T>(request: Outgoing, onProgress?: (fraction: number) => void): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<WebReply>) => {
      const entry = waiting.get(data.id);
      if (!entry) return;
      if ("progress" in data) { entry.onProgress?.(data.progress); return; }
      waiting.delete(data.id);
      if ("error" in data) entry.reject(new Error(data.error));
      else entry.resolve(data.value);
    };
    worker.onerror = (event) => failAll(event.message || "The editor engine could not start");
  }
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    waiting.set(id, { resolve: resolve as (value: unknown) => void, reject, onProgress });
    worker!.postMessage({ ...request, id });
  });
}

/** Start the engine. Rejects with "busy" while another tab has the projects open. */
export async function startWebEngine(): Promise<WebStorage> {
  try {
    return await send<WebStorage>({ kind: "start" });
  } catch (error) {
    worker?.terminate();
    worker = null;
    throw error;
  }
}

export async function webInvoke(command: string, args?: Record<string, unknown>): Promise<unknown> {
  const reply = JSON.parse(await send<string>({ kind: "invoke", command, args })) as { ok: unknown } | { error: string };
  // The installed app rejects with plain text too, and callers show it as it is.
  if ("error" in reply) throw reply.error;
  return reply.ok;
}

export function webImportZip(zip: Blob, onProgress?: (percent: number) => void): Promise<string> {
  // Ask the browser not to clear projects when the device runs low on space.
  void navigator.storage?.persist?.().catch(() => false);
  return send<string>({ kind: "import", zip }, (fraction) => onProgress?.(Math.round(fraction * 80)));
}

/** `playtest` makes it a test copy. Null starts that at the title screen. */
export function webExportZip(projectPath: string, playtest?: unknown): Promise<Blob> {
  return send<Blob>({ kind: "export", projectPath, playtest });
}
