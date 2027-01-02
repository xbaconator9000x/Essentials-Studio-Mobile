/**
 * Makes a new character out of two: the head from one walking sprite and the body from another.
 * Both are four steps in each of four directions. It works on the drawn size, before the game doubles it.
 */
import { blank, type Pixels } from "../pokemonArt";
import { coloursIn, fromHsv, light, toHsv } from "./colours";
import { colourAt, put } from "./pixels";

const DOWN = 4, ACROSS = 4, CLEAR = -1;

/** One walking sprite, with where its parts are worked out. */
export interface Person {
  image: Pixels;
  width: number;
  height: number;
  /** The last row of the head in the first step. */
  neck: number;
  /** How far the head has moved down in each step. */
  bob: number[];
  /** The middle of the body in each step. */
  middle: number[];
  hair: ReadonlySet<number>;
  /** The darkest colour. */
  outline: number;
}
export interface Fit { across: number; down: number; /** Rows more or fewer taken with the head. */ head: number; body: number }
export const NO_FIT: Fit = { across: 0, down: 0, head: 0, body: 0 };

const at = ({ image, width, height }: Pick<Person, "image" | "width" | "height">, step: number, x: number, y: number) =>
  x < 0 || y < 0 || x >= width || y >= height ? CLEAR : colourAt(image, (step % ACROSS) * width + x, Math.floor(step / ACROSS) * height + y) ?? CLEAR;
const span = (size: { image: Pixels; width: number; height: number }, step: number, y: number): [number, number] | null => {
  let first = -1, last = -1;
  for (let x = 0; x < size.width; x++) if (at(size, step, x, y) !== CLEAR) { if (first < 0) first = x; last = x; }
  return first < 0 ? null : [first, last];
};

/** Null when it isn't someone who can be taken apart. */
export function readPerson(image: Pixels): Person | null {
  const width = image.width / ACROSS, height = image.height / DOWN;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 8 || height < 12 || width > 64 || height > 64) return null;
  const size = { image, width, height };
  const tops: number[] = [], feet: number[] = [];
  for (let step = 0; step < 16; step++) {
    const rows = Array.from({ length: height }, (_, y) => y).filter((y) => span(size, step, y));
    if (rows.length < 8) return null;
    tops.push(rows[0]);
    feet.push(rows[rows.length - 1]);
  }
  // The neck is the narrowest part, a little above the middle of the body.
  const tall = feet[0] - tops[0] + 1;
  let neck = feet[0] - Math.round(tall * 0.42), least = Infinity;
  for (let y = feet[0] - Math.round(tall * 0.5); y <= feet[0] - Math.round(tall * 0.32); y++) {
    const [first, last] = span(size, 0, y) ?? [0, width];
    if (last - first < least || (last - first === least && y <= feet[0] - Math.round(tall * 0.4))) { least = last - first; neck = y; }
  }
  const bob = tops.map((top, step) => Math.max(-2, Math.min(2, top - tops[Math.floor(step / 4) * 4])));
  const middle = tops.map((_, step) => {
    const sides = [1, 2, 3, 4].map((down) => span(size, step, neck + bob[step] + down)).filter((one) => one !== null);
    return sides.length ? sides.reduce((sum, [first, last]) => sum + (first + last) / 2, 0) / sides.length : (width - 1) / 2;
  });
  // Seen from behind, the top of the head is all hair or hat.
  const hair = new Map<number, number>();
  for (let y = tops[12] + 1; y < tops[12] + 7; y++) for (let x = 0; x < width; x++) {
    const colour = at(size, 12, x, y);
    if (colour !== CLEAR && light(colour) > 24) hair.set(colour, (hair.get(colour) ?? 0) + 1);
  }
  const colours = coloursIn(image), crown = [...hair].filter(([, count]) => count > 3).map(([colour]) => colour);
  // The shade under hair is not on the crown. A cap the same colour as the shirt isn't hair.
  const shade = colours.map(({ colour }) => colour).filter((colour) => light(colour) > 24 && light(colour) < 90
    && crown.some((other) => Math.abs(toHsv(other)[0] - toHsv(colour)[0]) < 16 && Math.abs(toHsv(other)[1] - toHsv(colour)[1]) < 45));
  const chest = new Set<number>();
  for (let y = neck + 2; y <= neck + 4; y++) for (let x = Math.round(middle[0]) - 1; x <= Math.round(middle[0]) + 1; x++) chest.add(at(size, 0, x, y));
  return { image, width, height, neck, bob, middle, outline: colours[0].colour, hair: new Set([...crown, ...shade].filter((colour) => !chest.has(colour))) };
}

/** Hair that hangs below the neck, joined to what is above it. */
function hanging(person: Person, step: number, neck: number): Set<number> {
  const found = new Set<number>(), todo: [number, number][] = [];
  const look = (x: number, y: number) => {
    const key = y * person.width + x;
    if (y <= neck || y > neck + 6 || found.has(key) || !person.hair.has(at(person, step, x, y))) return;
    found.add(key);
    todo.push([x, y]);
  };
  for (let x = 0; x < person.width; x++) if (person.hair.has(at(person, step, x, neck))) look(x, neck + 1);
  while (todo.length) {
    const [x, y] = todo.pop()!;
    look(x - 1, y); look(x + 1, y); look(x, y + 1);
  }
  return found;
}

/** The rows of a body that its own long hair hung over, with the hair gone and what it covered made up. */
function withoutHair(body: Person, step: number, neck: number): Map<number, number[]> {
  const loose = hanging(body, step, neck), rows = new Map<number, number[]>();
  const dark = (colour: number) => colour !== CLEAR && light(colour) < 50;
  for (let y = Math.min(body.height - 1, neck + 6); y > neck; y--) {
    const row = Array.from({ length: body.width }, (_, x) => at(body, step, x, y));
    const hair = row.map((_, x) => loose.has(y * body.width + x));
    if (!hair.includes(true)) continue;
    const left = row.map((colour, x) => !hair[x] && colour !== CLEAR && !dark(colour));
    const first = left.indexOf(true), last = left.lastIndexOf(true);
    if (last - first < 3) {
      if (step < 12) continue;
      // Nothing but hair, as from behind. The clothes below carry on up.
      const below = rows.get(y + 1) ?? Array.from({ length: body.width }, (_, x) => at(body, step, x, y + 1));
      rows.set(y, [...below]);
      continue;
    }
    const line = row.find(dark) ?? body.outline;
    for (let x = 0; x < row.length; x++) {
      if (x < first || x > last) { if (hair.slice(...(x < first ? [0, first] : [last + 1])).includes(true)) row[x] = x === first - 1 || x === last + 1 ? line : CLEAR; }
      else if (hair[x]) {
        const near = left.map((kept, other) => kept ? Math.abs(other - x) : Infinity);
        row[x] = row[near.indexOf(Math.min(...near))];
      }
    }
    rows.set(y, row);
  }
  return rows;
}

export interface Mixed { image: Pixels; /** How much there is of each colour, by who it came from. */ head: Map<number, number>; body: Map<number, number> }

export function mix(head: Person, body: Person, fit: Fit = NO_FIT, dyes: Partial<Record<"head" | "body", ReadonlyMap<number, number>>> = {}): Mixed {
  const width = Math.max(head.width, body.width), height = Math.max(head.height, body.height);
  const image = blank(width * ACROSS, height * DOWN);
  const colours = { head: new Map<number, number>(), body: new Map<number, number>() };
  // Everyone stands on the bottom of their step, in the middle.
  const headX = (width - head.width) >> 1, headY = height - head.height, bodyX = (width - body.width) >> 1, bodyY = height - body.height;
  for (let step = 0; step < 16; step++) {
    const set = (x: number, y: number, colour: number, from: "head" | "body") => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      put(image, (step % ACROSS) * width + x, Math.floor(step / ACROSS) * height + y, dyes[from]?.get(colour) ?? colour);
      colours[from].set(colour, (colours[from].get(colour) ?? 0) + 1);
    };
    const headNeck = head.neck + head.bob[step] + fit.head, bodyNeck = body.neck + body.bob[step] + fit.body;
    const bare = head === body ? null : withoutHair(body, step, bodyNeck);
    for (let y = bodyNeck + 1; y < body.height; y++) for (let x = 0; x < body.width; x++) {
      const colour = bare?.get(y)?.[x] ?? at(body, step, x, y);
      if (colour !== CLEAR) set(x + bodyX, y + bodyY, colour, "body");
    }
    const dx = Math.max(-3, Math.min(3, Math.round(body.middle[step] + bodyX - head.middle[step] - headX))) + headX + fit.across;
    const dy = bodyNeck + bodyY - headNeck - headY + headY + fit.down;
    const long = hanging(head, step, headNeck);
    for (let y = 0; y < head.height; y++) for (let x = 0; x < head.width; x++) {
      const colour = at(head, step, x, y);
      if (colour !== CLEAR && (y <= headNeck || long.has(y * head.width + x))) set(x + dx, y + dy, colour, "head");
    }
  }
  return { image, head: colours.head, body: colours.body };
}

/** Shades of the same thing: a shirt, the hair, the skin. Lightest last. */
export interface Shades { part: "head" | "body"; colours: number[]; count: number }

/** Sorts what is in a picture into things that can be given another colour. Outlines stay out. */
export function shadesOf({ head, body }: Pick<Mixed, "head" | "body">): Shades[] {
  const groups: (Shades & { hue: number; sort: "grey" | "skin" | "plain" })[] = [];
  for (const [part, counts] of [["head", head], ["body", body]] as const) for (const [colour, count] of [...counts].sort((a, b) => b[1] - a[1])) {
    if (light(colour) < 40) continue;
    const [hue, saturation, value] = toHsv(colour);
    // Skin is kept apart from orange hair, which is the same hue but stronger.
    const sort = saturation < 14 ? "grey" : hue >= 8 && hue <= 38 && saturation < 56 && value > 74 ? "skin" : "plain";
    const near = groups.find((one) => one.part === part && one.sort === sort && (sort !== "plain" || Math.min(Math.abs(one.hue - hue), 360 - Math.abs(one.hue - hue)) < 22));
    if (near) { near.colours.push(colour); near.count += count; }
    else groups.push({ part, colours: [colour], count, hue, sort });
  }
  return groups.filter(({ count }) => count > 40)
    .map(({ part, colours, count }) => ({ part, count, colours: colours.sort((a, b) => light(a) - light(b)) }));
}

/** Gives some shades another colour and keeps how light each is beside the others. */
export function dye(shades: readonly number[], colour: number): Map<number, number> {
  const [hue, saturation, value] = toHsv(colour);
  const middle = [...shades].sort((a, b) => toHsv(a)[2] - toHsv(b)[2])[Math.floor(shades.length / 2)];
  const was = toHsv(middle)[2] || 1;
  return new Map(shades.map((one) => {
    const bright = toHsv(one)[2];
    return [one, fromHsv(hue, bright > was ? saturation * 0.85 : saturation, Math.max(8, Math.min(100, value * bright / was)))];
  }));
}
