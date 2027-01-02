/**
 * The pictures Essentials keeps types in: one row for each, picked by the type's icon position.
 * A type with no row shows up blank in the summary, the Pokédex and the battle menu.
 */
import { toBase64, writeAsset } from "./assets";
import { loadGraphic } from "./projectGraphics";

export interface Pixels { width: number; height: number; data: Uint8ClampedArray }

/** Each place the versions keep them, the height of a row, and whether the type's name is part of the drawing. */
const SHEETS = [
  { paths: ["UI/types", "Pictures/types"], row: 28, named: true },
  { paths: ["UI/Pokedex/icon_types", "UI/Pokedex/types", "Pictures/Pokedex/icon_types"], row: 32, named: true },
  { paths: ["UI/Battle/cursor_fight", "Pictures/Battle/cursor_fight"], row: 46, named: false },
] as const;

const light = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/**
 * Another row in a new colour, shaped and shaded like row `like`. `bare` takes the lettering off,
 * by giving every pixel in a line the colour most of that line has.
 */
export function addRow(sheet: Pixels, rowHeight: number, like: number, at: number, colour: readonly [number, number, number], bare: boolean): Pixels {
  const { width, data } = sheet, height = Math.max(sheet.height, (at + 1) * rowHeight);
  const out = new Uint8ClampedArray(width * height * 4);
  out.set(data);
  const from = (x: number, y: number) => ((like * rowHeight + y) * width + x) * 4;
  const usual = Array.from({ length: rowHeight }, (_, y) => {
    const seen = new Map<string, number>();
    for (let x = 0; x < width; x++) {
      const i = from(x, y);
      // Lettering is white.
      if (data[i + 3] && Math.min(data[i], data[i + 1], data[i + 2]) < 225) seen.set(data.slice(i, i + 3).join(), (seen.get(data.slice(i, i + 3).join()) ?? 0) + 1);
    }
    const most = [...seen].sort((a, b) => b[1] - a[1])[0];
    return most ? light(...most[0].split(",").map(Number) as [number, number, number]) : 255;
  });
  const middle = [...usual].sort((a, b) => a - b)[rowHeight >> 1] || 1;
  for (let y = 0; y < rowHeight; y++) for (let x = 0; x < width; x++) {
    const i = from(x, y), o = ((at * rowHeight + y) * width + x) * 4;
    const edge = x < width / 12 || x >= width - width / 12;
    const shade = (bare && !edge ? usual[y] : light(data[i], data[i + 1], data[i + 2])) / middle;
    for (let c = 0; c < 3; c++) out[o + c] = shade <= 1 ? colour[c] * shade : colour[c] + (255 - colour[c]) * Math.min(1, (shade - 1) / 1.2);
    out[o + 3] = data[i + 3];
  }
  return { width, height, data: out };
}

async function read(projectPath: string, paths: readonly string[]) {
  for (const path of paths) {
    const source = await loadGraphic(projectPath, `${path}.png`).catch(() => null);
    if (!source) continue;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = source;
    if (await image.decode().then(() => true, () => false)) return { path, image };
  }
  return null;
}

/** The label at this position as a picture, or null when the game would show nothing. */
export async function typeLabel(projectPath: string, position: number): Promise<string | null> {
  const [{ paths, row }] = SHEETS, sheet = await read(projectPath, paths);
  if (!sheet || (position + 1) * row > sheet.image.height) return null;
  const canvas = Object.assign(document.createElement("canvas"), { width: sheet.image.width, height: row });
  const context = canvas.getContext("2d")!;
  context.drawImage(sheet.image, 0, -position * row);
  return context.getImageData(0, 0, canvas.width, row).data.some((value, index) => index % 4 === 3 && value > 0) ? canvas.toDataURL() : null;
}

/** Adds the type to every picture that has one row for each, and says which row it got. */
export async function makeTypeLabel(projectPath: string, { name, colour, like }: { name: string; colour: string; like: number }): Promise<number> {
  const sheets = (await Promise.all(SHEETS.map(async (kind) => ({ ...kind, sheet: await read(projectPath, kind.paths) }))))
    .flatMap(({ sheet, ...kind }) => sheet && sheet.image.height % kind.row === 0 && (like + 1) * kind.row <= sheet.image.height ? [{ ...kind, ...sheet }] : []);
  if (!sheets.length) throw new Error("This game’s type pictures aren’t where Essentials keeps them, so the label has to be drawn by hand.");
  const at = Math.max(...sheets.map(({ image, row }) => image.height / row));
  const rgb = [1, 3, 5].map((start) => parseInt(colour.slice(start, start + 2), 16)) as [number, number, number];
  for (const { path, image, row, named } of sheets) {
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(image, 0, 0);
    const made = addRow(context.getImageData(0, 0, image.width, image.height), row, like, at, rgb, named);
    canvas.height = made.height;
    const pixels = context.createImageData(made.width, made.height);
    pixels.data.set(made.data);
    context.putImageData(pixels, 0, 0);
    if (named) {
      context.textAlign = "center"; context.textBaseline = "middle";
      context.font = `bold ${Math.round(row * 0.5)}px sans-serif`;
      const middle = image.width / 2, y = at * row + row / 2 + 1, room = image.width - 8;
      context.fillStyle = "rgba(0,0,0,0.45)"; context.fillText(name.toUpperCase(), middle + 1, y + 1, room);
      context.fillStyle = "#fff"; context.fillText(name.toUpperCase(), middle, y, room);
    }
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
    if (!blob) throw new Error("The label could not be drawn");
    await writeAsset(projectPath, `Graphics/${path}.png`, await toBase64(blob), true);
  }
  return at;
}
