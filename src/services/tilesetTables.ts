import type { RpgTable, RpgTileset } from "../types/rpgTypes";

/** Seven autotiles and the empty tile, 48 pieces each, come before the picture's own tiles. */
const FIRST = 384;

const grow = (table: RpgTable | undefined, length: number): RpgTable => {
  const data = table?.data ?? [];
  return data.length >= length ? table! : { ...table, __class: "Table", dims: 1, x_size: length, y_size: 1, z_size: 1, data: [...data, ...Array<number>(length - data.length).fill(0)] } as RpgTable;
};

/** Room for what every tile in a picture this tall does. Never takes any away. Returns the same tileset when there is enough. */
export function withRoomFor(tileset: RpgTileset, pictureHeight: number): RpgTileset {
  const length = FIRST + Math.ceil(pictureHeight / 32) * 8;
  const passages = grow(tileset.passages, length), terrain_tags = grow(tileset.terrain_tags, length);
  let priorities = grow(tileset.priorities, length);
  // RPG Maker draws the empty tile above everything.
  if (!tileset.priorities?.data?.length) priorities = { ...priorities, data: [5, ...priorities.data!.slice(1)] };
  return passages === tileset.passages && terrain_tags === tileset.terrain_tags && priorities === tileset.priorities ? tileset : { ...tileset, passages, priorities, terrain_tags };
}
