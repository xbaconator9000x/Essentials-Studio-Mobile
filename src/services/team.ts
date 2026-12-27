/** What a team knows, what it fears, and what beating it pays. */
import type { AbilityEntry, ItemEntry, MoveEntry, PokemonEntry, TrainerPokemon, TypeEntry } from "../types/pbsEntityTypes";
import { loadAbilities, loadItems, loadMoves, loadPokemon, loadTypes } from "./pbsUnified";

export interface BattleData {
  pokemon: PokemonEntry[];
  moves: MoveEntry[];
  abilities: AbilityEntry[];
  items: ItemEntry[];
  types: TypeEntry[];
}
export async function loadBattleData(projectPath: string): Promise<BattleData> {
  const [pokemon, moves, abilities, items, types] = await Promise.all([loadPokemon(projectPath), loadMoves(projectPath), loadAbilities(projectPath), loadItems(projectPath), loadTypes(projectPath)]);
  return { pokemon, moves, abilities, items, types };
}

/** Its species, with whatever its form changes. */
export function speciesOf(data: BattleData, member: Pick<TrainerPokemon, "species" | "form">): PokemonEntry | null {
  const species = data.pokemon.find(({ id }) => id === member.species);
  const form = member.form ? species?.forms.find(({ formNumber }) => formNumber === member.form) : undefined;
  if (!species || !form) return species ?? null;
  return {
    ...species, ...(form.type1 ? { type1: form.type1, type2: form.type2 } : {}),
    baseStats: form.baseStats ?? species.baseStats, abilities: form.abilities ?? species.abilities,
    hiddenAbility: form.hiddenAbility ?? species.hiddenAbility, moves: form.moves ?? species.moves,
  };
}

/** The moves the game gives it when none are chosen: the last four it could have learned. */
export function usualMoves(species: PokemonEntry, level: number): string[] {
  const known = species.moves.filter((one) => one.level <= level).map(({ move }) => move);
  return known.filter((move, index) => known.lastIndexOf(move) === index).slice(-4);
}

/** Every move it can have, with how. By level first, in order. */
export function movesFor(species: PokemonEntry): { move: string; how: string }[] {
  const found = new Map<string, string>();
  const add = (move: string, how: string) => { if (move && !found.has(move)) found.set(move, how); };
  for (const { level, move } of [...species.moves].sort((a, b) => a.level - b.level)) add(move, level > 0 ? `Level ${level}` : "On evolving");
  for (const move of species.tutorMoves) add(move, "TM or tutor");
  for (const move of species.eggMoves) add(move, "Egg");
  return [...found].map(([move, how]) => ({ move, how }));
}

/** How hard a type hits a Pokémon: 0, 0.25, 0.5, 1, 2 or 4 times. */
export function effect(attack: string, on: readonly (string | undefined)[], types: readonly TypeEntry[]): number {
  return [...new Set(on)].reduce((total, id) => {
    const type = types.find((one) => one.id === id);
    if (!type) return total;
    return total * (type.immunities.includes(attack) ? 0 : type.weaknesses.includes(attack) ? 2 : type.resistances.includes(attack) ? 0.5 : 1);
  }, 1);
}

/** Types that hurt more of the team than can take them, worst first. */
export function fears(team: readonly TrainerPokemon[], data: BattleData): { type: string; weak: number }[] {
  const members = team.map((member) => speciesOf(data, member)).filter((one) => one !== null);
  return data.types.filter((type) => !type.isPseudoType).map(({ id }) => {
    const hits = members.map(({ type1, type2 }) => effect(id, [type1, type2], data.types));
    return { type: id, weak: hits.filter((hit) => hit > 1).length, safe: hits.filter((hit) => hit < 1).length };
  }).filter(({ weak, safe }) => weak > safe && weak >= Math.min(2, members.length)).sort((a, b) => (b.weak - b.safe) - (a.weak - a.safe)).map(({ type, weak }) => ({ type, weak }));
}

/** Money for winning: the kind of trainer's, times the highest level on the team. */
export const reward = (team: readonly TrainerPokemon[], baseMoney: number) => Math.max(0, ...team.map(({ level }) => level)) * baseMoney;

/** Why the game would refuse a team, or null. */
export function teamProblem(team: readonly TrainerPokemon[], data: BattleData | null): string | null {
  if (!team.length) return "Give them at least one Pokémon";
  if (team.length > 6) return "A team is six Pokémon at most";
  const empty = team.findIndex(({ species }) => !species);
  if (empty >= 0) return `Choose Pokémon ${empty + 1}`;
  const unknown = data && team.find(({ species }) => !data.pokemon.some(({ id }) => id === species));
  return unknown ? `${unknown.species} is not a Pokémon in this project` : null;
}
