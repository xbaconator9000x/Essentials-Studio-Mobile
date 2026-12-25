/** The system calls that the editor's Rust code makes, answered from a {@link Disk}. */
import type { DirectoryNode, Disk, DiskNode, FileNode } from "./disk";

const OK = 0, BAD_FD = 8, EXISTS = 20, INVALID = 28, IO = 29, IS_DIRECTORY = 31, NOT_FOUND = 44, NO_SPACE = 51,
  UNSUPPORTED = 52, NOT_DIRECTORY = 54, NOT_EMPTY = 55;
const DIRECTORY = 3, REGULAR_FILE = 4;

interface OpenFile { node: DiskNode; position: number; append: boolean; listing?: [string, DiskNode][] }

class Failure extends Error {
  code: number;
  constructor(code: number) { super(`errno ${code}`); this.code = code; }
}

export function createWasi(disk: Disk, log: (text: string) => void) {
  let memory: WebAssembly.Memory;
  const open = new Map<number, OpenFile>();
  // 0 to 2 are the standard streams, and 3 is the directory everything else is found from.
  open.set(3, { node: disk.root, position: 0, append: false });
  let nextFd = 4;

  const view = () => new DataView(memory.buffer);
  const bytesAt = (pointer: number, length: number) => new Uint8Array(memory.buffer, pointer, length);
  const textAt = (pointer: number, length: number) => new TextDecoder().decode(bytesAt(pointer, length));

  const entry = (fd: number) => {
    const found = open.get(fd);
    if (!found) throw new Failure(BAD_FD);
    return found;
  };
  const file = (fd: number) => {
    const found = entry(fd);
    if (found.node.kind !== "file") throw new Failure(IS_DIRECTORY);
    return found as OpenFile & { node: FileNode };
  };
  const partsOf = (path: string) => {
    const parts: string[] = [];
    for (const part of path.split("/")) {
      if (part === "..") parts.pop();
      else if (part && part !== ".") parts.push(part);
    }
    return parts;
  };
  /** The directory a path sits in, its last part, and what is there now. */
  const locate = (fd: number, pointer: number, length: number) => {
    const start = entry(fd).node;
    if (start.kind !== "directory") throw new Failure(NOT_DIRECTORY);
    const parts = partsOf(textAt(pointer, length));
    const name = parts.pop();
    let parent: DirectoryNode = start;
    for (const part of parts) {
      const next = parent.entries.get(part);
      if (!next) throw new Failure(NOT_FOUND);
      if (next.kind !== "directory") throw new Failure(NOT_DIRECTORY);
      parent = next;
    }
    return { parent, name: name ?? "", node: name === undefined ? parent : parent.entries.get(name) };
  };
  const writeStat = (pointer: number, node: DiskNode) => {
    const data = view();
    const nanoseconds = BigInt(Math.floor(node.modified)) * 1_000_000n;
    data.setBigUint64(pointer, 1n, true);
    data.setBigUint64(pointer + 8, BigInt(node.id), true);
    data.setBigUint64(pointer + 16, BigInt(node.kind === "directory" ? DIRECTORY : REGULAR_FILE), true);
    data.setBigUint64(pointer + 24, 1n, true);
    data.setBigUint64(pointer + 32, BigInt(node.kind === "file" ? node.size : 0), true);
    for (const offset of [40, 48, 56]) data.setBigUint64(pointer + offset, nanoseconds, true);
  };
  const vectors = (pointer: number, count: number) => {
    const data = view();
    return Array.from({ length: count }, (_, index) =>
      bytesAt(data.getUint32(pointer + index * 8, true), data.getUint32(pointer + index * 8 + 4, true)));
  };

  type Call = (...args: never[]) => number | void;
  const calls: Record<string, Call> = {
    random_get(pointer: number, length: number) {
      for (let done = 0; done < length; done += 65536) {
        // Copied in, because the browser refuses to fill some kinds of memory directly.
        bytesAt(pointer + done, Math.min(65536, length - done))
          .set(crypto.getRandomValues(new Uint8Array(Math.min(65536, length - done))));
      }
    },
    environ_get() {},
    environ_sizes_get(count: number, size: number) {
      view().setUint32(count, 0, true);
      view().setUint32(size, 0, true);
    },
    clock_time_get(_clock: number, _precision: bigint, pointer: number) {
      const now = performance.timeOrigin + performance.now();
      view().setBigUint64(pointer, BigInt(Math.floor(now * 1000)) * 1000n, true);
    },
    proc_exit(code: number) { throw new WebAssembly.RuntimeError(`The editor engine stopped (${code})`); },

    fd_close(fd: number) { entry(fd); open.delete(fd); },
    fd_sync(fd: number) { entry(fd); },
    fd_fdstat_get(fd: number, pointer: number) {
      const kind = fd < 3 ? 2 : entry(fd).node.kind === "directory" ? DIRECTORY : REGULAR_FILE;
      bytesAt(pointer, 24).fill(0);
      view().setUint8(pointer, kind);
      view().setBigUint64(pointer + 8, 0xffff_ffff_ffff_ffffn, true);
      view().setBigUint64(pointer + 16, 0xffff_ffff_ffff_ffffn, true);
    },
    fd_filestat_get(fd: number, pointer: number) { writeStat(pointer, entry(fd).node); },
    fd_filestat_set_size(fd: number, size: bigint) { disk.resize(file(fd).node, Number(size)); },
    fd_prestat_get(fd: number, pointer: number) {
      if (fd !== 3) throw new Failure(BAD_FD);
      view().setUint32(pointer, 0, true);
      view().setUint32(pointer + 4, 1, true);
    },
    fd_prestat_dir_name(_fd: number, pointer: number) { view().setUint8(pointer, 47); },
    fd_read(fd: number, pointer: number, count: number, result: number) {
      const target = file(fd);
      let total = 0;
      for (const buffer of vectors(pointer, count)) {
        const got = disk.read(target.node, target.position, buffer);
        target.position += got;
        total += got;
        if (got < buffer.length) break;
      }
      view().setUint32(result, total, true);
    },
    fd_write(fd: number, pointer: number, count: number, result: number) {
      let total = 0;
      for (const buffer of vectors(pointer, count)) {
        if (fd < 3) log(new TextDecoder().decode(buffer.slice()));
        else {
          const target = file(fd);
          if (target.append) target.position = target.node.size;
          disk.write(target.node, target.position, buffer);
          target.position += buffer.length;
        }
        total += buffer.length;
      }
      view().setUint32(result, total, true);
    },
    fd_seek(fd: number, offset: bigint, from: number, result: number) {
      const target = file(fd);
      const base = from === 0 ? 0 : from === 1 ? target.position : target.node.size;
      const position = base + Number(offset);
      if (position < 0) throw new Failure(INVALID);
      target.position = position;
      view().setBigUint64(result, BigInt(position), true);
    },
    fd_readdir(fd: number, pointer: number, length: number, cookie: bigint, result: number) {
      const target = entry(fd);
      if (target.node.kind !== "directory") throw new Failure(NOT_DIRECTORY);
      // Listed once, so removing entries on the way through does not skip any.
      if (cookie === 0n || !target.listing) target.listing = [...target.node.entries];
      const output = bytesAt(pointer, length);
      let used = 0;
      for (let index = Number(cookie); index < target.listing.length && used < length; index++) {
        const [name, node] = target.listing[index];
        const encoded = new TextEncoder().encode(name);
        const record = new Uint8Array(24 + encoded.length);
        const data = new DataView(record.buffer);
        data.setBigUint64(0, BigInt(index + 1), true);
        data.setBigUint64(8, BigInt(node.id), true);
        data.setUint32(16, encoded.length, true);
        data.setUint8(20, node.kind === "directory" ? DIRECTORY : REGULAR_FILE);
        record.set(encoded, 24);
        const part = record.subarray(0, length - used);
        output.set(part, used);
        used += part.length;
      }
      view().setUint32(result, used, true);
    },

    path_filestat_get(fd: number, _flags: number, path: number, length: number, pointer: number) {
      const { node } = locate(fd, path, length);
      if (!node) throw new Failure(NOT_FOUND);
      writeStat(pointer, node);
    },
    path_open(fd: number, _dirFlags: number, path: number, length: number, flags: number,
      _rights: bigint, _inherited: bigint, fdFlags: number, result: number) {
      const found = locate(fd, path, length);
      let node = found.node;
      if (node && flags & 1 && flags & 4) throw new Failure(EXISTS);
      if (!node) {
        if (!(flags & 1)) throw new Failure(NOT_FOUND);
        node = disk.createFile(found.parent, found.name);
      }
      if (flags & 2 && node.kind !== "directory") throw new Failure(NOT_DIRECTORY);
      if (flags & 8) {
        if (node.kind !== "file") throw new Failure(IS_DIRECTORY);
        disk.resize(node, 0);
      }
      open.set(nextFd, { node, position: 0, append: Boolean(fdFlags & 1) });
      view().setUint32(result, nextFd++, true);
    },
    path_create_directory(fd: number, path: number, length: number) {
      const { parent, name, node } = locate(fd, path, length);
      if (node) throw new Failure(EXISTS);
      disk.createDirectory(parent, name);
    },
    path_remove_directory(fd: number, path: number, length: number) {
      const { parent, name, node } = locate(fd, path, length);
      if (!node) throw new Failure(NOT_FOUND);
      if (node.kind !== "directory") throw new Failure(NOT_DIRECTORY);
      if (node.entries.size) throw new Failure(NOT_EMPTY);
      disk.remove(parent, name);
    },
    path_unlink_file(fd: number, path: number, length: number) {
      const { parent, name, node } = locate(fd, path, length);
      if (!node) throw new Failure(NOT_FOUND);
      if (node.kind !== "file") throw new Failure(IS_DIRECTORY);
      disk.remove(parent, name);
    },
    path_rename(fd: number, path: number, length: number, newFd: number, newPath: number, newLength: number) {
      const from = locate(fd, path, length);
      const to = locate(newFd, newPath, newLength);
      if (!from.node) throw new Failure(NOT_FOUND);
      if (to.node && to.node !== from.node) {
        if (from.node.kind === "directory" && to.node.kind !== "directory") throw new Failure(NOT_DIRECTORY);
        if (from.node.kind === "file" && to.node.kind === "directory") throw new Failure(IS_DIRECTORY);
        if (to.node.kind === "directory" && to.node.entries.size) throw new Failure(NOT_EMPTY);
      }
      disk.move(from.parent, from.name, to.parent, to.name);
    },
  };

  const imports: Record<string, (...args: never[]) => number> = {};
  for (const [name, call] of Object.entries(calls)) {
    imports[name] = (...args) => {
      try {
        return call(...args) ?? OK;
      } catch (error) {
        if (error instanceof Failure) return error.code;
        if (error instanceof WebAssembly.RuntimeError) throw error;
        if (error instanceof DOMException && error.name === "QuotaExceededError") return NO_SPACE;
        log(`${name}: ${String(error)}`);
        return IO;
      }
    };
  }
  return {
    /** Every import a module asks for. One that is not handled above reports itself unsupported. */
    importsFor(module: WebAssembly.Module): WebAssembly.Imports {
      const result: Record<string, Record<string, WebAssembly.ImportValue>> = {};
      for (const { module: space, name } of WebAssembly.Module.imports(module)) {
        (result[space] ??= {})[name] = (imports[name] ?? (() => UNSUPPORTED)) as WebAssembly.ImportValue;
      }
      return result;
    },
    attach(instance: WebAssembly.Instance) { memory = instance.exports.memory as WebAssembly.Memory; },
  };
}
