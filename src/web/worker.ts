/** The web app's back end: the editor engine and its disk, off the page's own thread. */
import { Disk, MemoryStore, type Store } from "./disk";
import { Engine } from "./engine";
import type { WebReply, WebRequest, WebStorage } from "./protocol";

interface SyncFile { createSyncAccessHandle?: () => Promise<Store> }

const post = (reply: WebReply) => (self as unknown as { postMessage(message: WebReply): void }).postMessage(reply);

async function openStores(): Promise<{ stores: [Store, Store, Store]; storage: WebStorage }> {
  const temporary = (): { stores: [Store, Store, Store]; storage: WebStorage } =>
    ({ stores: [new MemoryStore(), new MemoryStore(), new MemoryStore()], storage: "temporary" });
  let folder: FileSystemDirectoryHandle;
  try {
    folder = await (await navigator.storage.getDirectory()).getDirectoryHandle("essentials-studio", { create: true });
  } catch {
    return temporary(); // Private windows and old browsers have nowhere to keep files.
  }
  const stores: Store[] = [];
  for (const name of ["data", "index-a", "index-b"]) {
    const file = await folder.getFileHandle(name, { create: true }) as unknown as SyncFile;
    if (!file.createSyncAccessHandle) return temporary();
    try {
      stores.push(await file.createSyncAccessHandle());
    } catch (error) {
      // Only one tab at a time may hold the files.
      if (error instanceof DOMException && error.name === "NoModificationAllowedError") throw new Error("busy");
      throw error;
    }
  }
  return { stores: stores as [Store, Store, Store], storage: "kept" };
}

const ready = (async () => {
  const [wasm, { stores, storage }] = await Promise.all([
    fetch(new URL("engine.wasm", self.location.origin + import.meta.env.BASE_URL)).then(async (response) => {
      if (!response.ok) throw new Error(`Could not download the editor engine (${response.status})`);
      return WebAssembly.compile(await response.arrayBuffer());
    }),
    openStores(),
  ]);
  const [data, first, second] = stores;
  const engine = new Engine(wasm, new Disk(data, [first, second]), (text) => console.debug(text.trimEnd()));
  return { engine, storage };
})();
ready.catch(() => {});

async function answer(request: WebRequest): Promise<unknown> {
  const { engine, storage } = await ready;
  switch (request.kind) {
    case "start": return storage;
    case "invoke": return engine.invoke(request.command, request.args);
    case "import": return engine.importZip(request.zip, (fraction) => post({ id: request.id, progress: fraction }));
    case "export": return engine.exportZip(request.projectPath, request.playtest);
  }
}

// One at a time: an import waits for the browser between pieces, and nothing may slip in then.
let queue: Promise<void> = Promise.resolve();
self.onmessage = ({ data: request }: MessageEvent<WebRequest>) => {
  queue = queue.then(async () => {
    try {
      post({ id: request.id, value: await answer(request) });
    } catch (error) {
      post({ id: request.id, error: error instanceof Error ? error.message : String(error) });
    }
  });
};
