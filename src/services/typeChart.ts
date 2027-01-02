import type { TypeEntry } from "../types/pbsEntityTypes";

type Lists = Pick<TypeEntry, "weaknesses" | "resistances" | "immunities">;
const KEPT_IN = { 2: "weaknesses", 0.5: "resistances", 0: "immunities" } as const;

/** Normal, double, half, none, and back to normal. */
export const nextHit = (now: number) => now === 1 ? 2 : now === 2 ? 0.5 : now === 0.5 ? 0 : 1;

/** The defender's lists once an attacking type does this much to it. */
export function hitPatch(defender: Lists, attacker: string, hit: number): Lists {
  const without = (list: readonly string[]) => list.filter((id) => id !== attacker);
  const next: Lists = { weaknesses: without(defender.weaknesses), resistances: without(defender.resistances), immunities: without(defender.immunities) };
  if (hit in KEPT_IN) next[KEPT_IN[hit as keyof typeof KEPT_IN]].push(attacker);
  return next;
}
