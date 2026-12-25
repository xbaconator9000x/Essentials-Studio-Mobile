/**
 * The web app's file system: a tree of files whose contents live as 4 KB pages in one big
 * backing store. A page that the last commit still points at is never overwritten, so a tab
 * closed half way through a save comes back exactly as it was before that save.
 */

/** Somewhere to keep bytes. Matches the browser's FileSystemSyncAccessHandle. */
export interface Store {
  read(buffer: Uint8Array, options: { at: number }): number;
  write(buffer: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  getSize(): number;
  flush(): void;
}

export interface FileNode { kind: "file"; id: number; modified: number; size: number; pages: number[] }
export interface DirectoryNode { kind: "directory"; id: number; modified: number; entries: Map<string, DiskNode> }
export type DiskNode = FileNode | DirectoryNode;

/** [name, modified, children] for a directory, [name, modified, size, page runs] for a file. */
type SavedNode = [string, number, SavedNode[]] | [string, number, number, number[]];

export const PAGE = 4096;
const HEADER = 24;
const MAGIC = 0x45535731; // "ESW1"

const FREE = 0;
/** In use, and part of the last commit: it must not change. */
const KEPT = 1;
/** In use, but written since the last commit. */
const NEW = 2;
/** No longer in use, but the last commit still needs it. */
const RETIRED = 3;

export class MemoryStore implements Store {
  private bytes = new Uint8Array(0);
  private size = 0;

  read(buffer: Uint8Array, { at }: { at: number }): number {
    const part = this.bytes.subarray(at, Math.min(at + buffer.length, this.size));
    buffer.set(part);
    return part.length;
  }
  write(buffer: Uint8Array, { at }: { at: number }): number {
    const end = at + buffer.length;
    if (end > this.bytes.length) {
      const grown = new Uint8Array(Math.max(end, Math.ceil(this.bytes.length * 1.5)));
      grown.set(this.bytes.subarray(0, this.size));
      this.bytes = grown;
    }
    this.bytes.set(buffer, at);
    this.size = Math.max(this.size, end);
    return buffer.length;
  }
  truncate(size: number) { this.size = Math.min(this.size, size); }
  getSize() { return this.size; }
  flush() {}
}

function checksum(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 0x01000193);
  return hash >>> 0;
}

export class Disk {
  root: DirectoryNode;
  private data: Store;
  private slots: [Store, Store];
  private sequence = 0;
  private slot = 0;
  private dirty = false;
  private nextId = 1;
  private pages = new Uint8Array(1024);
  private pageCount = 0;
  private freePages = 0;
  private cursor = 0;

  /** The index is written to the two slots in turn, so one good copy always survives. */
  constructor(data: Store, slots: [Store, Store]) {
    this.data = data;
    this.slots = slots;
    this.root = this.makeDirectory();
    this.load();
  }

  // ── Tree ──────────────────────────────────────────────────────

  private makeDirectory(modified = Date.now()): DirectoryNode {
    return { kind: "directory", id: this.nextId++, modified, entries: new Map() };
  }

  touch(node: DiskNode) {
    node.modified = Date.now();
    this.dirty = true;
  }

  createFile(parent: DirectoryNode, name: string): FileNode {
    const file: FileNode = { kind: "file", id: this.nextId++, modified: 0, size: 0, pages: [] };
    this.touch(file);
    parent.entries.set(name, file);
    this.touch(parent);
    return file;
  }

  createDirectory(parent: DirectoryNode, name: string): DirectoryNode {
    const directory = this.makeDirectory();
    parent.entries.set(name, directory);
    this.touch(parent);
    return directory;
  }

  remove(parent: DirectoryNode, name: string) {
    const node = parent.entries.get(name);
    if (!node) return;
    parent.entries.delete(name);
    this.touch(parent);
    this.release(node);
  }

  move(from: DirectoryNode, name: string, to: DirectoryNode, newName: string) {
    const node = from.entries.get(name);
    if (!node) return;
    const replaced = to.entries.get(newName);
    if (replaced === node) return;
    from.entries.delete(name);
    to.entries.set(newName, node);
    if (replaced) this.release(replaced);
    this.touch(from);
    this.touch(to);
  }

  private release(node: DiskNode) {
    if (node.kind === "file") node.pages.forEach((page) => this.freePage(page));
    else node.entries.forEach((child) => this.release(child));
  }

  // ── Contents ──────────────────────────────────────────────────

  read(file: FileNode, at: number, buffer: Uint8Array): number {
    const length = Math.max(0, Math.min(buffer.length, file.size - at));
    for (let done = 0; done < length;) {
      const position = at + done;
      const first = Math.floor(position / PAGE);
      const offset = position % PAGE;
      let run = 1;
      while (first + run < file.pages.length && run * PAGE - offset < length - done
        && file.pages[first + run] === file.pages[first] + run) run++;
      const part = buffer.subarray(done, done + Math.min(run * PAGE - offset, length - done));
      const got = this.data.read(part, { at: file.pages[first] * PAGE + offset });
      if (got < part.length) part.fill(0, got);
      done += part.length;
    }
    return length;
  }

  write(file: FileNode, at: number, bytes: Uint8Array) {
    if (bytes.length === 0) return;
    if (at > file.size) this.resize(file, at);
    const end = at + bytes.length;
    const firstPage = Math.floor(at / PAGE);
    const lastPage = Math.floor((end - 1) / PAGE);
    for (let index = firstPage; index <= lastPage; index++) {
      const old = file.pages[index];
      if (old !== undefined && this.pages[old] === NEW) continue;
      const fresh = this.takePage(index > 0 ? file.pages[index - 1] + 1 : undefined);
      const keepsStart = index === firstPage && at % PAGE !== 0;
      const keepsEnd = index === lastPage && end % PAGE !== 0 && end < file.size;
      if (old !== undefined) {
        if (keepsStart || keepsEnd) {
          const copy = new Uint8Array(PAGE);
          this.data.read(copy, { at: old * PAGE });
          this.put(copy, fresh * PAGE);
        }
        this.freePage(old);
      }
      file.pages[index] = fresh;
    }
    for (let done = 0; done < bytes.length;) {
      const position = at + done;
      const first = Math.floor(position / PAGE);
      const offset = position % PAGE;
      let run = 1;
      while (first + run <= lastPage && file.pages[first + run] === file.pages[first] + run) run++;
      const part = bytes.subarray(done, done + run * PAGE - offset);
      this.put(part, file.pages[first] * PAGE + offset);
      done += part.length;
    }
    file.size = Math.max(file.size, end);
    this.touch(file);
  }

  resize(file: FileNode, size: number) {
    if (size > file.size) {
      const zeros = new Uint8Array(Math.min(size - file.size, 1 << 20));
      while (file.size < size) this.write(file, file.size, zeros.subarray(0, size - file.size));
    } else {
      const keep = Math.ceil(size / PAGE);
      file.pages.splice(keep).forEach((page) => this.freePage(page));
      file.size = size;
    }
    this.touch(file);
  }

  private put(bytes: Uint8Array, at: number) {
    if (this.data.write(bytes, { at }) !== bytes.length) throw new DOMException("Out of space", "QuotaExceededError");
  }

  // ── Pages ─────────────────────────────────────────────────────

  /** Prefer the page right after the file's previous one, so files stay in one run. */
  private takePage(wanted?: number): number {
    if (wanted !== undefined && wanted < this.pageCount && this.pages[wanted] === FREE) return this.claim(wanted);
    if (this.freePages > 0) {
      for (let step = 0; step < this.pageCount; step++) {
        const page = (this.cursor + step) % this.pageCount;
        if (this.pages[page] === FREE) { this.cursor = page + 1; return this.claim(page); }
      }
    }
    if (this.pageCount === this.pages.length) {
      const grown = new Uint8Array(this.pages.length * 2);
      grown.set(this.pages);
      this.pages = grown;
    }
    this.freePages++;
    return this.claim(this.pageCount++);
  }

  private claim(page: number): number {
    this.pages[page] = NEW;
    this.freePages--;
    return page;
  }

  private freePage(page: number) {
    if (this.pages[page] === NEW) { this.pages[page] = FREE; this.freePages++; }
    else this.pages[page] = RETIRED;
  }

  // ── Commits ───────────────────────────────────────────────────

  /** Make everything since the last commit permanent. */
  commit() {
    if (!this.dirty) return;
    const save = (name: string, node: DiskNode): SavedNode => {
      if (node.kind === "directory") {
        return [name, node.modified, [...node.entries].map(([child, value]) => save(child, value))];
      }
      const runs: number[] = [];
      for (const page of node.pages) {
        const last = runs.length - 2;
        if (last >= 0 && runs[last] + runs[last + 1] === page) runs[last + 1]++;
        else runs.push(page, 1);
      }
      return [name, node.modified, node.size, runs];
    };
    this.data.flush();
    const body = new TextEncoder().encode(JSON.stringify(save("", this.root)));
    const bytes = new Uint8Array(HEADER + body.length);
    const view = new DataView(bytes.buffer);
    view.setUint32(0, MAGIC);
    view.setFloat64(4, this.sequence + 1);
    view.setUint32(12, body.length);
    view.setUint32(16, checksum(body));
    bytes.set(body, HEADER);
    const next = this.sequence === 0 ? 0 : 1 - this.slot;
    const store = this.slots[next];
    if (store.write(bytes, { at: 0 }) !== bytes.length) throw new DOMException("Out of space", "QuotaExceededError");
    store.truncate(bytes.length);
    store.flush();
    this.sequence++;
    this.slot = next;
    this.dirty = false;
    // Only now is nothing left that points at the retired pages.
    for (let page = 0; page < this.pageCount; page++) {
      if (this.pages[page] === NEW) this.pages[page] = KEPT;
      else if (this.pages[page] === RETIRED) { this.pages[page] = FREE; this.freePages++; }
    }
    this.trim();
  }

  /** Go back to the last commit. */
  rollback() {
    this.load();
  }

  private trim() {
    let count = this.pageCount;
    while (count > 0 && this.pages[count - 1] === FREE) count--;
    this.freePages -= this.pageCount - count;
    this.pageCount = count;
    this.cursor = Math.min(this.cursor, count);
    this.data.truncate(count * PAGE);
  }

  private readSlot(store: Store): { sequence: number; tree: SavedNode } | null {
    const header = new Uint8Array(HEADER);
    if (store.read(header, { at: 0 }) < HEADER) return null;
    const view = new DataView(header.buffer);
    if (view.getUint32(0) !== MAGIC) return null;
    const length = view.getUint32(12);
    if (length > store.getSize() - HEADER) return null;
    const body = new Uint8Array(length);
    store.read(body, { at: HEADER });
    if (checksum(body) !== view.getUint32(16)) return null;
    return { sequence: view.getFloat64(4), tree: JSON.parse(new TextDecoder().decode(body)) as SavedNode };
  }

  private load() {
    const found = this.slots.map((slot) => this.readSlot(slot));
    this.slot = (found[1]?.sequence ?? 0) > (found[0]?.sequence ?? 0) ? 1 : 0;
    const latest = found[this.slot];
    this.sequence = latest?.sequence ?? 0;
    this.dirty = false;
    this.pages.fill(FREE);
    this.pageCount = 0;
    this.cursor = 0;
    const restore = (saved: SavedNode): DiskNode => {
      if (saved.length === 3) {
        const directory = this.makeDirectory(saved[1]);
        for (const child of saved[2]) directory.entries.set(child[0], restore(child));
        return directory;
      }
      const file: FileNode = { kind: "file", id: this.nextId++, modified: saved[1], size: saved[2], pages: [] };
      for (let run = 0; run < saved[3].length; run += 2) {
        for (let page = saved[3][run], end = page + saved[3][run + 1]; page < end; page++) {
          file.pages.push(page);
          while (page >= this.pages.length) {
            const grown = new Uint8Array(this.pages.length * 2);
            grown.set(this.pages);
            this.pages = grown;
          }
          this.pages[page] = KEPT;
          this.pageCount = Math.max(this.pageCount, page + 1);
        }
      }
      return file;
    };
    this.root = latest ? restore(latest.tree) as DirectoryNode : this.makeDirectory();
    this.freePages = 0;
    for (let page = 0; page < this.pageCount; page++) if (this.pages[page] === FREE) this.freePages++;
    this.trim();
  }
}
