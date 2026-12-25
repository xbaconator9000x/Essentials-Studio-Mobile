// @vitest-environment jsdom
import { expect, it } from "vitest";
import { MapRenderer, type RenderOptions } from "../src/services/mapRenderer";

function setUp() {
  let frames = 0;
  const shown = { boxes: 1 };
  const canvas = {
    width: 64, height: 64, getClientRects: () => ({ length: shown.boxes }),
    getContext: () => ({ fillStyle: "", globalAlpha: 1, imageSmoothingEnabled: false, fillRect() {}, drawImage: () => { frames++; } }),
  };
  const renderer = new MapRenderer(canvas as unknown as HTMLCanvasElement);
  renderer.setTilesetImage({ width: 256, height: 256 } as HTMLImageElement);
  renderer.setMapData([384, 0, 0], 1, 1);
  const options: RenderOptions = { showGrid: false, showEvents: false, showLayer: [true, true, true], activeLayer: -1, zoom: 1, viewportX: 0, viewportY: 0 };
  const events: never[] = [];
  let time = 0;
  /** How many of the next sixty screen refreshes, one second, draw the map. */
  const second = (changes: Partial<RenderOptions> = {}) => {
    const before = frames;
    for (let i = 0; i < 60; i++) renderer.renderIfNeeded(time += 1000 / 60, { ...options, ...changes }, events);
    return frames - before;
  };
  return { renderer, canvas, shown, second };
}

it("draws a still map once, then again only when something changes", () => {
  const { renderer, canvas, second } = setUp();
  expect(second()).toBe(1);
  expect(second()).toBe(0);
  expect(second({ zoom: 2 })).toBe(1);
  expect(second({ zoom: 2 })).toBe(0);
  renderer.setMapData([385, 0, 0], 1, 1);
  expect(second({ zoom: 2 })).toBe(1);
  canvas.width = 32;
  expect(second({ zoom: 2 })).toBe(1);
  renderer.invalidate();
  expect(second({ zoom: 2 })).toBe(1);
});

it("draws moving water at its own speed, not on every refresh", () => {
  const { renderer, second } = setUp();
  renderer.setAutotileImage(0, { width: 384, height: 128 } as HTMLImageElement);
  renderer.setMapData([48, 0, 0], 1, 1);
  second();
  // Four corners for each of about four steps a second.
  expect(second()).toBeLessThanOrEqual(16);
  expect(second()).toBeGreaterThanOrEqual(12);
});

it("draws nothing while another screen covers the map, then catches up", () => {
  const { renderer, shown, second } = setUp();
  second();
  shown.boxes = 0;
  renderer.setMapData([385, 0, 0], 1, 1);
  expect(second()).toBe(0);
  shown.boxes = 1;
  expect(second()).toBe(1);
});
