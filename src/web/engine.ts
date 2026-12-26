/** Runs the editor's Rust code over a {@link Disk}, one command at a time. */
import { createWasi } from "./wasi";
import type { DirectoryNode, Disk, DiskNode, FileNode } from "./disk";

interface EngineExports {
  memory: WebAssembly.Memory;
  web_alloc(length: number): number;
  web_free(pointer: number, length: number): void;
  web_invoke(pointer: number, length: number): number;
  _initialize?(): void;
}

const CHUNK = 1 << 20;

export class Engine {
  readonly disk: Disk;
  private module: WebAssembly.Module;
  private log: (text: string) => void;
  private exports: EngineExports | null = null;

  constructor(module: WebAssembly.Module, disk: Disk, log: (text: string) => void = () => {}) {
    this.module = module;
    this.disk = disk;
    this.log = log;
  }

  private start(): EngineExports {
    if (!this.exports) {
      const wasi = createWasi(this.disk, this.log);
      const instance = new WebAssembly.Instance(this.module, wasi.importsFor(this.module));
      wasi.attach(instance);
      this.exports = instance.exports as unknown as EngineExports;
      this.exports._initialize?.();
    }
    return this.exports;
  }

  /** Run a command and keep whatever it changed. Returns the reply as JSON text. */
  invoke(command: string, args: unknown): string {
    let reply: string;
    try {
      const engine = this.start();
      const request = new TextEncoder().encode(JSON.stringify({ command, args: args ?? {} }));
      const pointer = engine.web_alloc(request.length);
      new Uint8Array(engine.memory.buffer, pointer, request.length).set(request);
      const result = engine.web_invoke(pointer, request.length);
      const length = new DataView(engine.memory.buffer).getUint32(result, true);
      reply = new TextDecoder().decode(new Uint8Array(engine.memory.buffer, result + 4, length));
      engine.web_free(result, length + 4);
    } catch (error) {
      // A crash leaves the engine unusable and may have left a job half done.
      this.exports = null;
      this.disk.rollback();
      throw new Error(`The editor engine crashed during ${command}. Nothing from that step was kept. (${String(error)})`);
    }
    this.commit();
    return reply;
  }

  private commit() {
    try {
      this.disk.commit();
    } catch (error) {
      this.exports = null;
      this.disk.rollback();
      throw outOfSpace(error);
    }
  }

  private call<T>(command: string, args: unknown): T {
    const reply = JSON.parse(this.invoke(command, args)) as { ok: T } | { error: string };
    if ("error" in reply) throw new Error(reply.error);
    return reply.ok;
  }

  find(path: string): DiskNode | undefined {
    let node: DiskNode | undefined = this.disk.root;
    for (const part of path.split("/").filter(Boolean)) {
      node = node?.kind === "directory" ? (node as DirectoryNode).entries.get(part) : undefined;
    }
    return node;
  }

  /** Copy a chosen ZIP onto the disk and import it. Returns the new project's path. */
  async importZip(zip: Blob, onProgress: (fraction: number) => void): Promise<string> {
    const importId = this.call<string>("begin_project_archive_import", {});
    try {
      const target = this.find(`/imports/${importId}.zip`) as FileNode;
      for (let at = 0; at < zip.size; at += CHUNK) {
        this.disk.write(target, at, new Uint8Array(await zip.slice(at, at + CHUNK).arrayBuffer()));
        onProgress(Math.min(1, (at + CHUNK) / zip.size));
      }
      return this.call<string>("finish_project_archive_import", { importId });
    } catch (error) {
      this.disk.rollback();
      this.exports = null;
      this.call("abort_project_archive_import", { importId });
      throw outOfSpace(error);
    }
  }

  exportZip(projectPath: string, playtest?: unknown): Blob {
    const { export_id: exportId } = playtest === undefined
      ? this.call<{ export_id: string }>("begin_project_archive_export", { projectPath })
      : this.call<{ export_id: string }>("begin_playtest_export", { projectPath, start: playtest });
    try {
      return this.readFile(`/exports/${exportId}.zip`, "application/zip");
    } finally {
      this.call("discard_project_archive_export", { exportId });
    }
  }

  readFile(path: string, type = ""): Blob {
    const node = this.find(path);
    if (node?.kind !== "file") throw new Error(`File not found: ${path}`);
    const parts: BlobPart[] = [];
    for (let at = 0; at < node.size; at += CHUNK * 8) {
      const part = new Uint8Array(Math.min(CHUNK * 8, node.size - at));
      this.disk.read(node, at, part);
      parts.push(part);
    }
    return new Blob(parts, { type });
  }
}

function outOfSpace(error: unknown): Error {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return new Error("This browser has run out of space for projects. Delete a project you no longer need, then try again.");
  }
  return error instanceof Error ? error : new Error(String(error));
}
