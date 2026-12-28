import { expect, it } from "vitest";
import { findCapitals } from "../src/services/fileCapitals";
import { isAirborne, withAirborne } from "../src/services/eventName";
import type { ProjectScan } from "../src/services/projectScan";

const scan = {
  maps: [{ id: 1, name: "Town", width: 1, height: 1, bgm: "Lappet town", bgs: "", events: [{ id: 1, name: "Door", x: 0, y: 0, pages: [{
    graphic: { character_name: "doors1" }, move_route: { list: [{ code: 44, parameters: [{ name: "Door Enter" }] }] },
    list: [{ code: 250, indent: 0, parameters: [{ name: "Exclaim" }] }, { code: 231, indent: 0, parameters: [1, "intro"] }, { code: 250, indent: 0, parameters: [{ name: "exclaim" }] }],
  }] }] }],
  commonEvents: [], scripts: [], problems: [],
} as unknown as ProjectScan;

it("finds files whose capitals are not the ones asked for", () => {
  const files = ["Audio/BGM/Lappet Town.ogg", "Audio/SE/Door enter.wav", "Audio/SE/Exclaim.ogg", "Graphics/Characters/doors1.png", "Graphics/Pictures/Intro.png",
    "Graphics/Pokemon/Front/Pikachu_1_female.png", "Graphics/Pokemon/Front/PIKACHU.png", "Graphics/Items/potion.png", "Graphics/Items/back.png",
    "Graphics/Battle animations/Glow 1.png", "Graphics/Pokemon/Eggs/000.png"];
  const found = findCapitals(files.map((path) => ({ path, size: 1 })), {
    scan, tilesets: [null], pbs: [{ filename: "pokemon.txt", text: "[PIKACHU]\nName = Pikachu\n" }, { filename: "items.txt", text: "[POTION]\nName = Potion\n" }],
    animations: [{ text: "[Move,X]\n<Glow>\n    Graphic = glow 1\n" }],
  });
  expect(found.map(({ path, fix }) => [path, fix])).toEqual([
    ["Audio/BGM/Lappet Town.ogg", "Lappet town"],
    ["Audio/SE/Door enter.wav", "Door Enter"],
    // Asked for both ways, so no name is right.
    ["Audio/SE/Exclaim.ogg", undefined],
    ["Graphics/Battle animations/Glow 1.png", "glow 1"],
    ["Graphics/Items/potion.png", "POTION"],
    ["Graphics/Pictures/Intro.png", "intro"],
    ["Graphics/Pokemon/Front/Pikachu_1_female.png", "PIKACHU_1_female"],
  ]);
});

it("keeps the rest of an event's name when it takes off", () => {
  expect(withAirborne("Pidgey size(2,1)", true)).toBe("Pidgey size(2,1) airborne");
  expect(withAirborne("Pidgey size(2,1) airborne", false)).toBe("Pidgey size(2,1)");
  expect(withAirborne("Pidgey (Airborne)", false)).toBe("Pidgey");
  expect(isAirborne(withAirborne("", true))).toBe(true);
});
