import { describe, expect, it } from "vitest";
import { teachIn } from "../src/services/learners";
import { hitPatch, nextHit } from "../src/services/typeChart";
import { EVOLUTION_METHODS, evolutionNeeds } from "../src/services/pbsOptions";

const text = ["# My dex", "[PIKACHU]", "Name = Pikachu", "TutorMoves = THUNDER,SURF # keep", "Mine = 1", "#---", "[EEVEE]", "Name = Eevee", "[DITTO]", "Name = Ditto", "TutorMoves = SURF", ""].join("\r\n");

describe("who can learn a move", () => {
  it("adds and takes it away without touching anything else", () => {
    const next = teachIn("pokemon.txt", text, "SURF", new Map([["EEVEE", true], ["DITTO", false], ["PIKACHU", true]]));
    expect(next).toContain("TutorMoves = THUNDER,SURF # keep\r\nMine = 1\r\n");
    expect(next).toMatch(/\[EEVEE\]\r\nName = Eevee\r\nTutorMoves = SURF/);
    expect(next).toMatch(/\[DITTO\]\r\nName = Ditto\r\n(?!TutorMoves)/);
    expect(next.startsWith("# My dex\r\n")).toBe(true);
  });
  it("leaves the file as it was when nothing changes", () => {
    expect(teachIn("pokemon.txt", text, "SURF", new Map([["PIKACHU", true], ["EEVEE", false]]))).toBe(text);
  });
  it("writes the move after the ones already there", () => {
    expect(teachIn("pokemon.txt", text, "DIG", new Map([["PIKACHU", true]]))).toContain("THUNDER,SURF,DIG");
  });
});

describe("the type chart", () => {
  it("goes round every answer and back, keeping each type in one list", () => {
    let hit = 1, type = { weaknesses: ["FIRE"], resistances: [] as string[], immunities: ["GHOST"] };
    const seen = [];
    for (let i = 0; i < 4; i++) { hit = nextHit(hit); type = hitPatch(type, "WATER", hit); seen.push([hit, Object.values(type).filter((list) => list.includes("WATER")).length]); }
    expect(seen).toEqual([[2, 1], [0.5, 1], [0, 1], [1, 0]]);
    expect(type).toEqual({ weaknesses: ["FIRE"], resistances: [], immunities: ["GHOST"] });
  });
});

describe("what an evolution needs", () => {
  it("offers a list wherever the game wants the name of something", () => {
    expect(["ItemMale", "HasMove", "HasMoveType", "TradeSpecies", "Location", "Trade", "LevelDay", "MyPluginMethod"].map(evolutionNeeds))
      .toEqual(["item", "move", "type", "species", "map", "nothing", "number", "words"]);
    expect(EVOLUTION_METHODS.filter((method) => /Item/.test(method) && evolutionNeeds(method) !== "item")).toEqual([]);
  });
});
