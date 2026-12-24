import { describe, expect, it } from "vitest";
import { Disk, MemoryStore, PAGE, type DirectoryNode, type FileNode, type Store } from "../src/web/disk";

const stores = () => ({ data: new MemoryStore(), a: new MemoryStore(), b: new MemoryStore() });
const mount = ({ data, a, b }: { data: Store; a: Store; b: Store }) => new Disk(data, [a, b]);
const bytes = (length: number, seed: number) => Uint8Array.from({ length }, (_, i) => (i * 31 + seed) & 255);
const content = (disk: Disk, name: string) => {
  const node = disk.root.entries.get(name) as FileNode;
  const buffer = new Uint8Array(node.size);
  expect(disk.read(node, 0, buffer)).toBe(node.size);
  return buffer;
};
function random(seed: number) {
  return (limit: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed % limit; };
}

describe("web disk", () => {
  it("matches a plain model through thousands of random edits, commits, crashes and reopens", () => {
    const next = random(7);
    const backing = stores();
    let disk = mount(backing);
    let model = new Map<string, Uint8Array>();
    let committed = new Map<string, Uint8Array>();
    const copy = (from: Map<string, Uint8Array>) => new Map([...from].map(([k, v]) => [k, v.slice()]));
    for (let step = 0; step < 4000; step++) {
      const name = `f${next(12)}`;
      const node = disk.root.entries.get(name) as FileNode | undefined;
      const action = next(20);
      if (action < 9) {
        const file = node ?? disk.createFile(disk.root, name);
        const old = model.get(name) ?? new Uint8Array(0);
        const at = next(old.length + PAGE * 2);
        const added = bytes(next(PAGE * 4), step);
        disk.write(file, at, added);
        const size = added.length ? Math.max(old.length, at + added.length) : old.length;
        const now = new Uint8Array(size);
        now.set(old);
        now.set(added, added.length ? at : 0);
        model.set(name, now);
      } else if (action < 11 && node) {
        const size = next(node.size + PAGE);
        disk.resize(node, size);
        const now = new Uint8Array(size);
        now.set(model.get(name)!.subarray(0, size));
        model.set(name, now);
      } else if (action < 13) {
        disk.remove(disk.root, name);
        model.delete(name);
      } else if (action < 15 && node) {
        const to = `f${next(12)}`;
        disk.move(disk.root, name, disk.root, to);
        const moved = model.get(name)!;
        model.delete(name);
        model.set(to, moved);
      } else if (action < 18) {
        disk.commit();
        committed = copy(model);
      } else if (action === 18) {
        // The tab closes without a commit.
        disk = mount(backing);
        model = copy(committed);
      } else {
        disk.rollback();
        model = copy(committed);
      }
      if (step % 10 === 0) {
        expect([...disk.root.entries.keys()].sort()).toEqual([...model.keys()].sort());
        for (const [key, value] of model) expect(Buffer.compare(content(disk, key), value)).toBe(0);
      }
    }
  });

  it("falls back to the commit before when the newest index is damaged", () => {
    const backing = stores();
    const disk = mount(backing);
    const file = disk.createFile(disk.root, "map");
    disk.write(file, 0, bytes(9000, 1));
    disk.commit();
    disk.write(file, 0, bytes(9000, 2));
    disk.commit();
    backing.b.write(new Uint8Array([1, 2, 3]), { at: 60 });
    expect(Buffer.compare(content(mount(backing), "map"), bytes(9000, 1))).toBe(0);
  });

  it("gives space back once a deleted project is committed", () => {
    const backing = stores();
    const disk = mount(backing);
    const folder = disk.createDirectory(disk.root, "project") as DirectoryNode;
    disk.write(disk.createFile(folder, "big"), 0, bytes(PAGE * 50, 3));
    disk.commit();
    expect(backing.data.getSize()).toBe(PAGE * 50);
    disk.remove(disk.root, "project");
    disk.commit();
    expect(backing.data.getSize()).toBe(0);
  });

  it("reports a full disk instead of saving part of a file", () => {
    const backing = stores();
    const disk = mount(backing);
    disk.commit();
    backing.data.write = () => 0;
    expect(() => disk.write(disk.createFile(disk.root, "x"), 0, bytes(10, 1))).toThrow(DOMException);
    disk.rollback();
    expect(disk.root.entries.size).toBe(0);
  });
});
