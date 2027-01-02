import { describe, expect, it } from "vitest";
import { blank, type Pixels } from "../src/services/pokemonArt";
import { dye, mix, NO_FIT, readPerson, shadesOf } from "../src/services/workshop/mix";
import { colourAt, put } from "../src/services/workshop/pixels";

const LINE = 0x101010, SKIN = 0xf0c0a0;
/** A round head on a narrow neck and a wider body, 16 by 24, in every step. Every second step is one row lower. */
function person(hair: number, shirt: number, long = false): Pixels {
  const image = blank(64, 96);
  for (let step = 0; step < 16; step++) {
    const left = (step % 4) * 16, top = Math.floor(step / 4) * 24, low = step % 2;
    const row = (y: number, from: number, to: number, colour: number) => {
      for (let x = from; x <= to; x++) put(image, left + x, top + y + (y < 20 ? low : 0), x === from || x === to ? LINE : colour);
    };
    row(3, 4, 11, LINE);
    for (let y = 4; y < 10; y++) row(y, 2, 13, hair);
    for (let y = 10; y < 13; y++) row(y, 3, 12, step >= 12 ? hair : SKIN);
    row(13, 4, 11, step >= 12 ? hair : SKIN);
    for (let y = 14; y < 19; y++) row(y, 2, 13, shirt);
    if (long) for (let y = 11; y < 17; y++) for (const x of [3, 12]) put(image, left + x, top + y + low, hair);
    row(20, 4, 11, 0x303060); row(21, 4, 11, 0x303060); row(22, 4, 11, LINE);
  }
  return image;
}
const RED = 0xd03030, BLUE = 0x3050d0, GREEN = 0x30a040, GOLD = 0xe0c040;

describe("making a character from two others", () => {
  it("finds the neck, and turns away what is not a person", () => {
    expect(readPerson(person(RED, BLUE))!.neck).toBe(13);
    expect(readPerson(blank(64, 96))).toBeNull();
    expect(readPerson(blank(62, 96))).toBeNull();
  });

  it("takes the head from one and the clothes from the other, in every step", () => {
    const { image } = mix(readPerson(person(RED, BLUE))!, readPerson(person(GOLD, GREEN))!);
    for (let step = 0; step < 16; step++) {
      const x = (step % 4) * 16 + 7, y = Math.floor(step / 4) * 24 + step % 2;
      expect(colourAt(image, x, y + 6)).toBe(RED);
      expect(colourAt(image, x, y + 16)).toBe(GREEN);
    }
  });

  it("is the same person again when both are one", () => {
    const one = readPerson(person(RED, BLUE, true))!;
    expect(mix(one, one).image.data).toEqual(one.image.data);
  });

  it("brings long hair along, and leaves the other person's behind", () => {
    const long = readPerson(person(RED, BLUE, true))!, short = readPerson(person(GOLD, GREEN))!;
    expect(colourAt(mix(long, short).image, 3, 15)).toBe(RED);
    const { image } = mix(short, long);
    expect([...Array(16).keys()].some((x) => colourAt(image, x, 15) === RED)).toBe(false);
  });

  it("colours the head apart from the body, even where they share a colour", () => {
    const same = readPerson(person(RED, RED))!, other = readPerson(person(GOLD, RED))!;
    const first = mix(same, other), shades = shadesOf(first).find((one) => one.part === "head" && one.colours.includes(RED))!;
    const { image } = mix(same, other, NO_FIT, { head: dye(shades.colours, BLUE) });
    expect(colourAt(image, 7, 6)).not.toBe(RED);
    expect(colourAt(image, 7, 16)).toBe(RED);
  });

  it("keeps lighter shades lighter", () => {
    const made = dye([0x802020, 0xd03030, 0xff8080], BLUE);
    const bright = [...made.values()].map((colour) => colour & 255);
    expect(bright).toEqual([...bright].sort((a, b) => a - b));
  });
});
