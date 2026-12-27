/** What sort of picture a file is: its size, its frames, and where it lives. */
export interface Frames { across: number; down: number }
export interface Kind {
  id: string;
  name: string;
  /** Under Graphics. */
  folder: string;
  /** Sizes to start from, in the drawing's own pixels. The file is twice as big. */
  sizes: readonly (readonly [width: number, height: number, name: string])[];
  frames: Frames;
  /** What the file is named after. */
  naming: string;
}
const one = { across: 1, down: 1 };
const battle = [[64, 64, "64 × 64, Heart & Soul"], [80, 80, "80 × 80, HeartGold"], [96, 96, "96 × 96, Essentials"]] as const;

export const KINDS: readonly Kind[] = [
  { id: "front", name: "Pokémon, front", folder: "Pokemon/Front", sizes: battle, frames: one, naming: "The Pokémon’s ID, such as PIKACHU" },
  { id: "back", name: "Pokémon, back", folder: "Pokemon/Back", sizes: battle, frames: one, naming: "The Pokémon’s ID, such as PIKACHU" },
  { id: "icon", name: "Party icon", folder: "Pokemon/Icons", sizes: [[64, 32, "Two steps of 32 × 32"]], frames: { across: 2, down: 1 }, naming: "The Pokémon’s ID, such as PIKACHU" },
  { id: "character", name: "Walking sprite", folder: "Characters", sizes: [[64, 96, "Person, 16 × 24 a step"], [128, 128, "Big, 32 × 32 a step"], [256, 256, "Huge, 64 × 64 a step"]], frames: { across: 4, down: 4 }, naming: "Any name" },
  { id: "follower", name: "Follower", folder: "Characters/Followers", sizes: [[128, 128, "32 × 32 a step"], [256, 256, "64 × 64 a step"]], frames: { across: 4, down: 4 }, naming: "The Pokémon’s ID, for a followers plugin" },
  { id: "trainer", name: "Trainer", folder: "Trainers", sizes: [[64, 64, "64 × 64, Heart & Soul"], [80, 80, "80 × 80, HeartGold"]], frames: one, naming: "The trainer type’s ID, such as YOUNGSTER" },
  { id: "item", name: "Item icon", folder: "Items", sizes: [[24, 24, "24 × 24"]], frames: one, naming: "The item’s ID, such as POTION" },
  { id: "tileset", name: "Tileset", folder: "Tilesets", sizes: [[128, 128, "8 rows of tiles"], [128, 512, "32 rows of tiles"], [128, 1024, "64 rows of tiles"]], frames: one, naming: "Any name" },
  { id: "autotile", name: "Autotile", folder: "Autotiles", sizes: [[48, 64, "Still"], [192, 64, "Moving, 4 steps"]], frames: one, naming: "Any name" },
  { id: "picture", name: "Picture", folder: "Pictures", sizes: [[256, 192, "The whole screen"], [64, 64, "64 × 64"]], frames: one, naming: "Any name" },
];

/** Where the shiny of a battle sprite goes, or null for everything else. `path` is under Graphics. */
export const shinyPath = (path: string) => /^Pokemon\/(Front|Back)\//.test(path) ? path.replace(/^Pokemon\/(Front|Back)\//, "Pokemon/$1 shiny/") : null;

export function kindOf(path: string): Kind {
  const folder = path.slice(0, path.lastIndexOf("/")).replace(/ shiny$/, "");
  return KINDS.find((kind) => kind.folder === folder) ?? { id: "other", name: "Picture", folder, sizes: [], frames: one, naming: "" };
}

/** The frames of a picture, unless it does not divide that way. */
export function framesOf(path: string, width: number, height: number): Frames {
  const { frames } = kindOf(path);
  const autotile = path.startsWith("Autotiles/") && width > height ? { across: Math.max(1, Math.round(width / 48)), down: 1 } : frames;
  return width % autotile.across || height % autotile.down ? one : autotile;
}
export const frameArea = (index: number, { across, down }: Frames, width: number, height: number) => ({
  x: index % across * (width / across), y: Math.floor(index / across) * (height / down), width: width / across, height: height / down,
});
export const DIRECTIONS = ["Down", "Left", "Right", "Up"] as const;
export const frameName = (index: number, { across, down }: Frames) => down === 4 && across === 4 ? `${DIRECTIONS[Math.floor(index / 4)]} ${index % 4 + 1}` : `${index + 1}`;
