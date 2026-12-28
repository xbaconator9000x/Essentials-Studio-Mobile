/** Regions of the Town Map, as `town_map.txt` has them in v20 to v22. */
import type { PbsField, PbsSection } from "../types/pbsTypes";

export type Pair = [number, number];
export interface TownPlace {
  x: number;
  y: number;
  name: string;
  description?: string;
  /** Where Fly goes: map, then square. */
  fly?: [number, number, number];
  /** Only shown while this game switch is on. */
  switchId?: number;
  image?: string;
  hideFlyIcon?: boolean;
  flyIconOffset?: Pair;
  /** Everything about it is on one line, as before v22. */
  oneLine?: boolean;
}
export interface TownRegion {
  id: string;
  sourceFile?: string;
  name: string;
  /** The picture. v22 leaves off `.png`. */
  filename: string;
  /** All in pixels but `size`, which counts squares. Only v22 has them. */
  margins?: Pair;
  pointSize?: Pair;
  size?: Pair;
  flags?: string;
  places: TownPlace[];
}

/** Commas part values, unless they are in quotes. */
function csv(text: string): string[] {
  const parts = [""];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const letter = text[i];
    if (letter === "\\" && quoted && text[i + 1] === '"') { parts[parts.length - 1] += '"'; i++; }
    else if (letter === '"') quoted = !quoted;
    else if (letter === "," && !quoted) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim());
}
const quote = (text: string) => /[,"]/.test(text) ? `"${text.replace(/"/g, '\\"')}"` : text;
const numbers = (text: string) => csv(text).map((part) => parseInt(part, 10));
const pair = (text: string | undefined): Pair | undefined => {
  const [one, two] = text === undefined ? [] : numbers(text);
  return Number.isFinite(one) && Number.isFinite(two) ? [one, two] : undefined;
};

export function readTownMap(sections: readonly PbsSection[]): TownRegion[] {
  return sections.map(({ header, source, fields }) => {
    const value = (key: string) => fields.find((field) => field.key === key)?.value;
    const region: TownRegion = {
      id: header, sourceFile: source, name: value("Name") ?? "", filename: value("Filename") ?? "",
      margins: pair(value("Margins")), pointSize: pair(value("PointSize")), size: pair(value("Size")), flags: value("Flags"), places: [],
    };
    for (const { key, value: text } of fields) {
      if (key === "Point") {
        const [x, y, name = "", description, ...rest] = csv(text);
        const [map, flyX, flyY, switchId] = rest.map((part) => parseInt(part, 10));
        region.places.push({
          x: parseInt(x, 10) || 0, y: parseInt(y, 10) || 0, name, description: description || undefined,
          fly: map > 0 ? [map, flyX || 0, flyY || 0] : undefined, switchId: switchId > 0 ? switchId : undefined,
          oneLine: description !== undefined || undefined,
        });
        continue;
      }
      const place = region.places.at(-1);
      if (!place) continue;
      if (key === "Image") place.image = text;
      if (key === "Description") place.description = text;
      if (key === "FlySpot") { const [map, x, y] = numbers(text); place.fly = [map || 0, x || 0, y || 0]; }
      if (key === "HideFlyIcon") place.hideFlyIcon = /^(true|t|yes|y)$/i.test(text) || undefined;
      if (key === "FlyIconOffset") place.flyIconOffset = pair(text);
      if (key === "Switch") place.switchId = parseInt(text, 10) || undefined;
    }
    return region;
  });
}

function writePlace(place: TownPlace): PbsField[] {
  const { x, y, name, description, fly, switchId, image, hideFlyIcon, flyIconOffset, oneLine } = place;
  const first = [String(x), String(y), quote(name)];
  if (oneLine) {
    first.push(quote(description ?? ""), ...(fly ?? ["", "", ""]).map(String), switchId ? String(switchId) : "");
    while (!first.at(-1) && first.length > 3) first.pop();
  }
  const more: [string, string | undefined][] = [
    ["Image", image], ["Description", oneLine ? undefined : description], ["FlySpot", oneLine ? undefined : fly?.join(",")],
    ["HideFlyIcon", hideFlyIcon ? "true" : undefined], ["FlyIconOffset", flyIconOffset?.join(",")], ["Switch", !oneLine && switchId ? String(switchId) : undefined],
  ];
  return [{ key: "Point", value: first.join(",") }, ...more.flatMap(([key, value]) => value ? [{ key, value }] : [])];
}

export function writeTownMap(regions: readonly TownRegion[]): PbsSection[] {
  return regions.map(({ id, sourceFile, name, filename, margins, pointSize, size, flags, places }) => ({
    header: id, source: sourceFile,
    fields: [
      ...([["Name", name], ["Filename", filename], ["Margins", margins?.join(",")], ["PointSize", pointSize?.join(",")], ["Size", size?.join(",")], ["Flags", flags]] as const)
        .flatMap(([key, value]) => value ? [{ key, value }] : []),
      ...places.flatMap(writePlace),
    ],
  }));
}

export interface TownGrid { square: Pair; margins: Pair; size: Pair }
/** How a region is cut into squares. Before v22 it was always 30 by 20 squares of 16 pixels. */
export const townGrid = ({ pointSize, margins, size }: Partial<TownRegion>): TownGrid =>
  ({ square: pointSize?.every((side) => side > 0) ? pointSize : [16, 16], margins: margins ?? [0, 0], size: size?.every((side) => side > 0) ? size : [30, 20] });
export const gridPixels = ({ square, margins, size }: TownGrid): Pair => [square[0] * size[0] + margins[0] * 2, square[1] * size[1] + margins[1] * 2];
/** The square under a point of the picture, or null outside them all. */
export function squareAt({ square, margins, size }: TownGrid, x: number, y: number): Pair | null {
  const at: Pair = [Math.floor((x - margins[0]) / square[0]), Math.floor((y - margins[1]) / square[1])];
  return at[0] < 0 || at[1] < 0 || at[0] >= size[0] || at[1] >= size[1] ? null : at;
}

/** Later places on the same square are the ones the game finds last, so the first is the one shown. */
export const placeAt = (region: TownRegion, [x, y]: Pair) => region.places.findIndex((place) => place.x === x && place.y === y);
export const pictureName = (filename: string) => filename.replace(/\.(png|gif|jpe?g|bmp)$/i, "");
export const nextRegionId = (regions: readonly TownRegion[]) => String(Math.max(-1, ...regions.map(({ id }) => parseInt(id, 10) || 0)) + 1);
