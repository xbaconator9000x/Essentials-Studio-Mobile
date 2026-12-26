import { describe, expect, it } from "vitest";
import { blank, type Pixels } from "../src/services/pokemonArt";
import { adjust, coloursIn, consoleColour, fitLimit, fromHsv, learnSwaps, LIMITS, shaded, strays, swapColours, toHsv } from "../src/services/workshop/colours";
import { mark } from "../src/services/workshop/drafts";
import { frameArea, frameName, framesOf, kindOf, KINDS, shinyPath } from "../src/services/workshop/kinds";
import { activeLayer, addLayer, flat, fromFile, mergeDown, moveLayer, newPicture, removeLayer, Steps, toFile, withEvery, withLayer } from "../src/services/workshop/picture";
import { areaBetween, box, brushed, clear, colourAt, cut, fromHex, hex, lay, line, outline, oval, put, resizeCanvas, sameColour, shift, turn, whole } from "../src/services/workshop/pixels";

const RED = 0xc82828, BLUE = 0x2850c8, INK = 0x101018;
/** "rb." is red, blue, see-through. */
const draw = (...rows: string[]): Pixels => {
  const image = blank(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((letter, x) => { if (letter !== ".") put(image, x, y, { r: RED, b: BLUE, k: INK }[letter]!); }));
  return image;
};
const show = (image: Pixels) => Array.from({ length: image.height }, (_, y) => Array.from({ length: image.width }, (_, x) => {
  const colour = colourAt(image, x, y);
  return colour === null ? "." : colour === RED ? "r" : colour === BLUE ? "b" : colour === INK ? "k" : "?";
}).join(""));
const plot = (points: { x: number; y: number }[], width: number, height: number) => { const image = blank(width, height); for (const { x, y } of points) put(image, x, y, RED); return show(image); };

describe("drawing", () => {
  it("draws lines, boxes and ovals", () => {
    expect(plot(line({ x: 0, y: 0 }, { x: 3, y: 1 }), 4, 2)).toEqual(["rr..", "..rr"]);
    expect(plot(box({ x: 3, y: 2 }, { x: 0, y: 0 }, false), 4, 3)).toEqual(["rrrr", "r..r", "rrrr"]);
    expect(plot(oval({ x: 0, y: 0 }, { x: 5, y: 5 }, false), 6, 6)).toEqual([".rrrr.", "r....r", "r....r", "r....r", "r....r", ".rrrr."]);
    expect(plot(oval({ x: 0, y: 0 }, { x: 0, y: 0 }, true), 1, 1)).toEqual(["r"]);
    expect(areaBetween({ x: 4, y: 5 }, { x: 2, y: 5 })).toEqual({ x: 2, y: 5, width: 3, height: 1 });
  });

  it("mirrors within one frame and never leaves it", () => {
    const frame = { x: 4, y: 0, width: 4, height: 2 };
    expect(plot(brushed([{ x: 4, y: 0 }], 1, frame, { across: true, down: false }), 8, 2)).toEqual(["....r..r", "........"]);
    expect(plot(brushed([{ x: 4, y: 0 }], 3, frame, { across: false, down: false }), 8, 2)).toEqual(["....rr..", "....rr.."]);
  });

  it("fills what is joined, or every pixel of the colour", () => {
    const image = draw("rrb", "bbb", "b.r");
    expect(sameColour(image, { x: 0, y: 0 }, whole(image), true)).toHaveLength(2);
    expect(sameColour(image, { x: 0, y: 0 }, whole(image), false)).toHaveLength(3);
    expect(sameColour(image, { x: 9, y: 0 }, whole(image), true)).toEqual([]);
  });

  it("cuts, turns, lays, shifts and outlines", () => {
    const image = draw("rb.", "...", "...");
    const piece = cut(image, { x: 0, y: 0, width: 2, height: 1 });
    expect(show(turn(piece, "across"))).toEqual(["br"]);
    expect(show(turn(piece, "right"))).toEqual(["r", "b"]);
    expect(show(turn(piece, "left"))).toEqual(["b", "r"]);
    expect(show(turn(turn(piece, "right"), "left"))).toEqual(show(piece));
    clear(image, { x: 0, y: 0, width: 1, height: 1 });
    lay(piece, image, 2, 1);
    expect(show(image)).toEqual([".b.", "..r", "..."]);
    expect(show(shift(image, whole(image), 1, -1))).toEqual(["r..", "...", "..b"]);
    expect(show(outline(draw("...", ".r.", "..."), { x: 0, y: 0, width: 3, height: 3 }, INK))).toEqual([".k.", "krk", ".k."]);
    expect(show(resizeCanvas(draw("rb", "br"), 4, 3))).toEqual(["....", ".rb.", ".br."]);
  });
});

describe("colours", () => {
  it("goes between hue and hex without losing colours", () => {
    for (const colour of [RED, BLUE, 0, 0xffffff, 0x808080]) expect(Math.abs(toHsv(fromHsv(...toHsv(colour)))[2] - toHsv(colour)[2])).toBeLessThanOrEqual(1);
    expect(fromHsv(0, 100, 100)).toBe(0xff0000);
    expect([hex(0xff), fromHex("#0000FF"), fromHex("12")]).toEqual(["#0000ff", 255, null]);
  });

  it("brings a drawing within fifteen console colours, and leaves a fitting one alone", () => {
    const image = blank(40, 1);
    for (let x = 0; x < 40; x++) put(image, x, 0, x * 6 << 16 | 40 << 8 | 90);
    const gba = LIMITS[0];
    const fitted = swapColours(image, fitLimit(coloursIn(image), gba));
    const used = coloursIn(fitted);
    expect(used).toHaveLength(15);
    expect(used.every(({ colour }) => consoleColour(colour) === colour)).toBe(true);
    expect(fitLimit(used, gba).size).toBe(0);
  });

  it("copes with a photo's thousands of colours", () => {
    const image = blank(100, 100);
    for (let i = 0; i < 10000; i++) put(image, i % 100, Math.floor(i / 100), (i * 2654435761 >>> 8) & 0xffffff);
    expect(coloursIn(swapColours(image, fitLimit(coloursIn(image), LIMITS[1]))).length).toBeLessThanOrEqual(15);
  });

  it("points out a slip and what it was meant to be", () => {
    const image = draw("rrrr", "rbbb", "b...");
    put(image, 3, 2, RED + 1);
    expect([...strays(coloursIn(image))]).toEqual([[RED + 1, RED]]);
  });

  it("shades along the drawing's own colours", () => {
    const palette = [INK, 0x801818, RED, 0xf08080, BLUE, 0x80a0f0];
    expect(shaded(RED, palette, true)).toBe(0x801818);
    expect(shaded(RED, palette, false)).toBe(0xf08080);
    expect(shaded(0x801818, palette, true)).toBe(INK);
    expect(shaded(INK, palette, true)).toBe(INK);
    expect(shaded(BLUE, palette, false)).toBe(0x80a0f0);
  });

  it("learns a shiny as a change of colours, and counts what does not follow", () => {
    const normal = draw("rrb", "rbk"), shiny = swapColours(normal, new Map([[RED, 0x30c030]]));
    expect(learnSwaps(normal, shiny)).toEqual({ swaps: new Map([[RED, 0x30c030]]), odd: 0 });
    put(shiny, 0, 0, BLUE);
    expect(learnSwaps(normal, shiny).odd).toBe(1);
    expect(learnSwaps(normal, blank(1, 1)).odd).toBe(6);
  });

  it("adjusts only the part asked for, and does nothing for nothing", () => {
    const image = draw("rr");
    expect(adjust(image, whole(image), { hue: 0, saturation: 0, value: 0 })).toBe(image);
    expect(show(adjust(image, { x: 1, y: 0, width: 1, height: 1 }, { hue: 120, saturation: 0, value: 0 }))).toEqual(["r?"]);
  });
});

describe("layers and steps", () => {
  it("puts layers together, and takes them apart again", () => {
    const start = newPicture(draw("rr"));
    const two = addLayer(start, draw(".b"));
    expect(two.layers.map(({ name }) => name)).toEqual(["Layer 1", "Layer 2"]);
    expect(show(flat(two))).toEqual(["rb"]);
    expect(show(flat(two, draw("b.")))).toEqual(["br"]);
    expect(show(flat(moveLayer(two, two.active, -1)))).toEqual(["rr"]);
    expect(moveLayer(two, two.active, 1)).toBe(two);
    const merged = mergeDown(two, two.active);
    expect(merged.layers).toHaveLength(1);
    expect(show(activeLayer(merged).image)).toEqual(["rb"]);
    expect(removeLayer(start, start.active)).toBe(start);
    expect(removeLayer(two, two.active).active).toBe(start.active);
    expect(show(flat(start))).toEqual(["rr"]);
  });

  it("goes back and forward, and forgets the oldest", () => {
    const steps = new Steps(5 * 8);
    let now = newPicture(blank(2, 1));
    for (let i = 0; i < 9; i++) { steps.keep(now); now = withLayer(now, draw(i % 2 ? "r." : "b.")); }
    const last = now;
    let count = 0;
    while (steps.canGoBack) { now = steps.back(now)!; count++; }
    expect(count).toBe(5);
    while (steps.canGoForward) now = steps.forward(now)!;
    expect(now).toBe(last);
  });

  it("works at the drawing's real size and doubles it again exactly", () => {
    const file = toFile(draw("rb", ".r"), 2);
    expect([file.width, file.height]).toEqual([4, 4]);
    const { image, scale } = fromFile(file);
    expect([scale, show(image)]).toEqual([2, ["rb", ".r"]]);
    expect(toFile(image, scale)).toEqual(file);
    expect(fromFile(draw("rb", ".r")).scale).toBe(1);
    expect(withEvery(newPicture(image), (one) => resizeCanvas(one, 6, 6)).width).toBe(6);
    expect(mark(file)).toBe(mark(toFile(image, 2)));
    expect(mark(file)).not.toBe(mark(image));
  });
});

describe("kinds of picture", () => {
  it("knows frames, shinies and names", () => {
    expect(framesOf("Characters/boy.png", 64, 96)).toEqual({ across: 4, down: 4 });
    expect(framesOf("Characters/odd.png", 63, 96)).toEqual({ across: 1, down: 1 });
    expect(framesOf("Autotiles/Sea.png", 192, 64)).toEqual({ across: 4, down: 1 });
    expect(frameArea(6, { across: 4, down: 4 }, 64, 96)).toEqual({ x: 32, y: 24, width: 16, height: 24 });
    expect(frameName(6, { across: 4, down: 4 })).toBe("Left 3");
    expect(shinyPath("Pokemon/Back/EEVEE.png")).toBe("Pokemon/Back shiny/EEVEE.png");
    expect(shinyPath("Pokemon/Front shiny/EEVEE.png")).toBeNull();
    expect(kindOf("Pokemon/Front shiny/EEVEE.png").id).toBe("front");
    for (const { sizes, frames } of KINDS) for (const [width, height] of sizes) expect([width % frames.across, height % frames.down]).toEqual([0, 0]);
  });
});
