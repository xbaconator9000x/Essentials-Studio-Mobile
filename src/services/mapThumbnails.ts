import {
  FIRST_REGULAR_TILE, TILE_SIZE, getAutotileIndex, getAutotilePattern, getRegularTilePos,
  isAutotile, isRegularTile,
} from "../types";
import type { MapRenderData, TilesetRenderInfo } from "../types";
import { AUTOTILE_RECTS } from "./autotileData";

export interface MapThumbnail {
  /** Encoded image, so no decoded canvas or tileset is retained per map. */
  src: string;
  /** Map size in tiles. */
  width: number;
  height: number;
}

interface MapImages {
  tileset: HTMLImageElement | null;
  autotiles: (HTMLImageElement | null)[];
}

const MAX_THUMBNAIL_SIDE = 384;
const MAX_TILE_PIXELS = 16;

/** Whole-map scale, never larger than half size so small maps stay crisp. */
export function thumbnailTilePixels(width: number, height: number): number {
  return Math.min(MAX_TILE_PIXELS, MAX_THUMBNAIL_SIDE / Math.max(1, width, height));
}

/**
 * Draw the three tile layers of a map, first autotile frame, no events or grid.
 * Edges are snapped to whole pixels so fractional tiles leave no seams.
 */
export function drawMapThumbnail(
  ctx: CanvasRenderingContext2D,
  map: Pick<MapRenderData, "width" | "height" | "tiles">,
  images: MapImages,
  tilePixels: number,
): void {
  const { width, height, tiles } = map;
  const layerSize = width * height;
  const edge = (index: number) => Math.round(index * tilePixels);
  ctx.imageSmoothingEnabled = true;
  for (let layer = 0; layer < 3; layer++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const tileId = tiles[layer * layerSize + y * width + x] ?? 0;
        const left = edge(x);
        const top = edge(y);
        const w = edge(x + 1) - left;
        const h = edge(y + 1) - top;
        if (w === 0 || h === 0) continue;
        if (isRegularTile(tileId) && tileId >= FIRST_REGULAR_TILE) {
          if (!images.tileset) continue;
          const source = getRegularTilePos(tileId);
          ctx.drawImage(images.tileset, source.x * TILE_SIZE, source.y * TILE_SIZE, TILE_SIZE, TILE_SIZE,
            left, top, w, h);
        } else if (isAutotile(tileId)) {
          const image = images.autotiles[getAutotileIndex(tileId)];
          if (!image) continue;
          if (image.width < 96 || image.height < 128) {
            const side = Math.min(TILE_SIZE, image.height);
            ctx.drawImage(image, 0, 0, side, side, left, top, w, h);
            continue;
          }
          const base = getAutotilePattern(tileId) * 4;
          for (let corner = 0; corner < 4; corner++) {
            const rect = AUTOTILE_RECTS[base + corner];
            if (!rect) continue;
            ctx.drawImage(image, rect.x, rect.y, rect.w, rect.h,
              left + (corner % 2) * w / 2, top + Math.floor(corner / 2) * h / 2, w / 2, h / 2);
          }
        }
      }
    }
  }
}

function encodeThumbnail(map: MapRenderData, images: MapImages): MapThumbnail | null {
  const tilePixels = thumbnailTilePixels(map.width, map.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(map.width * tilePixels));
  canvas.height = Math.max(1, Math.round(map.height * tilePixels));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawMapThumbnail(ctx, map, images, tilePixels);
  return { src: canvas.toDataURL("image/webp", 0.8), width: map.width, height: map.height };
}

export interface MapThumbnailReaders {
  loadMap: (projectPath: string, mapId: number) => Promise<MapRenderData>;
  loadTileset: (projectPath: string, tilesetId: number) => Promise<TilesetRenderInfo>;
  loadImages: (projectPath: string, tileset: string, autotiles: string[]) => Promise<MapImages>;
  encode?: (map: MapRenderData, images: MapImages) => MapThumbnail | null;
}

interface Request {
  mapId: number;
  listeners: Set<() => void>;
}

/**
 * Previews for one open project. Maps are read strictly one at a time, newest
 * request first, so a fast scroll through hundreds of maps neither floods the
 * native bridge nor makes the rows on screen wait for rows already gone.
 */
export class MapThumbnailStore {
  private readonly ready = new Map<number, MapThumbnail>();
  private readonly failed = new Set<number>();
  private readonly versions = new Map<number, number>();
  private readonly requests = new Map<number, Request>();
  private readonly stale = new Set<number>();
  private running = false;
  private disposed = false;
  private readonly projectPath: string;
  private readonly readers: MapThumbnailReaders;
  private readonly maxEntries: number;

  constructor(projectPath: string, readers: MapThumbnailReaders, maxEntries = 300) {
    this.projectPath = projectPath;
    this.readers = readers;
    this.maxEntries = maxEntries;
  }

  get(mapId: number): MapThumbnail | null {
    return this.ready.get(mapId) ?? null;
  }

  /** Ask for a preview while a row is visible. The result stops the request. */
  request(mapId: number, onChange: () => void): () => void {
    const request = this.requests.get(mapId) ?? { mapId, listeners: new Set() };
    request.listeners.add(onChange);
    // Re-insert so the most recently shown map is last, and served first.
    this.requests.delete(mapId);
    this.requests.set(mapId, request);
    void this.pump();
    return () => {
      request.listeners.delete(onChange);
      if (request.listeners.size === 0 && this.requests.get(mapId) === request) this.requests.delete(mapId);
    };
  }

  /** Map tiles changed on disk. The old picture stays up until the new one is drawn. */
  invalidate(mapId: number): void {
    this.versions.set(mapId, (this.versions.get(mapId) ?? 0) + 1);
    this.failed.delete(mapId);
    this.stale.add(mapId);
    void this.pump();
  }

  /** Shared graphics changed: every preview may be out of date. */
  invalidateAll(): void {
    for (const id of new Set([...this.ready.keys(), ...this.failed, ...this.requests.keys()])) this.invalidate(id);
  }

  dispose(): void {
    this.disposed = true;
    this.requests.clear();
  }

  private next(): Request | null {
    let latest: Request | null = null;
    for (const request of this.requests.values()) {
      const done = this.failed.has(request.mapId)
        || (this.ready.has(request.mapId) && !this.stale.has(request.mapId));
      if (!done) latest = request;
    }
    return latest;
  }

  private async pump(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (let request = this.next(); request && !this.disposed; request = this.next()) {
        await this.draw(request.mapId);
      }
    } finally {
      this.running = false;
    }
  }

  private async draw(mapId: number): Promise<void> {
    const version = this.versions.get(mapId) ?? 0;
    let thumbnail: MapThumbnail | null = null;
    try {
      const map = await this.readers.loadMap(this.projectPath, mapId);
      const tileset = await this.readers.loadTileset(this.projectPath, map.tileset_id);
      const images = await this.readers.loadImages(this.projectPath, tileset.tileset_name, tileset.autotile_names);
      if (this.disposed) return;
      thumbnail = (this.readers.encode ?? encodeThumbnail)(map, images);
    } catch (cause) {
      // A preview is decoration: opening the map reports the real error.
      console.warn(`[mapThumbnails] No preview for map ${mapId}:`, cause);
    }
    // Saved again while drawing: leave it stale so the loop draws it once more.
    if (this.disposed || version !== (this.versions.get(mapId) ?? 0)) return;
    this.stale.delete(mapId);
    this.ready.delete(mapId);
    if (thumbnail) {
      this.ready.set(mapId, thumbnail);
      while (this.ready.size > this.maxEntries) {
        const oldest = [...this.ready.keys()].find((id) => !this.requests.has(id));
        if (oldest === undefined) break;
        this.ready.delete(oldest);
      }
    } else {
      this.failed.add(mapId);
    }
    this.requests.get(mapId)?.listeners.forEach((listener) => listener());
  }
}
