/** How somebody likes to draw, and the palettes they have kept. On this device, for every project. */
import { hex, fromHex } from "./pixels";

export interface Settings {
  grid: boolean;
  /** Show the step before, faintly. */
  ghost: boolean;
  /** Draw with a pointer beside the finger, so the finger does not hide it. */
  pointer: boolean;
  limit: string;
}
export interface Palette { name: string; colours: number[] }
const SETTINGS = "essentials-studio:workshop:settings", PALETTES = "essentials-studio:workshop:palettes";
const standard: Settings = { grid: true, ghost: true, pointer: false, limit: "none" };

const read = (key: string): unknown => { try { return JSON.parse(localStorage.getItem(key) ?? "null"); } catch { return null; } };
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Kept until the app closes. */ } };

export const readSettings = (): Settings => ({ ...standard, ...read(SETTINGS) as Partial<Settings> | null });
export const keepSettings = (settings: Settings) => write(SETTINGS, settings);
export function readPalettes(): Palette[] {
  const found = read(PALETTES);
  return Array.isArray(found) ? found.map(({ name, colours }) => ({ name: String(name), colours: (colours as string[]).map(fromHex).filter((colour) => colour !== null) })) : [];
}
export const keepPalettes = (palettes: readonly Palette[]) => write(PALETTES, palettes.map(({ name, colours }) => ({ name, colours: colours.map(hex) })));
