import { describe, expect, it } from "vitest";
import type { EncounterTable } from "../src/types/pbsEntityTypes";
import { tableFor, WildSteps } from "../src/services/walkTest/encounters";

const slot = (species: string, probability = 1) => ({ species, probability, minLevel: 2, maxLevel: 4 });
const land: EncounterTable = { type: "Land", density: 20, slots: [slot("A", 90), slot("B", 10)] };
const night: EncounterTable = { type: "LandNight", density: 20, slots: [slot("N")] };

/** The same numbers every run. */
function dice(seed = 7) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

describe("wild encounters", () => {
  it("uses the table for the time of day, then the usual one", () => {
    expect(tableFor([land, night], "Land", 23)).toBe(night);
    expect(tableFor([land, night], "Land", 12)).toBe(land);
    expect(tableFor([{ ...land, type: "LandMorning" }, land], "Land", 7)?.type).toBe("LandMorning");
    expect(tableFor([land], "Water", 12)).toBeNull();
  });

  it("needs grass for land tables, anywhere for caves, and water for surfing", () => {
    const meets = (type: string, terrain: number, surfing = false) =>
      new WildSteps().take([{ ...land, type, density: 100 }], terrain, surfing, 12, () => 0) !== null;
    expect([meets("Land", 2), meets("Land", 0), meets("Cave", 0), meets("Water", 0), meets("Water", 7, true)])
      .toEqual([true, false, true, false, true]);
  });

  it("follows the chances written in the table", () => {
    const steps = new WildSteps(), random = dice();
    const met = { A: 0, B: 0 };
    let walked = 0;
    for (; met.A + met.B < 2000; walked++) {
      const found = steps.take([land], 2, false, 12, random);
      if (!found) continue;
      met[found.species as "A" | "B"]++;
      expect(found.level).toBeGreaterThanOrEqual(2); expect(found.level).toBeLessThanOrEqual(4);
    }
    expect(met.B / 2000).toBeGreaterThan(0.07); expect(met.B / 2000).toBeLessThan(0.13);
    // At 20 in 100 with safe first steps, that is about one in every eleven steps.
    expect(walked / 2000).toBeGreaterThan(8); expect(walked / 2000).toBeLessThan(13);
  });
});
