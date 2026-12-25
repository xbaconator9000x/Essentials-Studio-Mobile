/**
 * Where connected maps sit beside each other, in tiles, and which connections
 * a layout needs. The rules are the game's own: each side of a connection names
 * a point on one map's edge, and the two points are the same place.
 */
import type { MapConnection } from "./mapConnections";

export interface Size { width: number; height: number }
export interface Spot { x: number; y: number }
/** A connection and the file it came from. */
export interface WorldLink extends MapConnection { file?: string }

const OPPOSITE: Record<string, string> = { N: "S", S: "N", E: "W", W: "E" };

function point(size: Size, side: string, offset: number): Spot {
  switch (side) {
    case "N": return { x: offset, y: 0 };
    case "S": return { x: offset, y: size.height };
    case "W": return { x: 0, y: offset };
    default: return { x: size.width, y: offset };
  }
}

/** How far the second map's corner is from the first's. */
export function reach(link: MapConnection, sizes: ReadonlyMap<number, Size>): Spot | null {
  const one = sizes.get(link.map1), two = sizes.get(link.map2);
  if (!one || !two || OPPOSITE[link.dir1] !== link.dir2) return null;
  const a = point(one, link.dir1, link.offset1), b = point(two, link.dir2, link.offset2);
  return { x: a.x - b.x, y: a.y - b.y };
}

export interface World {
  spots: Map<number, Spot>;
  /** Connections that disagree with the others, or name a map that is not there. */
  faults: WorldLink[];
}

const GAP = 12;

/** Place every connected map. Groups that `before` already placed stay where they were. */
export function layOut(links: readonly WorldLink[], sizes: ReadonlyMap<number, Size>, before?: ReadonlyMap<number, Spot>): World {
  const near = new Map<number, { to: number; by: Spot }[]>();
  const faults: WorldLink[] = [];
  const join = (from: number, to: number, by: Spot) => near.set(from, [...near.get(from) ?? [], { to, by }]);
  const parent = new Map<number, number>();
  const groupOf = (id: number): number => {
    let at = id;
    while (parent.has(at)) at = parent.get(at)!;
    return at;
  };
  const sound: { link: WorldLink; by: Spot }[] = [];
  for (const link of links) {
    const by = reach(link, sizes);
    if (!by || link.map1 === link.map2) { faults.push(link); continue; }
    sound.push({ link, by });
    // Earlier lines decide where maps go. Later ones can only agree or be wrong.
    const one = groupOf(link.map1), two = groupOf(link.map2);
    if (one === two) continue;
    parent.set(two, one);
    join(link.map1, link.map2, by);
    join(link.map2, link.map1, { x: -by.x, y: -by.y });
  }

  const spots = new Map<number, Spot>();
  const loose: Map<number, Spot>[] = [];
  const seen = new Set<number>();
  for (const root of near.keys()) {
    if (seen.has(root)) continue;
    const group = new Map<number, Spot>([[root, { x: 0, y: 0 }]]);
    for (const [id, at] of group) for (const { to, by } of near.get(id)!) if (!group.has(to)) group.set(to, { x: at.x + by.x, y: at.y + by.y });
    group.forEach((_, id) => seen.add(id));
    const anchor = [...group.keys()].find((id) => before?.has(id));
    if (anchor === undefined) { loose.push(group); continue; }
    const from = group.get(anchor)!, to = before!.get(anchor)!;
    group.forEach((at, id) => spots.set(id, { x: at.x - from.x + to.x, y: at.y - from.y + to.y }));
  }
  // The largest group first, then the rest in rows beside and below it.
  loose.sort((a, b) => b.size - a.size);
  const across = Math.max(120, bounds(loose[0] ?? new Map(), sizes)?.width ?? 0);
  const start = bounds(spots, sizes);
  let x = 0, y = start ? start.y + start.height + GAP : 0, row = 0;
  for (const group of loose) {
    const box = bounds(group, sizes)!;
    if (x > 0 && x + box.width > across) { x = 0; y += row + GAP; row = 0; }
    group.forEach((at, id) => spots.set(id, { x: at.x - box.x + x, y: at.y - box.y + y }));
    x += box.width + GAP;
    row = Math.max(row, box.height);
  }
  for (const { link, by } of sound) {
    const a = spots.get(link.map1)!, b = spots.get(link.map2)!;
    if (b.x - a.x !== by.x || b.y - a.y !== by.y) faults.push(link);
  }
  return { spots, faults };
}

export function bounds(spots: ReadonlyMap<number, Spot>, sizes: ReadonlyMap<number, Size>): (Spot & Size) | null {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  spots.forEach(({ x, y }, id) => {
    const { width, height } = sizes.get(id)!;
    left = Math.min(left, x); top = Math.min(top, y);
    right = Math.max(right, x + width); bottom = Math.max(bottom, y + height);
  });
  return left === Infinity ? null : { x: left, y: top, width: right - left, height: bottom - top };
}

const overlap = (a: number, aLength: number, b: number, bLength: number) => Math.min(a + aLength, b + bLength) - Math.max(a, b);

/** Maps this one would lie on top of. */
export function covered(id: number, at: Spot, spots: ReadonlyMap<number, Spot>, sizes: ReadonlyMap<number, Size>): number[] {
  const size = sizes.get(id)!;
  return [...spots].filter(([other, spot]) => {
    const its = sizes.get(other)!;
    return other !== id && overlap(at.x, size.width, spot.x, its.width) > 0 && overlap(at.y, size.height, spot.y, its.height) > 0;
  }).map(([other]) => other);
}

/** The connections a map has when it stands here: one for each map it shares part of an edge with. */
export function linksAt(id: number, at: Spot, spots: ReadonlyMap<number, Spot>, sizes: ReadonlyMap<number, Size>): MapConnection[] {
  const size = sizes.get(id)!;
  const links: MapConnection[] = [];
  spots.forEach((spot, other) => {
    if (other === id) return;
    const its = sizes.get(other)!;
    // Offsets start where the shared part does, so one of them is always 0.
    const add = (dir1: string, along: number) => links.push({
      map1: id, dir1, offset1: Math.max(0, along), map2: other, dir2: OPPOSITE[dir1], offset2: Math.max(0, -along),
    });
    if (overlap(at.x, size.width, spot.x, its.width) > 0) {
      if (at.y === spot.y + its.height) add("N", spot.x - at.x);
      if (at.y + size.height === spot.y) add("S", spot.x - at.x);
    }
    if (overlap(at.y, size.height, spot.y, its.height) > 0) {
      if (at.x === spot.x + its.width) add("W", spot.y - at.y);
      if (at.x + size.width === spot.x) add("E", spot.y - at.y);
    }
  });
  return links;
}

/** Pull a map being dragged flush against an edge it is nearly touching. */
export function snap(id: number, at: Spot, spots: ReadonlyMap<number, Spot>, sizes: ReadonlyMap<number, Size>, within: number): Spot {
  const size = sizes.get(id)!;
  const round = { x: Math.round(at.x), y: Math.round(at.y) };
  let best = round, distance = within + 0.001;
  const offer = (x: number, y: number) => {
    const far = Math.abs(x - at.x) + Math.abs(y - at.y);
    if (far < distance && covered(id, { x, y }, spots, sizes).length === 0) { best = { x, y }; distance = far; }
  };
  spots.forEach((spot, other) => {
    if (other === id) return;
    const its = sizes.get(other)!;
    if (overlap(round.x, size.width, spot.x, its.width) > 0) {
      offer(round.x, spot.y + its.height);
      offer(round.x, spot.y - size.height);
    }
    if (overlap(round.y, size.height, spot.y, its.height) > 0) {
      offer(spot.x + its.width, round.y);
      offer(spot.x - size.width, round.y);
    }
  });
  return best;
}

/** All connections after a map moves. One that still says the same thing keeps its line in the file. */
export function moveMap(links: readonly WorldLink[], id: number, wanted: readonly MapConnection[], sizes: ReadonlyMap<number, Size>): WorldLink[] {
  const left = [...wanted];
  const kept = links.filter((link) => {
    if (link.map1 !== id && link.map2 !== id) return true;
    const by = reach(link, sizes);
    const other = link.map1 === id ? link.map2 : link.map1;
    const index = left.findIndex((one) => {
      if (one.map2 !== other || !by) return false;
      const next = reach(one, sizes)!;
      const sign = link.map1 === id ? 1 : -1;
      return next.x === by.x * sign && next.y === by.y * sign;
    });
    if (index < 0) return false;
    left.splice(index, 1);
    return true;
  });
  return [...kept, ...left];
}
