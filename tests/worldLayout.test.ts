import { describe, expect, it } from "vitest";
import { mergeConnections, parseConnections } from "../src/services/mapConnections";
import { covered, layOut, linksAt, moveMap, snap } from "../src/services/worldLayout";

const sizes = new Map([[1, { width: 20, height: 15 }], [2, { width: 10, height: 30 }], [3, { width: 12, height: 12 }], [4, { width: 8, height: 8 }]]);
const text = "# Route (2) - Town (1)\r\n2,S,0,1,N,5\r\n1,E,3,3,W,0\r\n";

describe("world layout", () => {
  it("places maps the way the game joins them", () => {
    const { spots, faults } = layOut(parseConnections(text), sizes);
    const town = spots.get(1)!;
    expect(spots.get(2)).toEqual({ x: town.x + 5, y: town.y - 30 });
    expect(spots.get(3)).toEqual({ x: town.x + 20, y: town.y + 3 });
    expect(faults).toEqual([]);
  });

  it("finds connections that disagree or cannot work", () => {
    const { faults } = layOut(parseConnections(`${text}3,N,0,2,S,0\n1,N,0,3,E,0\n1,N,0,99,S,0`), sizes);
    expect(faults.map(({ map1, map2 }) => [map1, map2])).toEqual([[1, 3], [1, 99], [3, 2]]);
  });

  it("keeps separate groups apart", () => {
    const { spots } = layOut(parseConnections("1,E,0,2,W,0\n3,N,0,4,S,0"), sizes);
    for (const [id, at] of spots) expect(covered(id, at, spots, sizes)).toEqual([]);
  });

  it("turns a position back into the same connections", () => {
    const { spots } = layOut(parseConnections(text), sizes);
    expect(linksAt(1, spots.get(1)!, spots, sizes)).toEqual([
      { map1: 1, dir1: "N", offset1: 5, map2: 2, dir2: "S", offset2: 0 },
      { map1: 1, dir1: "E", offset1: 3, map2: 3, dir2: "W", offset2: 0 },
    ]);
  });

  it("snaps a dragged map flush against its neighbour, never on top of one", () => {
    const spots = new Map([[1, { x: 0, y: 0 }]]);
    expect(snap(4, { x: 3.4, y: 16.6 }, spots, sizes, 3)).toEqual({ x: 3, y: 15 });
    expect(snap(4, { x: 18.2, y: 2 }, spots, sizes, 3)).toEqual({ x: 20, y: 2 });
    expect(snap(4, { x: 40.2, y: 2.7 }, spots, sizes, 3)).toEqual({ x: 40, y: 3 });
  });

  it("changes only the lines of the file it has to", () => {
    const links = parseConnections(text);
    const { spots } = layOut(links, sizes);
    expect(mergeConnections(text, moveMap(links, 1, linksAt(1, spots.get(1)!, spots, sizes), sizes))).toBe(text);
    const at = { x: spots.get(3)!.x, y: spots.get(3)!.y + 4 };
    const moved = moveMap(links, 3, linksAt(3, at, spots, sizes), sizes);
    expect(mergeConnections(text, moved)).toBe("# Route (2) - Town (1)\r\n2,S,0,1,N,5\r\n3,W,0,1,E,7\r\n");
    expect(moveMap(links, 1, [], sizes)).toEqual([]);
  });

  it("leaves placed groups where they are when something else changes", () => {
    const links = parseConnections(text);
    const before = layOut(links, sizes).spots;
    const after = layOut(moveMap(links, 3, [], sizes), sizes, before).spots;
    expect(after.get(2)).toEqual(before.get(2));
    expect(after.has(3)).toBe(false);
  });
});
