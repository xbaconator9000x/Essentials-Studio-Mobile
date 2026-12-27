/** Palettes: what a drawing uses, keeping to a console's limits, shading, and shinies. */
import type { Pixels } from "../pokemonArt";
import { colourAt, copyOf, put, whole, type Area } from "./pixels";

const parts = (colour: number) => [colour >> 16, colour >> 8 & 255, colour & 255] as const;
export const light = (colour: number) => { const [r, g, b] = parts(colour); return r * 0.3 + g * 0.59 + b * 0.11; };

/** Hue in degrees, the others from 0 to 100. */
export function toHsv(colour: number): [hue: number, saturation: number, value: number] {
  const [r, g, b] = parts(colour), most = Math.max(r, g, b), range = most - Math.min(r, g, b);
  const hue = !range ? 0 : most === r ? ((g - b) / range + 6) % 6 : most === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [Math.round(hue * 60) % 360, most ? Math.round(range / most * 100) : 0, Math.round(most / 2.55)];
}
export function fromHsv(hue: number, saturation: number, value: number): number {
  const of = (n: number) => { const k = (n + hue / 60) % 6; return Math.round(value * 2.55 * (1 - saturation / 100 * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return of(5) << 16 | of(3) << 8 | of(1);
}

/** How different two colours look. The eye minds green most. */
export function apart(a: number, b: number): number {
  const [r1, g1, b1] = parts(a), [r2, g2, b2] = parts(b);
  return 3 * (r1 - r2) ** 2 + 5.9 * (g1 - g2) ** 2 + 1.6 * (b1 - b2) ** 2;
}

/** Every colour used and how many pixels of it, darkest first. */
export function coloursIn(image: Pixels, area: Area = whole(image)): { colour: number; count: number }[] {
  const counts = new Map<number, number>();
  for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
    const colour = colourAt(image, x, y);
    if (colour !== null) counts.set(colour, (counts.get(colour) ?? 0) + 1);
  }
  return [...counts].map(([colour, count]) => ({ colour, count })).sort((a, b) => light(a.colour) - light(b.colour) || a.colour - b.colour);
}

/** Change colours through a table. Anything not in it stays. */
export function swapColours(image: Pixels, swaps: ReadonlyMap<number, number>, area: Area = whole(image)): Pixels {
  const next = copyOf(image);
  if (swaps.size) for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
    const colour = colourAt(image, x, y);
    const to = colour === null ? undefined : swaps.get(colour);
    if (to === undefined) continue;
    const alpha = image.data[(y * image.width + x) * 4 + 3];
    put(next, x, y, to);
    next.data[(y * image.width + x) * 4 + 3] = alpha;
  }
  return next;
}

/** The nearest colour a Game Boy Advance or DS can show: 32 steps each of red, green and blue. */
export const consoleColour = (colour: number) => {
  const step = (value: number) => { const five = Math.round(value * 31 / 255); return five << 3 | five >> 2; };
  const [r, g, b] = parts(colour);
  return step(r) << 16 | step(g) << 8 | step(b);
};

export interface Limit { id: string; name: string; colours: number; console: boolean }
export const LIMITS: readonly Limit[] = [
  { id: "gba", name: "Heart & Soul (GBA)", colours: 15, console: true },
  { id: "ds", name: "HeartGold (DS)", colours: 15, console: true },
  { id: "none", name: "No limit", colours: Infinity, console: false },
];

/** A table that brings a drawing within a limit, by merging the pair that shows least until it fits. */
export function fitLimit(used: readonly { colour: number; count: number }[], limit: Limit): Map<number, number> {
  const groups = new Map<number, { count: number; from: number[] }>();
  for (const { colour, count } of used) {
    const to = limit.console ? consoleColour(colour) : colour;
    const group = groups.get(to) ?? { count: 0, from: [] };
    groups.set(to, { count: group.count + count, from: [...group.from, colour] });
  }
  // Photos have thousands of colours. Join the rarest into their neighbours before comparing every pair.
  const nearest = (colour: number) => { let best = -1, least = Infinity; for (const other of groups.keys()) if (other !== colour && apart(colour, other) < least) { least = apart(colour, other); best = other; } return best; };
  const join = (from: number, to: number) => {
    const a = groups.get(from)!, b = groups.get(to)!;
    groups.set(to, { count: a.count + b.count, from: [...b.from, ...a.from] });
    groups.delete(from);
  };
  if (groups.size > 256 && limit.colours < 256) for (const [colour] of [...groups].sort((a, b) => a[1].count - b[1].count).slice(0, groups.size - 256)) join(colour, nearest(colour));
  while (groups.size > limit.colours) {
    let pair: [number, number] = [0, 0], least = Infinity;
    const all = [...groups];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const cost = apart(all[i][0], all[j][0]) * Math.min(all[i][1].count, all[j][1].count);
      if (cost < least) { least = cost; pair = all[i][1].count < all[j][1].count ? [all[i][0], all[j][0]] : [all[j][0], all[i][0]]; }
    }
    join(...pair);
  }
  const table = new Map<number, number>();
  groups.forEach(({ from }, to) => { for (const colour of from) if (colour !== to) table.set(colour, to); });
  return table;
}

/** Colours on so few pixels that they are likely slips, each with the nearest one it might have been. */
export function strays(used: readonly { colour: number; count: number }[]): Map<number, number> {
  const table = new Map<number, number>();
  const sure = used.filter(({ count }) => count > 2);
  for (const { colour, count } of used) {
    if (count > 2 || !sure.length) continue;
    table.set(colour, sure.reduce((best, one) => apart(colour, one.colour) < apart(colour, best.colour) ? one : best).colour);
  }
  return table;
}

/** The next colour darker or lighter in the drawing's own palette, keeping to the same family of hue. */
export function shaded(colour: number, palette: readonly number[], darker: boolean): number {
  const [hue, saturation] = toHsv(colour), from = light(colour);
  let best = colour, least = Infinity;
  for (const other of palette) {
    const step = darker ? from - light(other) : light(other) - from;
    if (step <= 1) continue;
    const [otherHue, otherSaturation] = toHsv(other);
    const round = Math.min(Math.abs(hue - otherHue), 360 - Math.abs(hue - otherHue));
    const cost = step + (saturation > 12 && otherSaturation > 12 ? round * 2 : Math.abs(saturation - otherSaturation));
    // An outline is dark enough to belong to any family, but another family's colour is not a shade of this one.
    if (saturation > 12 && otherSaturation > 12 && round > 50 && light(other) > 45) continue;
    if (cost < least) { least = cost; best = other; }
  }
  return best;
}

/** What each colour becomes in the shiny, and how many pixels do not follow that. */
export function learnSwaps(normal: Pixels, shiny: Pixels): { swaps: Map<number, number>; odd: number } {
  const swaps = new Map<number, number>();
  if (normal.width !== shiny.width || normal.height !== shiny.height) return { swaps, odd: normal.width * normal.height };
  const votes = new Map<number, Map<number, number>>();
  let odd = 0, solid = 0;
  for (let y = 0; y < normal.height; y++) for (let x = 0; x < normal.width; x++) {
    const from = colourAt(normal, x, y), to = colourAt(shiny, x, y);
    if ((from === null) !== (to === null)) odd++;
    if (from === null || to === null) continue;
    solid++;
    const mine = votes.get(from) ?? new Map<number, number>();
    votes.set(from, mine.set(to, (mine.get(to) ?? 0) + 1));
  }
  let agreed = 0;
  votes.forEach((mine, from) => {
    const [to, count] = [...mine].reduce((best, one) => one[1] > best[1] ? one : best);
    agreed += count;
    if (to !== from) swaps.set(from, to);
  });
  return { swaps, odd: odd + solid - agreed };
}

/** Hue, saturation and brightness together. */
export function adjust(image: Pixels, area: Area, { hue, saturation, value }: { hue: number; saturation: number; value: number }): Pixels {
  const table = new Map<number, number>();
  for (const { colour } of coloursIn(image, area)) {
    const [h, s, v] = toHsv(colour);
    const next = fromHsv((h + hue + 360) % 360, Math.max(0, Math.min(100, s ? s + saturation : 0)), Math.max(0, Math.min(100, v + value)));
    if (next !== colour) table.set(colour, next);
  }
  return hue || saturation || value ? swapColours(image, table, area) : image;
}

