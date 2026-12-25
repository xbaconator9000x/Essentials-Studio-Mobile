/**
 * Stamps: pieces of a map, such as a tree or a house, with every layer they
 * use. They belong to a tileset, so they work on every map drawn with it.
 */
import type { MapRenderData } from "../types";
import type { TileClipboard } from "./mapEditor";

export interface Stamp extends TileClipboard { id: string; name: string }

/** The same tileset means the same pictures, whichever project it is in. */
export const stampKey = (tileset: { tileset_name: string; autotile_names: readonly string[] }) =>
  [tileset.tileset_name, ...tileset.autotile_names].join("|").toLowerCase();

const STORE = "essentials-studio:stamps";
const MOST_SIDE = 64;

function isStamp(value: unknown): value is Stamp {
  const { id, name, width, height, layers } = (value ?? {}) as Partial<Stamp>;
  return typeof id === "string" && typeof name === "string"
    && Number.isInteger(width) && Number.isInteger(height) && width! > 0 && height! > 0 && width! <= MOST_SIDE && height! <= MOST_SIDE
    && Array.isArray(layers) && layers.length === 3
    && layers.every((layer) => Array.isArray(layer) && (layer.length === 0 || layer.length === width! * height!)
      && layer.every((tile) => Number.isInteger(tile) && tile >= 0 && tile < 65536));
}

function readAll(): Record<string, unknown> {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return all && typeof all === "object" && !Array.isArray(all) ? all as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export function readStamps(key: string): Stamp[] {
  const saved = readAll()[key];
  return Array.isArray(saved) ? saved.filter(isStamp) : [];
}

/** False when the device has no room for them. */
export function writeStamps(key: string, stamps: readonly Stamp[]): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...readAll(), [key]: stamps }));
    return true;
  } catch {
    return false;
  }
}

/** A piece without the empty rows and columns around it, or null if nothing is left. */
export function trim(piece: TileClipboard): TileClipboard | null {
  const used = (x: number, y: number) => piece.layers.some((layer) => layer[y * piece.width + x] > 0);
  let left = piece.width, right = -1, top = piece.height, bottom = -1;
  for (let y = 0; y < piece.height; y++) for (let x = 0; x < piece.width; x++) if (used(x, y)) {
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  const width = right - left + 1, height = bottom - top + 1;
  return {
    width, height,
    layers: piece.layers.map((layer) => layer.length === 0 ? []
      : Array.from({ length: width * height }, (_, i) => layer[(top + Math.floor(i / width)) * piece.width + left + i % width])),
  };
}

/** What was picked, with or without the ground beneath it. */
export function makePiece(copied: TileClipboard, ground: boolean): TileClipboard | null {
  return trim(ground ? copied : { ...copied, layers: [[], copied.layers[1], copied.layers[2]] });
}
export const standsOnGround = (copied: TileClipboard) => copied.layers.slice(1).some((layer) => layer.some((tile) => tile > 0));

/** Where a piece goes when a tile is tapped: standing on it, as a tree stands on its trunk. */
export const placeAt = (piece: { width: number; height: number }, tile: { x: number; y: number }) =>
  ({ x: tile.x - Math.floor((piece.width - 1) / 2), y: tile.y - piece.height + 1 });

const LARGEST = 12;

/**
 * Things that stand on the ground in the same way more than once: trees,
 * houses, signs. Layers 2 and 3 are followed tile to tile, so things that touch
 * count as one thing.
 */
export function findPieces(maps: readonly Pick<MapRenderData, "width" | "height" | "tiles">[], most = 24): TileClipboard[] {
  const found = new Map<string, { piece: TileClipboard; times: number }>();
  for (const { width, height, tiles } of maps) {
    const area = width * height;
    const seen = new Uint8Array(area);
    const used = (at: number) => tiles[area + at] > 0 || tiles[2 * area + at] > 0;
    for (let start = 0; start < area; start++) {
      if (seen[start] || !used(start)) continue;
      seen[start] = 1;
      const cells = [start];
      let left = width, right = 0, top = height, bottom = 0;
      for (const at of cells) {
        const x = at % width, y = Math.floor(at / width);
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
        const next = [x > 0 ? at - 1 : -1, x < width - 1 ? at + 1 : -1, at - width, at + width];
        for (const other of next) if (other >= 0 && other < area && !seen[other] && used(other)) { seen[other] = 1; cells.push(other); }
      }
      const w = right - left + 1, h = bottom - top + 1;
      // One tile is quicker to paint, and something this big is scenery rather than a thing.
      if (cells.length < 2 || w > LARGEST || h > LARGEST) continue;
      const second = new Array<number>(w * h).fill(0), third = new Array<number>(w * h).fill(0);
      for (const at of cells) {
        const i = (Math.floor(at / width) - top) * w + at % width - left;
        second[i] = tiles[area + at];
        third[i] = tiles[2 * area + at];
      }
      const key = `${w}:${second.join()}:${third.join()}`;
      const known = found.get(key);
      if (known) known.times++;
      else found.set(key, { piece: { width: w, height: h, layers: [[], second, third] }, times: 1 });
    }
  }
  return [...found.values()].filter(({ times }) => times > 1)
    .sort((a, b) => b.times - a.times || b.piece.width * b.piece.height - a.piece.width * a.piece.height)
    .slice(0, most).map(({ piece }) => piece);
}
