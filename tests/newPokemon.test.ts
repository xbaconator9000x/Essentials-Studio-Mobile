import { describe, expect, it } from "vitest";
import { assetFolders, cleanName } from "../src/services/assets";
import { addToDexes, idFrom, readDexes, whatIsWrong, withNewPokemon, type NewPokemon } from "../src/services/newPokemon";
import { battlePositions, battleSprite, blank, clearBackground, contents, iconSheet, mirror, pixelScale, recolour, resize, type Pixels } from "../src/services/pokemonArt";
import type { PokemonEntry } from "../src/types/pbsEntityTypes";

const dot = (image: Pixels, x: number, y: number, colour: number[]) => image.data.set(colour, (y * image.width + x) * 4);
const read = (image: Pixels, x: number, y: number) => [...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4)];
const RED = [200, 40, 40, 255], WHITE = [255, 255, 255, 255];
/** A 10 by 10 drawing on white: a red ring with a white middle. */
const ring = () => {
  const image = blank(10, 10);
  image.data.fill(255);
  for (let y = 3; y < 8; y++) for (let x = 2; x < 7; x++) if (x === 2 || x === 6 || y === 3 || y === 7) dot(image, x, y, RED);
  return image;
};

describe("preparing a sprite", () => {
  it("takes away the background, but not the same colour inside the drawing", () => {
    const clear = clearBackground(ring());
    expect(read(clear, 0, 0)[3]).toBe(0);
    expect(read(clear, 4, 5)).toEqual(WHITE);
    expect(contents(clear)).toEqual({ x: 2, y: 3, width: 5, height: 5 });
    const already = blank(4, 4);
    expect(clearBackground(already)).toBe(already);
  });

  it("finds the real size of enlarged pixel art, and doubles it once", () => {
    const big = resize(ring(), 60, 60);
    expect(pixelScale(big)).toBe(6);
    expect(pixelScale(ring())).toBe(1);
    const sprite = battleSprite(big, 32);
    expect([sprite.width, sprite.height]).toEqual([32, 32]);
    // Twice the drawing's 5 by 5, in the middle, standing on the bottom edge.
    expect(contents(sprite)).toEqual({ x: 10, y: 22, width: 10, height: 10 });
    expect(battleSprite(big, 32)).toEqual(battleSprite(ring(), 32));
  });

  it("shrinks what is too big, and leaves a finished sprite alone", () => {
    const huge = blank(500, 300);
    for (let i = 0; i < huge.data.length; i += 4) huge.data.set([i % 251, 90, i % 13, 255], i);
    const area = contents(battleSprite(huge, 192))!;
    expect(area.width).toBeGreaterThan(185);
    expect(area.width).toBeLessThanOrEqual(192);
    const finished = battleSprite(ring(), 32);
    expect(battleSprite(finished, 32)).toBe(finished);
    expect(() => battleSprite(blank(8, 8))).toThrow("nothing in that picture");
  });

  it("makes a two-step icon, and keeps one that has them", () => {
    const icon = iconSheet(ring());
    expect([icon.width, icon.height]).toEqual([128, 64]);
    const own = blank(64, 32);
    dot(own, 40, 10, RED);
    const kept = iconSheet(own);
    expect(kept.width).toBe(128);
    expect(read(kept, 80, 20)).toEqual(RED);
  });

  it("turns colours but not greys, and turns all the way round to where it began", () => {
    const image = blank(3, 1);
    dot(image, 0, 0, RED); dot(image, 1, 0, [80, 80, 80, 255]); dot(image, 2, 0, [30, 120, 200, 128]);
    expect(read(recolour(image, 120), 0, 0)).toEqual([40, 200, 40, 255]);
    expect(read(recolour(image, 120), 1, 0)).toEqual([80, 80, 80, 255]);
    expect(recolour(image, 360).data).toEqual(image.data);
    expect(read(mirror(image), 2, 0)).toEqual(RED);
  });

  it("positions sprites as Essentials does, from the lowest pixel", () => {
    const image = blank(192, 192);
    dot(image, 50, 151, RED);
    expect(battlePositions(image, null)).toEqual({ front: 24, back: 0 });
  });
});

const base = {
  id: "EEVEE", name: "Eevee", type1: "NORMAL", evolutions: [{ species: "VAPOREON", method: "Item", parameter: "WATERSTONE" }], forms: [{ formNumber: 1 }],
  flags: ["InheritFormFromMother", "Cute"], moves: [{ level: 1, move: "TACKLE" }], generation: 1, sourceFile: "pokemon_PACK.txt", wildItems: { rare: "X" },
} as unknown as PokemonEntry;
const glideon: NewPokemon = {
  id: "GLIDEON", name: " Glideon ", type1: "FLYING", type2: "FLYING", category: "", pokedex: "Glides.", base: "EEVEE",
  from: { species: "EEVEE", method: "Item", level: 16, item: "MOONSTONE" }, dexes: [0],
};

describe("a new Pokémon", () => {
  it("starts from another without what belongs to that one alone", () => {
    const [eevee, added] = withNewPokemon([base], glideon);
    expect(added).toMatchObject({ id: "GLIDEON", name: "Glideon", type1: "FLYING", type2: undefined, moves: base.moves, evolutions: [], forms: [], flags: ["Cute"], sourceFile: undefined, wildItems: undefined });
    expect(eevee.evolutions).toEqual([...base.evolutions, { species: "GLIDEON", method: "Item", parameter: "MOONSTONE" }]);
    expect(() => withNewPokemon([base], { ...glideon, id: "EEVEE" })).toThrow("already");
    expect(() => withNewPokemon([base], { ...glideon, from: { ...glideon.from!, species: "GONE" } })).toThrow("no longer");
  });

  it("makes IDs as Essentials writes them, and says what is missing", () => {
    expect(["Mr. Glide-On", "Flabébé", "3D Cat", "Nidoran♀"].map(idFrom)).toEqual(["MRGLIDEON", "FLABEBE", "DCAT", "NIDORANFE"]);
    expect(whatIsWrong(glideon, ["EEVEE"])).toBeNull();
    expect(whatIsWrong(glideon, ["Glideon"])).toContain("already");
    expect(whatIsWrong({ ...glideon, id: "ポケ" }, [])).toContain("ID");
    expect(whatIsWrong({ ...glideon, from: { ...glideon.from!, item: "" } }, [])).toContain("item");
  });

  it("joins Pokédexes beside its earlier stage, or last, and changes nothing else", () => {
    const text = "\ufeff# Dexes\r\n#---\r\n[0]\r\nBULBASAUR,IVYSAUR\r\nEEVEE, VAPOREON # family\r\n#---\r\n[1]\r\nMEW\r\n";
    const next = addToDexes(text, "GLIDEON", "EEVEE", [0, 1]);
    expect(next).toBe("\ufeff# Dexes\r\n#---\r\n[0]\r\nBULBASAUR,IVYSAUR\r\nEEVEE,GLIDEON, VAPOREON # family\r\n#---\r\n[1]\r\nMEW\r\nGLIDEON\r\n");
    expect(addToDexes(next, "GLIDEON", null, [0, 1])).toBe(next);
    expect(readDexes(next).map(({ species }) => species.length)).toEqual([5, 2]);
    expect(addToDexes("[0]\nA", "B", null, [0])).toBe("[0]\nA\nB");
  });
});

describe("art and sound", () => {
  it("offers the usual folders first, then whatever else there is", () => {
    const folders = assetFolders([{ path: "Audio/BGM/a.ogg", size: 1 }, { path: "Graphics/UI/Bag/bg.png", size: 1 }, { path: "Audio/BGM/b.ogg", size: 1 }]);
    expect(folders[0]).toMatchObject({ path: "Audio/BGM", name: "Music", count: 2 });
    expect(folders.at(-1)).toMatchObject({ path: "Graphics/UI/Bag", name: "UI, Bag", count: 1 });
  });
  it("cleans names from a phone's downloads", () => {
    expect(cleanName(" ../Battle: final?.ogg ")).toBe("Battle final.ogg");
  });
});

describe("a pack's Pokémon", () => {
  it("keeps its positions in the pack's own positions file", async () => {
    const { serializePokemon } = await import("../src/services/pbsDistributor");
    const { readPokemon } = await import("../src/services/pbsUnified");
    const [entry] = readPokemon([{ header: "PACKMON", fields: [], source: "pokemon_Pack.txt" }], [],
      [{ header: "PACKMON", fields: [{ key: "FrontSprite", value: "1,2" }], source: "pokemon_metrics_Pack.txt" }]);
    expect(serializePokemon([entry]).pokemon_metrics[0].source).toBe("pokemon_metrics_Pack.txt");
  });
});
