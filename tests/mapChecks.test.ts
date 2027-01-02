import { describe, expect, it, vi } from "vitest";
vi.mock("../src/services/tauriApi", () => ({}));
import { checkMaps, type MapTiles } from "../src/services/mapChecks";
import type { ProjectScan } from "../src/services/projectScan";
import type { EventCommand, RpgEvent } from "../src/types";

/** 1 is ground, 2 a wall, 3 water, 4 a shop counter. */
const tileset: MapTiles["tileset"] = { passages: [0, 0, 15, 15, 15 | 0x80], priorities: [0, 0, 0, 0, 0], terrain_tags: [0, 0, 0, 7, 0] };
const KEY: Record<string, number> = { ".": 1, "#": 2, "~": 3, "=": 4 };
const ground = (...rows: string[]): MapTiles => {
  const width = rows[0].length, size = width * rows.length, tiles = new Array<number>(size * 3).fill(0);
  rows.join("").split("").forEach((one, index) => { tiles[index] = KEY[one]; });
  return { data: { width, height: rows.length, tiles }, tileset };
};
const command = (code: number, ...parameters: unknown[]): EventCommand => ({ code, indent: 0, parameters });
const event = (id: number, x: number, y: number, page: object = {}): RpgEvent => ({
  id, name: `EV${id}`, x, y,
  pages: [{ trigger: 0, through: false, move_type: 0, graphic: { character_name: "NPC" }, list: [command(101, "Hi"), command(0)], ...page }],
} as unknown as RpgEvent);
const check = (map: MapTiles, events: RpgEvent[], start = { mapId: 1, x: 0, y: 0 }, connections: Parameters<typeof checkMaps>[2] = []) =>
  checkMaps({ maps: [{ id: 1, name: "Town", width: 0, height: 0, events }], commonEvents: [], scripts: [], problems: [] } as ProjectScan, new Map([[1, map]]), connections, start)
    .map(({ title, targets }) => `${title}: ${targets.map((target) => "eventId" in target ? target.eventId : "?").join()}`);

describe("places the player can't walk to", () => {
  it("finds someone behind a wall, and no one else", () => {
    expect(check(ground("..#.", "..#."), [event(1, 1, 1), event(2, 3, 0)])).toEqual(["The player can't walk to this event on Town: 2"]);
  });
  it("lets the player surf, and talk over a counter", () => {
    expect(check(ground("..~.", "####"), [event(1, 3, 0)])).toEqual([]);
    expect(check(ground("..=.#", "#####"), [event(1, 3, 0)])).toEqual([]);
  });
  it("leaves alone what needs no walking to, and birds that fly about", () => {
    const shut = ground("..#.");
    expect(check(shut, [event(1, 3, 0, { trigger: 3 }), event(2, 3, 0, { through: true, move_type: 1 }), event(3, 3, 0, { list: [command(108, "note"), command(0)] })])).toEqual([]);
  });
  it("counts the ways in from a joined map and from a door", () => {
    const shut = ground("..#..");
    expect(check(shut, [event(1, 3, 0)], undefined, [{ map1: 1, dir1: "E", offset1: 0, map2: 2, dir2: "W", offset2: 0 }])).toEqual([]);
    expect(check(shut, [event(1, 3, 0), event(2, 0, 0, { list: [command(201, 0, 1, 3, 0, 2, 0), command(0)] })])).toEqual([]);
  });
  it("says nothing of a map it knows no way into", () => {
    expect(check(ground("..#."), [event(1, 3, 0)], { mapId: 9, x: 0, y: 0 })).toEqual([]);
  });
  it("leaves an intro alone, where the player can't move at all", () => {
    expect(check(ground(".#.", "##."), [event(1, 2, 0)])).toEqual([]);
  });
  it("finds a door that leaves the player stuck", () => {
    expect(check(ground(".#.", "..#"), [event(1, 0, 0, { list: [command(201, 0, 1, 2, 0, 2, 0), command(0)] })])).toEqual(["The player arrives here and can't move: 1"]);
  });
});
