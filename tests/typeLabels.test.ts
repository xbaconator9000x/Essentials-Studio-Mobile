import { expect, it } from "vitest";
import { addRow } from "../src/services/typeLabels";

it("adds a row with the shape of another, in a new colour and without its lettering", () => {
  // Two rows of 12 by 2: nothing, then grey with a see-through corner and a white letter.
  const width = 12, data = new Uint8ClampedArray(width * 4 * 4);
  for (let y = 2; y < 4; y++) for (let x = 0; x < width; x++) data.set([128, 128, 128, 255], (y * width + x) * 4);
  data.set([0, 0, 0, 0], 2 * width * 4);
  data.set([255, 255, 255, 255], (2 * width + 6) * 4);
  const made = addRow({ width, height: 4, data }, 2, 1, 2, [200, 40, 0], true);
  const at = (x: number, y: number) => [...made.data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];
  expect(made.height).toBe(6);
  expect(at(0, 4)[3]).toBe(0);
  expect(at(6, 4)).toEqual([200, 40, 0, 255]);
  expect(at(6, 5)).toEqual([200, 40, 0, 255]);
  expect(made.data.slice(0, data.length)).toEqual(data);
});
