/**
 * Getting a drawing ready for the game. Essentials shows pixel art at double
 * size, so a sprite drawn at 80 by 80 is a file of 160 by 160.
 */
export interface Pixels { width: number; height: number; data: Uint8ClampedArray }

const at = ({ width }: Pixels, x: number, y: number) => (y * width + x) * 4;
export const blank = (width: number, height: number): Pixels => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

/** How many times over each pixel of the drawing was enlarged: 1 when it was not. */
export function pixelScale(image: Pixels): number {
  const { width, height, data } = image;
  const words = new Uint32Array(data.buffer, data.byteOffset, width * height);
  for (const scale of [16, 12, 10, 8, 6, 5, 4, 3, 2]) {
    if (width % scale || height % scale) continue;
    let same = true;
    for (let y = 0; same && y < height; y++) for (let x = 0; x < width; x++) {
      if (words[y * width + x] !== words[(y - y % scale) * width + x - x % scale]) { same = false; break; }
    }
    if (same) return scale;
  }
  return 1;
}

/** One pixel in every `by`, or the other way round for less than 1. */
export function resize(image: Pixels, width: number, height: number): Pixels {
  const next = blank(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = at(image, Math.min(image.width - 1, Math.floor((x + 0.5) * image.width / width)), Math.min(image.height - 1, Math.floor((y + 0.5) * image.height / height)));
    next.data.set(image.data.subarray(from, from + 4), at(next, x, y));
  }
  return next;
}
const enlarge = (image: Pixels, by: number) => resize(image, Math.round(image.width * by), Math.round(image.height * by));

/** The part with something in it, or null when there is nothing. */
export function contents(image: Pixels): { x: number; y: number; width: number; height: number } | null {
  let left = image.width, top = image.height, right = -1, bottom = -1;
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    if (!image.data[at(image, x, y) + 3]) continue;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = y;
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}

function paste(from: Pixels, area: { x: number; y: number; width: number; height: number }, to: Pixels, x: number, y: number): void {
  for (let row = 0; row < area.height; row++) {
    const start = at(from, area.x, area.y + row);
    to.data.set(from.data.subarray(start, start + area.width * 4), at(to, x, y + row));
  }
}

/**
 * Make a plain background see-through. Only where all four corners agree on
 * the colour, and only what reaches the edge: white eyes stay white.
 */
export function clearBackground(image: Pixels): Pixels {
  const { width, height } = image;
  const corners = [at(image, 0, 0), at(image, width - 1, 0), at(image, 0, height - 1), at(image, width - 1, height - 1)];
  const [red, green, blue, alpha] = image.data.subarray(corners[0], corners[0] + 4);
  const close = (spot: number) => image.data[spot + 3] > 0 && Math.abs(image.data[spot] - red) + Math.abs(image.data[spot + 1] - green) + Math.abs(image.data[spot + 2] - blue) <= 12;
  if (alpha < 255 || !corners.every(close)) return image;
  const next = { width, height, data: new Uint8ClampedArray(image.data) };
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height || seen[y * width + x]) return;
    seen[y * width + x] = 1;
    if (close(at(image, x, y))) queue.push(y * width + x);
  };
  for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height - 1); }
  for (let y = 0; y < height; y++) { visit(0, y); visit(width - 1, y); }
  while (queue.length) {
    const spot = queue.pop()!, x = spot % width, y = Math.floor(spot / width);
    next.data.fill(0, spot * 4, spot * 4 + 4);
    visit(x - 1, y); visit(x + 1, y); visit(x, y - 1); visit(x, y + 1);
  }
  return next;
}

export type Slot = "front" | "back" | "frontShiny" | "backShiny" | "icon";
export const SLOT_PATHS: Record<Slot, string> = {
  front: "Pokemon/Front", back: "Pokemon/Back", frontShiny: "Pokemon/Front shiny", backShiny: "Pokemon/Back shiny", icon: "Pokemon/Icons",
};
/** What most Essentials sprites are: 96 by 96, doubled. */
const BATTLE = 192;

/** Any drawing, as a battle sprite: cut out, doubled, standing in the middle at the bottom of a square. */
export function battleSprite(drawn: Pixels, size = BATTLE): Pixels {
  const clear = clearBackground(drawn);
  // One that is already right is left exactly as it is.
  if (clear === drawn && drawn.width === drawn.height && drawn.width === size) return drawn;
  const scale = pixelScale(clear);
  let small = scale > 1 ? resize(clear, clear.width / scale, clear.height / scale) : clear;
  let area = contents(small);
  if (!area) throw new Error("There is nothing in that picture.");
  // Big smooth drawings are not pixel art, but can still be shrunk to fit.
  const most = Math.max(area.width, area.height) * 2 / size;
  if (most > 1) {
    small = enlarge(small, 1 / most);
    area = contents(small)!;
  }
  const doubled = enlarge(small, 2);
  const real = contents(doubled)!;
  const next = blank(size, size);
  paste(doubled, real, next, Math.max(0, Math.floor((size - real.width) / 4) * 2), Math.max(0, size - real.height));
  return next;
}

/** Two steps side by side, the second a touch higher. A picture that has two already keeps them. */
export function iconSheet(drawn: Pixels, size = 64): Pixels {
  const clear = clearBackground(drawn);
  if (clear.width === clear.height * 2) return clear.height === size ? clear : resize(clear, size * 2, size);
  const scale = pixelScale(clear);
  const small = scale > 1 ? resize(clear, clear.width / scale, clear.height / scale) : clear;
  const area = contents(small);
  if (!area) throw new Error("There is nothing in that picture.");
  const cut = blank(area.width, area.height);
  paste(small, area, cut, 0, 0);
  const room = size / 2 - 4;
  const by = Math.min(1, room / Math.max(cut.width, cut.height));
  const step = enlarge(by < 1 ? resize(cut, Math.max(1, Math.round(cut.width * by)), Math.max(1, Math.round(cut.height * by))) : cut, 2);
  const next = blank(size * 2, size);
  const x = Math.floor((size - step.width) / 4) * 2, y = size - 2 - step.height;
  paste(step, { x: 0, y: 0, width: step.width, height: step.height }, next, x, y);
  paste(step, { x: 0, y: 0, width: step.width, height: step.height }, next, x + size, y - 2);
  return next;
}

export function mirror(image: Pixels): Pixels {
  const next = blank(image.width, image.height);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const from = at(image, x, y);
    next.data.set(image.data.subarray(from, from + 4), at(next, image.width - 1 - x, y));
  }
  return next;
}

/** Turn every colour round the wheel. Greys, blacks and whites have none to turn, so outlines stay. */
export function recolour(image: Pixels, degrees: number): Pixels {
  const next = { ...image, data: new Uint8ClampedArray(image.data) };
  const known = new Map<number, [number, number, number]>();
  for (let i = 0; i < next.data.length; i += 4) {
    if (!next.data[i + 3]) continue;
    const key = next.data[i] << 16 | next.data[i + 1] << 8 | next.data[i + 2];
    let to = known.get(key);
    if (!to) known.set(key, to = turned(next.data[i], next.data[i + 1], next.data[i + 2], degrees));
    next.data.set(to, i);
  }
  return next;
}
function turned(red: number, green: number, blue: number, degrees: number): [number, number, number] {
  const most = Math.max(red, green, blue), least = Math.min(red, green, blue), range = most - least;
  if (!range) return [red, green, blue];
  const hue = most === red ? ((green - blue) / range + 6) % 6 : most === green ? (blue - red) / range + 2 : (red - green) / range + 4;
  const next = (hue + degrees / 60 + 12) % 6;
  const middle = Math.round(least + range * (1 - Math.abs(next % 2 - 1)));
  return ([[most, middle, least], [middle, most, least], [least, most, middle], [least, middle, most], [middle, least, most], [most, least, middle]] as const)[Math.floor(next)] as [number, number, number];
}

/** Where sprites go in battle, worked out as Essentials' own auto-position does it: from the lowest pixel. */
export function battlePositions(front: Pixels | null, back: Pixels | null): { front: number; back: number } {
  const below = (image: Pixels | null) => {
    const area = image && contents(image);
    return area ? Math.floor((image.height - (area.y + area.height)) / 2) : 0;
  };
  return { front: below(front) + 4, back: below(back) };
}

const MOST = 4096;
/** Any picture the browser can read. */
export async function readPixels(source: string, most = MOST): Promise<Pixels> {
  const image = new Image();
  image.src = source;
  await image.decode().catch(() => { throw new Error("That is not a picture this app can read."); });
  if (image.naturalWidth > most || image.naturalHeight > most) throw new Error(`That picture is too big. Use one up to ${most} pixels a side.`);
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(image, 0, 0);
  const { width, height, data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { width, height, data };
}

/** As a PNG in a data URL. */
export function toPng({ width, height, data }: Pixels): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  return canvas.toDataURL("image/png");
}
