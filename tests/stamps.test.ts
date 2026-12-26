// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { copyTileRegion, pasteTileRegion } from "../src/services/mapEditor";
import { findPieces, makePiece, placeAt, readStamps, stampKey, standsOnGround, trim, writeStamps } from "../src/services/stamps";

/** Three layers drawn as rows of numbers; 0 is empty. */
const map = (...layers: string[][]) => ({
  id: 1, tileset_id: 1, events: [], width: layers[0][0].length, height: layers[0].length,
  tiles: layers.flatMap((rows) => [...rows.join("")].map((tile) => Number(tile) && Number(tile) + 384)),
});
const forest = () => map(
  ["1111111", "1111111", "1111111", "1111111"],
  ["0000000", "5000500", "0000000", "0000900"],
  ["6000600", "0000000", "0000000", "0000000"],
);

beforeEach(() => localStorage.clear());

describe("stamps", () => {
  it("finds things that repeat, with all the layers they stand in", () => {
    expect(findPieces([forest()])).toEqual([{ width: 1, height: 2, layers: [[], [0, 389], [390, 0]] }]);
  });

  it("puts a tree down standing on the tile that was tapped, leaving the ground", () => {
    const target = forest();
    const [tree] = findPieces([target]);
    const at = placeAt(tree, { x: 2, y: 3 });
    expect(at).toEqual({ x: 2, y: 2 });
    const changes = pasteTileRegion(target, tree, at, -1, "preserve");
    expect(changes.map(({ x, y, layer, newTileId }) => [x, y, layer, newTileId])).toEqual([[2, 3, 1, 389], [2, 2, 2, 390]]);
  });

  it("keeps the ground only when asked, and drops empty edges", () => {
    const copied = copyTileRegion(forest(), { x1: 0, y1: 0, x2: 2, y2: 3 }, -1);
    expect(standsOnGround(copied)).toBe(true);
    expect(makePiece(copied, false)).toMatchObject({ width: 1, height: 2 });
    expect(makePiece(copied, true)).toMatchObject({ width: 3, height: 4 });
    expect(trim({ width: 1, height: 1, layers: [[], [0], [0]] })).toBeNull();
  });

  it("saves stamps for a tileset and ignores damaged ones", () => {
    const key = stampKey({ tileset_name: "Outside", autotile_names: ["Sea", ""] });
    const stamp = { id: "a", name: "Tree", width: 1, height: 2, layers: [[], [0, 389], [390, 0]] };
    expect(writeStamps(key, [stamp])).toBe(true);
    expect(readStamps(key)).toEqual([stamp]);
    expect(readStamps("other")).toEqual([]);
    localStorage.setItem("essentials-studio:stamps", JSON.stringify({ [key]: [stamp, { ...stamp, width: 9 }, null] }));
    expect(readStamps(key)).toEqual([stamp]);
    localStorage.setItem("essentials-studio:stamps", "{");
    expect(readStamps(key)).toEqual([]);
  });
});
