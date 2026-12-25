/** Wild encounters by the game's own rules, leaving out what depends on a party. */
import type { EncounterTable } from "../../types/pbsEntityTypes";

export type Ground = "Land" | "Cave" | "Water";
export interface WildPokemon { species: string; level: number }

/** Chance for each step where encounters.txt gives none. */
const USUAL_CHANCE: Record<Ground, number> = { Land: 21, Cave: 5, Water: 2 };
/** Terrain tags with wild Pokémon in them: grass, tall grass, underwater grass and sooty grass. */
export const GRASS: ReadonlySet<number> = new Set([2, 10, 11, 14]);

/** The table names to try for a time of day, most exact first. */
function tableNames(ground: Ground, hour: number): string[] {
  if (hour < 5 || hour >= 20) return [`${ground}Night`, ground];
  const part = hour < 10 ? "Morning" : hour >= 17 ? "Evening" : hour >= 14 ? "Afternoon" : null;
  return [...(part ? [ground + part] : []), `${ground}Day`, ground];
}

export function tableFor(tables: readonly EncounterTable[], ground: Ground, hour: number): EncounterTable | null {
  for (const name of tableNames(ground, hour)) {
    const table = tables.find(({ type, slots }) => type === name && slots.length > 0);
    if (table) return table;
  }
  return null;
}

const has = (tables: readonly EncounterTable[], ground: Ground) => tables.some(({ type, slots }) =>
  slots.length > 0 && new RegExp(`^${ground}(Day|Night|Morning|Afternoon|Evening)?$`).test(type));

export class WildSteps {
  private steps = 0;
  private built = 0;

  reset() { this.steps = 0; this.built = 0; }

  /** A Pokémon to meet after a step, or null. */
  take(tables: readonly EncounterTable[], terrain: number, surfing: boolean, hour: number, random: () => number): WildPokemon | null {
    let ground: Ground | null = null;
    if (surfing) ground = "Water";
    else if (GRASS.has(terrain) && has(tables, "Land")) ground = "Land";
    else if (has(tables, "Cave")) ground = "Cave";
    const table = ground && tableFor(tables, ground, hour);
    if (!table) return null;
    const usual = table.density ?? USUAL_CHANCE[ground!];
    if (!usual) return null;
    const extra = Math.floor(this.built / 200);
    const roll = () => Math.floor(random() * 100);
    // The first steps after an encounter are mostly safe.
    if (this.steps < Math.min(8, Math.max(0, 8 - usual / 10))) {
      this.steps++;
      if (roll() >= 5) return null;
    }
    if (roll() >= usual + extra) { this.built += usual; return null; }
    this.reset();
    const total = table.slots.reduce((sum, slot) => sum + slot.probability, 0);
    let at = Math.floor(random() * total);
    const slot = table.slots.find(({ probability }) => (at -= probability) < 0) ?? table.slots[0];
    return { species: slot.species, level: slot.minLevel + Math.floor(random() * (slot.maxLevel - slot.minLevel + 1)) };
  }
}
