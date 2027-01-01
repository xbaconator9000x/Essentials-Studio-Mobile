/**
 * Finds parts of a map the player can never get to. It is generous on purpose: water, ledges and
 * anything an event stands on all count as open, so what is left is closed off by the map itself.
 */
import type { MapRenderData, RpgEvent, TilesetRenderInfo } from "../types";
import { boundedAsyncMap } from "./boundedAsyncMap";
import type { MapConnection } from "./mapConnections";
import type { Problem } from "./projectCheck";
import { eachCommandList, textRuns, type ProjectScan, type ScannedMap } from "./projectScan";
import { loadMap, loadTileset } from "./tauriApi";

/** The ground of every map, read from disk. One that can't be read is left out. */
export async function loadMapTiles(projectPath: string, mapIds: readonly number[]): Promise<Map<number, MapTiles>> {
  const sets = new Map<number, Promise<TilesetRenderInfo>>();
  const loaded = new Map<number, MapTiles>();
  await boundedAsyncMap(mapIds, 3, async (id) => {
    try {
      const { width, height, tiles, tileset_id: set } = await loadMap(projectPath, id);
      if (!sets.has(set)) sets.set(set, loadTileset(projectPath, set));
      loaded.set(id, { data: { width, height, tiles }, tileset: await sets.get(set)! });
    } catch { /* Said elsewhere. */ }
  });
  return loaded;
}

export interface MapTiles { data: Pick<MapRenderData, "width" | "height" | "tiles">; tileset: Pick<TilesetRenderInfo, "passages" | "priorities" | "terrain_tags"> }
interface Spot { mapId: number; x: number; y: number }

const LEDGE = 1, NEUTRAL = 13, BRIDGE = 15;
const WATER = new Set([5, 6, 7, 8, 9, 18, 19, 20, 21]);
/** Direction, step across and step down. */
const STEPS = [[2, 0, 1], [4, -1, 0], [6, 1, 0], [8, 0, -1]] as const;
/** What a command list can hold without doing anything for the player. */
const NOTHING = new Set([0, 108, 408]);

class Ground {
  readonly width: number;
  readonly height: number;
  private readonly tiles: number[];
  private readonly set: MapTiles["tileset"];

  constructor({ data, tileset }: MapTiles) { this.width = data.width; this.height = data.height; this.tiles = data.tiles; this.set = tileset; }

  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  private at(x: number, y: number) {
    const size = this.width * this.height, here = y * this.width + x;
    return [2, 1, 0].map((layer) => this.tiles[layer * size + here] ?? 0).filter((id) => id > 0);
  }
  private tagged(x: number, y: number, wanted: (tag: number) => boolean) { return this.at(x, y).some((id) => wanted(this.set.terrain_tags[id] ?? 0)); }
  counter(x: number, y: number) { return this.inside(x, y) && this.at(x, y).some((id) => ((this.set.passages[id] ?? 0) & 0x80) !== 0); }

  /** Whether the ground lets the player leave or arrive on that side. */
  open(x: number, y: number, direction: number): boolean {
    if (!this.inside(x, y)) return false;
    // A bridge can be walked over and under, so it is left open.
    if (this.tagged(x, y, (tag) => WATER.has(tag) || tag === LEDGE || tag === BRIDGE)) return true;
    for (const id of this.at(x, y)) {
      if ((this.set.terrain_tags[id] ?? 0) === NEUTRAL) continue;
      const passage = this.set.passages[id] ?? 0;
      if (passage & (1 << (direction / 2 - 1)) || (passage & 0x0f) === 0x0f) return false;
      if (!this.set.priorities[id]) return true;
    }
    return true;
  }
  steps(x: number, y: number) {
    return STEPS.filter(([direction, dx, dy]) => this.open(x, y, direction) && this.open(x + dx, y + dy, 10 - direction)).map(([, dx, dy]) => ({ x: x + dx, y: y + dy }));
  }

  /** Every tile that can be walked to from these, one flag each. */
  reach(from: readonly { x: number; y: number }[]): Uint8Array {
    const seen = new Uint8Array(this.width * this.height);
    const todo = from.filter(({ x, y }) => this.inside(x, y));
    todo.forEach(({ x, y }) => { seen[y * this.width + x] = 1; });
    while (todo.length) {
      const { x, y } = todo.pop()!;
      for (const next of this.steps(x, y)) {
        const index = next.y * this.width + next.x;
        if (!seen[index]) { seen[index] = 1; todo.push(next); }
      }
    }
    return seen;
  }
}

const sizeOf = (event: RpgEvent) => {
  const size = event.name.match(/size\((\d+),(\d+)\)/i);
  return { width: Math.max(1, Number(size?.[1] ?? 1)), height: Math.max(1, Number(size?.[2] ?? 1)) };
};
/** Set off by the player walking up to it or onto it. A bird that flies about over everything can come to them. */
const needsPlayer = (event: RpgEvent) => event.pages.some((page) => page.trigger <= 2 && !(page.through && page.move_type !== 0) && page.list.some(({ code }) => !NOTHING.has(code)));

function canUse(event: RpgEvent, ground: Ground, seen: Uint8Array): boolean {
  const { width, height } = sizeOf(event);
  const reached = (x: number, y: number) => ground.inside(x, y) && seen[y * ground.width + x] === 1;
  for (let w = 0; w < width; w++) for (let h = 0; h < height; h++) {
    const x = event.x + w, y = event.y - h;
    if (reached(x, y)) return true;
    for (const [, dx, dy] of STEPS) {
      if (reached(x + dx, y + dy)) return true;
      // Over a shop counter.
      if (ground.counter(x + dx, y + dy) && reached(x + dx * 2, y + dy * 2)) return true;
    }
  }
  return false;
}

/** The open tiles along the edges that another map joins on to. */
function ways(map: ScannedMap, ground: Ground, connections: readonly MapConnection[]): { x: number; y: number }[] {
  const sides = new Set(connections.flatMap((one) => [...(one.map1 === map.id ? [one.dir1] : []), ...(one.map2 === map.id ? [one.dir2] : [])]));
  const along = (length: number, direction: number, tile: (index: number) => { x: number; y: number }) =>
    Array.from({ length }, (_, index) => tile(index)).filter(({ x, y }) => ground.open(x, y, direction));
  return [...sides].flatMap((side) => {
    if (side === "N") return along(ground.width, 8, (x) => ({ x, y: 0 }));
    if (side === "S") return along(ground.width, 2, (x) => ({ x, y: ground.height - 1 }));
    if (side === "W") return along(ground.height, 4, (y) => ({ x: 0, y }));
    if (side === "E") return along(ground.height, 6, (y) => ({ x: ground.width - 1, y }));
    return [];
  });
}

export function checkMaps(scan: ProjectScan, tiles: ReadonlyMap<number, MapTiles>, connections: readonly MapConnection[], start: Spot | null): Problem[] {
  const arrivals: (Spot & { from?: Problem["targets"][number] })[] = start ? [start] : [];
  /** Sent to from a script, where there is no telling which tile. */
  const unsure = new Set<number>();
  eachCommandList(scan, (list, at) => {
    list.forEach(({ code, parameters: p }, index) => {
      if (code === 201 && p[0] === 0) arrivals.push({ mapId: Number(p[1]), x: Number(p[2]), y: Number(p[3]), from: at(index) });
    });
    for (const run of textRuns(list)) {
      if (run.kind === "script") for (const [, id] of run.text.matchAll(/(?:new_map_id\s*=|pbTransfer\w*\s*\(?|map_id\s*=)\s*(\d+)/g)) unsure.add(Number(id));
    }
  });
  const stuck: Problem = { severity: "warning", title: "The player arrives here and can't move", targets: [] };
  const found: Problem[] = [];
  for (const map of scan.maps) {
    const loaded = tiles.get(map.id);
    if (!loaded) continue;
    const ground = new Ground(loaded);
    const here = arrivals.filter(({ mapId, x, y }) => mapId === map.id && ground.inside(x, y));
    for (const { x, y, from } of here) if (from && !ground.steps(x, y).length) stuck.targets.push(from);
    const from = [...here, ...ways(map, ground, connections)];
    // An intro has somewhere to stand and nowhere to go. It runs by itself.
    if (unsure.has(map.id) || !from.some(({ x, y }) => ground.steps(x, y).length)) continue;
    const seen = ground.reach(from);
    const shut = map.events.filter((event) => needsPlayer(event) && !canUse(event, ground, seen));
    if (shut.length) {
      found.push({
        severity: "warning", title: `The player can't walk to ${shut.length === 1 ? "this event" : "these events"} on ${map.name}`,
        targets: shut.map((event) => ({ type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: 0 })),
      });
    }
  }
  return [...(stuck.targets.length ? [stuck] : []), ...found];
}
