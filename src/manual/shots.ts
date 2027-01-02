/** The manual's screenshots. scripts/manual-shots.mjs takes them, and writes down the version each one was taken in. */
import list from "./shots/shots.json";

const files = import.meta.glob<string>("./shots/*.webp", { eager: true, query: "?url", import: "default" });
const details: Record<string, { version: string; width: number; height: number }> = list;

export function shotOf(name: string): { url: string; version: string; width: number; height: number } | null {
  const url = files[`./shots/${name}.webp`], about = details[name];
  return url && about ? { url, ...about } : null;
}
