/** Drawing on pixels. Colours are 0xRRGGBB numbers; everything drawn is solid. */
import { blank, contents, type Pixels } from "../pokemonArt";

export interface Area { x: number; y: number; width: number; height: number }
export interface Point { x: number; y: number }
export const whole = ({ width, height }: { width: number; height: number }): Area => ({ x: 0, y: 0, width, height });
export const copyOf = ({ width, height, data }: Pixels): Pixels => ({ width, height, data: new Uint8ClampedArray(data) });
export const inside = (area: Area, x: number, y: number) => x >= area.x && y >= area.y && x < area.x + area.width && y < area.y + area.height;

export const hex = (colour: number) => `#${colour.toString(16).padStart(6, "0")}`;
export const fromHex = (text: string): number | null => /^#?[0-9a-f]{6}$/i.test(text.trim()) ? parseInt(text.trim().replace("#", ""), 16) : null;

/** The colour of a pixel, or null where it is see-through. */
export function colourAt({ width, height, data }: Pixels, x: number, y: number): number | null {
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const at = (y * width + x) * 4;
  return data[at + 3] ? data[at] << 16 | data[at + 1] << 8 | data[at + 2] : null;
}
export function put(image: Pixels, x: number, y: number, colour: number | null): void {
  const at = (y * image.width + x) * 4;
  if (colour === null) image.data.fill(0, at, at + 4);
  else { image.data[at] = colour >> 16; image.data[at + 1] = colour >> 8 & 255; image.data[at + 2] = colour & 255; image.data[at + 3] = 255; }
}

/** Every pixel between two points, both included. */
export function line(from: Point, to: Point): Point[] {
  const points: Point[] = [];
  if (![from.x, from.y, to.x, to.y].every(Number.isInteger)) return points;
  let { x, y } = from;
  const dx = Math.abs(to.x - x), dy = -Math.abs(to.y - y), sx = x < to.x ? 1 : -1, sy = y < to.y ? 1 : -1;
  for (let error = dx + dy; ;) {
    points.push({ x, y });
    if (x === to.x && y === to.y) return points;
    const twice = 2 * error;
    if (twice >= dy) { error += dy; x += sx; }
    if (twice <= dx) { error += dx; y += sy; }
  }
}

const corners = (a: Point, b: Point): Area => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 });
export const areaBetween = corners;

export function box(a: Point, b: Point, filled: boolean): Point[] {
  const { x, y, width, height } = corners(a, b);
  const points: Point[] = [];
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    if (filled || !row || !column || row === height - 1 || column === width - 1) points.push({ x: x + column, y: y + row });
  }
  return points;
}

export function oval(a: Point, b: Point, filled: boolean): Point[] {
  const { x, y, width, height } = corners(a, b);
  const within = (column: number, row: number) => column >= 0 && row >= 0 && column < width && row < height
    && ((column + 0.5) / width * 2 - 1) ** 2 + ((row + 0.5) / height * 2 - 1) ** 2 <= 1;
  const points: Point[] = [];
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    if (within(column, row) && (filled || !within(column - 1, row) || !within(column + 1, row) || !within(column, row - 1) || !within(column, row + 1))) points.push({ x: x + column, y: y + row });
  }
  return points;
}

/** The pixels a brush covers at each point, with its mirror images across the area. */
export function brushed(points: readonly Point[], size: number, area: Area, mirror: { across: boolean; down: boolean }): Point[] {
  const seen = new Set<number>();
  const found: Point[] = [];
  const back = Math.floor((size - 1) / 2);
  const add = (x: number, y: number) => {
    if (!inside(area, x, y)) return;
    const key = y * 65536 + x;
    if (!seen.has(key)) { seen.add(key); found.push({ x, y }); }
  };
  const right = area.x * 2 + area.width - 1, bottom = area.y * 2 + area.height - 1;
  for (const point of points) for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const x = point.x - back + column, y = point.y - back + row;
    add(x, y);
    if (mirror.across) add(right - x, y);
    if (mirror.down) add(x, bottom - y);
    if (mirror.across && mirror.down) add(right - x, bottom - y);
  }
  return found;
}

/** Pixels of one colour: those joined to the point, or all of them in the area. */
export function sameColour(image: Pixels, from: Point, area: Area, joined: boolean): Point[] {
  if (!inside(area, from.x, from.y)) return [];
  const wanted = colourAt(image, from.x, from.y);
  const found: Point[] = [];
  if (!joined) {
    for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) if (colourAt(image, x, y) === wanted) found.push({ x, y });
    return found;
  }
  const seen = new Uint8Array(image.width * image.height);
  const queue = [from];
  seen[from.y * image.width + from.x] = 1;
  while (queue.length) {
    const { x, y } = queue.pop()!;
    found.push({ x, y });
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (!inside(area, nx, ny) || seen[ny * image.width + nx] || colourAt(image, nx, ny) !== wanted) continue;
      seen[ny * image.width + nx] = 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return found;
}

export function cut(image: Pixels, area: Area): Pixels {
  const piece = blank(area.width, area.height);
  for (let y = 0; y < area.height; y++) {
    const start = ((area.y + y) * image.width + area.x) * 4;
    piece.data.set(image.data.subarray(start, start + area.width * 4), y * area.width * 4);
  }
  return piece;
}
/** Lay a piece over an image, where the piece has something. Whatever falls outside the area is left off. */
export function lay(piece: Pixels, onto: Pixels, x: number, y: number, area = whole(onto)): void {
  for (let row = 0; row < piece.height; row++) for (let column = 0; column < piece.width; column++) {
    const from = (row * piece.width + column) * 4;
    if (!piece.data[from + 3] || !inside(area, x + column, y + row)) continue;
    onto.data.set(piece.data.subarray(from, from + 4), ((y + row) * onto.width + x + column) * 4);
  }
}
export function clear(image: Pixels, area: Area): void {
  for (let y = area.y; y < area.y + area.height; y++) image.data.fill(0, (y * image.width + area.x) * 4, (y * image.width + area.x + area.width) * 4);
}

export function turn(piece: Pixels, how: "across" | "down" | "right" | "left"): Pixels {
  const sideways = how === "right" || how === "left";
  const next = sideways ? blank(piece.height, piece.width) : blank(piece.width, piece.height);
  for (let y = 0; y < next.height; y++) for (let x = 0; x < next.width; x++) {
    const [fromX, fromY] = how === "across" ? [piece.width - 1 - x, y] : how === "down" ? [x, piece.height - 1 - y]
      : how === "right" ? [y, piece.height - 1 - x] : [piece.width - 1 - y, x];
    const from = (fromY * piece.width + fromX) * 4;
    next.data.set(piece.data.subarray(from, from + 4), (y * next.width + x) * 4);
  }
  return next;
}

/** Move everything in the area along. What leaves one side comes back on the other. */
export function shift(image: Pixels, area: Area, dx: number, dy: number): Pixels {
  const next = copyOf(image);
  for (let y = 0; y < area.height; y++) for (let x = 0; x < area.width; x++) {
    const from = ((area.y + y) * image.width + area.x + x) * 4;
    const toX = (x + dx % area.width + area.width) % area.width, toY = (y + dy % area.height + area.height) % area.height;
    next.data.set(image.data.subarray(from, from + 4), ((area.y + toY) * image.width + area.x + toX) * 4);
  }
  return next;
}

/** A line of one colour round the outside of the drawing. */
export function outline(image: Pixels, area: Area, colour: number): Pixels {
  const next = copyOf(image);
  for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
    if (colourAt(image, x, y) !== null) continue;
    if ([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([nx, ny]) => inside(area, nx, ny) && colourAt(image, nx, ny) !== null)) put(next, x, y, colour);
  }
  return next;
}

/** A new size, keeping the drawing's feet where they were: middle and bottom. */
export function resizeCanvas(image: Pixels, width: number, height: number): Pixels {
  const next = blank(width, height);
  lay(image, next, Math.floor((width - image.width) / 2), height - image.height);
  return next;
}
export const isEmpty = (image: Pixels) => contents(image) === null;
