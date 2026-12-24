import { describe, expect, it } from "vitest";
import { cycleForward, tappedSide } from "../src/components/DatabaseEditor/controls/TilePropertyEditor";

describe("tile property taps", () => {
  it("blocks and opens a tile without losing its bush and counter flags", () => {
    expect(cycleForward("passage", 0x40)).toBe(0x4f);
    expect(cycleForward("passage", 0xcf)).toBe(0xc0);
    expect(cycleForward("passage_4dir", 0x81)).toBe(0x8f);
  });

  it("finds the side of the tile that was tapped", () => {
    expect([tappedSide(0, 10), tappedSide(-10, 2), tappedSide(10, 2), tappedSide(1, -10)]).toEqual([1, 2, 4, 8]);
  });
});
