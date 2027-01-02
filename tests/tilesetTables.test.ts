import { expect, it } from "vitest";
import { withRoomFor } from "../src/services/tilesetTables";
import type { RpgTileset } from "../src/types/rpgTypes";

it("gives a new tileset room for each of its tiles, and keeps what is already set", () => {
  const empty = { __class: "Table" };
  const made = withRoomFor({ name: "New", passages: empty, priorities: empty, terrain_tags: empty } as unknown as RpgTileset, 128);
  expect(made.passages).toMatchObject({ dims: 1, x_size: 416, y_size: 1, z_size: 1 });
  expect(made.passages.data).toHaveLength(416);
  expect(made.priorities.data!.slice(0, 2)).toEqual([5, 0]);
  made.passages.data![400] = 15;
  const taller = withRoomFor(made, 160);
  expect([taller.passages.data![400], taller.passages.x_size, taller.terrain_tags.data!.length]).toEqual([15, 424, 424]);
  expect(withRoomFor(taller, 64)).toBe(taller);
});
