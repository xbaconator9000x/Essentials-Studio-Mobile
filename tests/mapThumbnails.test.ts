import { describe, expect, it, vi } from "vitest";
import { MapThumbnailStore, drawMapThumbnail, thumbnailTilePixels } from "../src/services/mapThumbnails";
import type { MapRenderData, TilesetRenderInfo } from "../src/types";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(maxEntries?: number) {
  const waiting: { mapId: number; finish: (fail?: boolean) => Promise<void> }[] = [];
  const loadMap = vi.fn((_path: string, mapId: number) => new Promise<MapRenderData>((resolve, reject) => {
    waiting.push({
      mapId,
      finish: async (fail = false) => {
        if (fail) reject(new Error("corrupt"));
        else resolve({ id: mapId, width: 2, height: 3, tileset_id: 1, tiles: [], events: [] });
        await flush();
      },
    });
  }));
  let drawn = 0;
  const store = new MapThumbnailStore("/project", {
    loadMap,
    loadTileset: async () => ({ tileset_name: "t", autotile_names: [] }) as unknown as TilesetRenderInfo,
    loadImages: async () => ({ tileset: null, autotiles: [] }),
    encode: (map) => ({ src: `map-${map.id}-${++drawn}`, width: map.width, height: map.height }),
  }, maxEntries);
  return { store, loadMap, waiting };
}

describe("map thumbnail store", () => {
  it("reads one map at a time, newest visible row first, skipping rows scrolled away", async () => {
    const { store, waiting } = setup();
    store.request(1, vi.fn());
    const leaveTwo = store.request(2, vi.fn());
    store.request(3, vi.fn());
    store.request(4, vi.fn());
    leaveTwo();
    expect(waiting.map((w) => w.mapId)).toEqual([1]);
    await waiting[0].finish();
    await waiting[1].finish();
    await waiting[2].finish();
    expect(waiting.map((w) => w.mapId)).toEqual([1, 4, 3]);
  });

  it("keeps the old picture until a saved map is redrawn", async () => {
    const { store, waiting } = setup();
    const changed = vi.fn();
    store.request(1, changed);
    await waiting[0].finish();
    store.invalidate(1);
    expect(store.get(1)?.src).toBe("map-1-1");
    await waiting[1].finish();
    expect(store.get(1)?.src).toBe("map-1-2");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it("does not publish a picture of tiles that were replaced while it was drawn", async () => {
    const { store, waiting } = setup();
    store.request(1, vi.fn());
    store.invalidate(1);
    await waiting[0].finish();
    expect(store.get(1)).toBeNull();
    await waiting[1].finish();
    expect(store.get(1)).not.toBeNull();
  });

  it("does not retry a broken map in a loop, but does after it is saved again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { store, loadMap, waiting } = setup();
    store.request(1, vi.fn());
    await waiting[0].finish(true);
    expect(loadMap).toHaveBeenCalledTimes(1);
    store.invalidate(1);
    expect(loadMap).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("limits how many pictures are kept", async () => {
    const { store, waiting } = setup(1);
    const leave = store.request(1, vi.fn());
    await waiting[0].finish();
    leave();
    store.request(2, vi.fn());
    await waiting[1].finish();
    expect(store.get(1)).toBeNull();
    expect(store.get(2)).not.toBeNull();
  });

  it("publishes nothing after the project is closed", async () => {
    const { store, waiting } = setup();
    const changed = vi.fn();
    store.request(1, changed);
    store.dispose();
    await waiting[0].finish();
    expect(changed).not.toHaveBeenCalled();
  });
});

describe("map thumbnail drawing", () => {
  it("fits the longest side and never enlarges small maps past half size", () => {
    expect(thumbnailTilePixels(2, 2)).toBe(16);
    expect(thumbnailTilePixels(100, 20) * 100).toBeCloseTo(384);
  });

  it("draws layers bottom to top with no gaps between fractional tiles", () => {
    const drawImage = vi.fn();
    const image = { width: 256, height: 64 } as HTMLImageElement;
    drawMapThumbnail({ drawImage } as unknown as CanvasRenderingContext2D,
      { width: 3, height: 1, tiles: [384, 385, 392, 0, 386, 0, 0, 0, 0] }, { tileset: image, autotiles: [] }, 1.5);
    const calls = drawImage.mock.calls.map(([, sx, sy, , , x, , w]) => ({ sx, sy, x, w }));
    expect(calls).toEqual([
      { sx: 0, sy: 0, x: 0, w: 2 }, { sx: 32, sy: 0, x: 2, w: 1 }, { sx: 0, sy: 32, x: 3, w: 2 },
      { sx: 64, sy: 0, x: 2, w: 1 },
    ]);
  });
});
