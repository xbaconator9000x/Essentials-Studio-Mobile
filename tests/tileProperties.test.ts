import { tagsIn } from "../src/services/terrainTags";
import { describe, expect, it } from "vitest";
import { cycleForward, putDown, tappedSide } from "../src/components/DatabaseEditor/controls/TilePropertyEditor";

describe("tile property taps", () => {
  it("blocks and opens a tile without losing its bush and counter flags", () => {
    expect(cycleForward("passage", 0x40)).toBe(0x4f);
    expect(cycleForward("passage", 0xcf)).toBe(0xc0);
    expect(cycleForward("passage_4dir", 0x81)).toBe(0x8f);
  });

  it("puts down what was chosen, and clears it when tapped again", () => {
    expect([putDown(7, 0), putDown(7, 2), putDown(7, 7)]).toEqual([7, 7, 0]);
  });

  it("reads the tags a game's own scripts set up, however they are written", () => {
    expect(tagsIn(["GameData::TerrainTag.register({\n  :id        => :TallGrass,\n  :id_number => 10\n})\nGameData::TerrainTag.register({ id: :LavaFlow, id_number: 30 })"]))
      .toEqual([{ id: 10, name: "Very tall grass" }, { id: 30, name: "Lava flow" }]);
  });

  it("finds the side of the tile that was tapped", () => {
    expect([tappedSide(0, 10), tappedSide(-10, 2), tappedSide(10, 2), tappedSide(1, -10)]).toEqual([1, 2, 4, 8]);
  });
});
