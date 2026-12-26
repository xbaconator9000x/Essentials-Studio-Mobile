/** The picture being worked on: layers, and going back. */
import { blank, pixelScale, resize, type Pixels } from "../pokemonArt";
import { copyOf, lay } from "./pixels";

export interface Layer { id: string; name: string; visible: boolean; image: Pixels }
/** Never changed in place, so an earlier one can always be gone back to. */
export interface Picture {
  width: number;
  height: number;
  /** Bottom first. */
  layers: readonly Layer[];
  active: string;
  /** What each colour becomes in the shiny. Null for a picture without one. */
  shiny: ReadonlyMap<number, number> | null;
}

export const newLayer = (image: Pixels, name: string): Layer => ({ id: crypto.randomUUID(), name, visible: true, image });
export function newPicture(image: Pixels): Picture {
  const layer = newLayer(image, "Layer 1");
  return { width: image.width, height: image.height, layers: [layer], active: layer.id, shiny: null };
}
export const activeLayer = (picture: Picture) => picture.layers.find(({ id }) => id === picture.active) ?? picture.layers[picture.layers.length - 1];
export const withLayer = (picture: Picture, image: Pixels, id = picture.active): Picture =>
  ({ ...picture, layers: picture.layers.map((layer) => layer.id === id ? { ...layer, image } : layer) });
/** The same change to every layer, such as a new size. */
export function withEvery(picture: Picture, change: (image: Pixels) => Pixels): Picture {
  const layers = picture.layers.map((layer) => ({ ...layer, image: change(layer.image) }));
  return { ...picture, layers, width: layers[0].image.width, height: layers[0].image.height };
}

/** What it all looks like together. One layer's image can be swapped for another while drawing. */
export function flat(picture: Picture, live?: Pixels): Pixels {
  const images = picture.layers.filter(({ visible }) => visible).map((layer) => live && layer.id === picture.active ? live : layer.image);
  if (images.length === 1) return images[0];
  const next = images.length ? copyOf(images[0]) : blank(picture.width, picture.height);
  for (const image of images.slice(1)) lay(image, next, 0, 0);
  return next;
}

export function addLayer(picture: Picture, image = blank(picture.width, picture.height)): Picture {
  const numbers = picture.layers.map(({ name }) => Number(/^Layer (\d+)$/.exec(name)?.[1] ?? 0));
  const layer = newLayer(image, `Layer ${Math.max(0, ...numbers) + 1}`);
  const at = picture.layers.findIndex(({ id }) => id === picture.active) + 1;
  return { ...picture, layers: [...picture.layers.slice(0, at), layer, ...picture.layers.slice(at)], active: layer.id };
}
export function removeLayer(picture: Picture, id: string): Picture {
  const at = picture.layers.findIndex((layer) => layer.id === id);
  if (at < 0 || picture.layers.length < 2) return picture;
  const layers = picture.layers.filter((layer) => layer.id !== id);
  return { ...picture, layers, active: picture.active === id ? layers[Math.max(0, at - 1)].id : picture.active };
}
export function moveLayer(picture: Picture, id: string, by: 1 | -1): Picture {
  const at = picture.layers.findIndex((layer) => layer.id === id), to = at + by;
  if (at < 0 || to < 0 || to >= picture.layers.length) return picture;
  const layers = [...picture.layers];
  [layers[at], layers[to]] = [layers[to], layers[at]];
  return { ...picture, layers };
}
export function mergeDown(picture: Picture, id: string): Picture {
  const at = picture.layers.findIndex((layer) => layer.id === id);
  if (at < 1) return picture;
  const under = picture.layers[at - 1], image = copyOf(under.image);
  lay(picture.layers[at].image, image, 0, 0);
  return { ...picture, layers: picture.layers.filter((layer) => layer.id !== id).map((layer) => layer.id === under.id ? { ...under, image } : layer), active: under.id };
}

/** Essentials doubles pixel art. The drawing is worked on at its real size, and doubled again on the way out. */
export function fromFile(file: Pixels): { image: Pixels; scale: number } {
  const scale = pixelScale(file) % 2 === 0 ? 2 : 1;
  return { scale, image: scale === 1 ? file : resize(file, file.width / 2, file.height / 2) };
}
export const toFile = (image: Pixels, scale: number) => scale === 1 ? image : resize(image, image.width * scale, image.height * scale);

/** Steps back and forward, forgetting the oldest once they take up too much room. */
export class Steps {
  private past: Picture[] = [];
  private future: Picture[] = [];
  private readonly room: number;
  constructor(room = 48 * 1024 * 1024) { this.room = room; }
  /** Call with how it was before a change. */
  keep(before: Picture): void {
    this.past.push(before);
    this.future = [];
    const most = Math.max(4, Math.min(100, Math.floor(this.room / (before.width * before.height * 4))));
    if (this.past.length > most) this.past.splice(0, this.past.length - most);
  }
  back(now: Picture): Picture | null { const to = this.past.pop(); if (to) this.future.push(now); return to ?? null; }
  forward(now: Picture): Picture | null { const to = this.future.pop(); if (to) this.past.push(now); return to ?? null; }
  forget(): void { this.past = []; this.future = []; }
  get canGoBack(): boolean { return this.past.length > 0; }
  get canGoForward(): boolean { return this.future.length > 0; }
}
