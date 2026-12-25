// The editor's real Rust code, compiled for the web, against real project ZIPs.
// Needs web-public/engine.wasm (npm run build:engine) and, for the import, WEB_ENGINE_ZIP.
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Disk, MemoryStore, type DirectoryNode, type DiskNode } from "../src/web/disk";
import { Engine } from "../src/web/engine";

const wasm = "web-public/engine.wasm";
const zipPath = process.env.WEB_ENGINE_ZIP ?? "";

const stores = { data: new MemoryStore(), a: new MemoryStore(), b: new MemoryStore() };
const boot = () => new Engine(new WebAssembly.Module(readFileSync(wasm)), new Disk(stores.data, [stores.a, stores.b]));
const ask = <T,>(engine: Engine, command: string, args: unknown = {}) => {
  const reply = JSON.parse(engine.invoke(command, args));
  if ("error" in reply) throw new Error(reply.error);
  return reply.ok as T;
};
const files = (node: DiskNode, path = ""): string[] => node.kind === "file" ? [path]
  : [...(node as DirectoryNode).entries].flatMap(([name, child]) => files(child, `${path}/${name}`));

describe.skipIf(!existsSync(wasm))("web engine", () => {
  it("answers a bad request without crashing", () => {
    const engine = boot();
    expect(() => ask(engine, "launch_rocket")).toThrow("does not support launch_rocket");
    expect(() => ask(engine, "load_map", { projectPath: "/x" })).toThrow("Invalid argument mapId");
    expect(ask(engine, "list_stored_projects")).toEqual([]);
  });

  it.skipIf(!zipPath)("imports, edits, survives a restart and exports a project", async () => {
    const zip = new Blob([readFileSync(zipPath)]);
    let engine = boot();
    const project = await engine.importZip(zip, () => {});
    const before = new Map<string, Buffer>();
    const root = engine.find(project)!;
    for (const file of files(root)) before.set(file, Buffer.from(await engine.readFile(project + file).arrayBuffer()));
    expect((engine.find("/imports") as DirectoryNode).entries.size).toBe(0);

    const map = ask<{ tiles: number[]; width: number; height: number }>(engine, "load_map", { projectPath: project, mapId: 1 });
    map.tiles[0] = 400;
    ask(engine, "save_map", { projectPath: project, mapId: 1, tiles: map.tiles, width: map.width, height: map.height });

    engine = boot(); // as if the tab had been closed and opened again
    expect(ask<{ tiles: number[] }>(engine, "load_map", { projectPath: project, mapId: 1 }).tiles[0]).toBe(400);
    for (const [file, bytes] of before) {
      if (file.endsWith("Map001.rxdata")) continue;
      expect(Buffer.compare(Buffer.from(await engine.readFile(project + file).arrayBuffer()), bytes)).toBe(0);
    }
    expect(files(engine.find(project)!).sort()).toEqual([...before.keys()].sort());

    // What comes out must be a ZIP the app can take back in, with the edit and nothing else changed.
    const again = await engine.importZip(engine.exportZip(project), () => {});
    expect(files(engine.find(again)!).sort()).toEqual([...before.keys()].sort());
    expect(ask<{ tiles: number[] }>(engine, "load_map", { projectPath: again, mapId: 1 }).tiles[0]).toBe(400);
    ask(engine, "delete_stored_project", { projectPath: project });
    expect(ask<unknown[]>(engine, "list_stored_projects")).toHaveLength(1);
  }, 120_000);

  it("throws away a failed import completely", async () => {
    const engine = boot();
    const count = files(engine.disk.root).length;
    await expect(engine.importZip(new Blob(["not a zip at all"]), () => {})).rejects.toThrow();
    expect(files(engine.disk.root).length).toBe(count);
  });
});
