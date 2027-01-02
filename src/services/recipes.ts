/**
 * Recipes: pieces that go inside an event, made from a short form. They write
 * the same commands a person would, checked against the Essentials scripts.
 */
import type { EventCommand, EventPage } from "../types";
import { addTo, ask, command, either, move, page, say, script, selfSwitch, step, tone, when } from "./eventMaker/commands";
import { count, quote, trainerCall } from "./eventMaker/makers";

export type RecipeValue = string | number | boolean;
export type RecipeValues = Record<string, RecipeValue>;

export interface RecipeField {
  key: string;
  label: string;
  kind: "words" | "line" | "items" | "pokemon" | "trainers" | "moves" | "amount" | "options" | "switch" | "check" | "who" | "count";
  first?: RecipeValue;
  /** A name for a new count. */
  suggest?: string;
  most?: number;
  options?: readonly (readonly [string | number, string])[];
  optional?: boolean;
  hint?: string;
  /** Only asked for when this other answer is given. */
  when?: string;
}

export interface Recipe {
  id: string;
  name: string;
  about: string;
  group: "Talking" | "Counting" | "Giving and taking" | "Battles" | "Scenes";
  fields: readonly RecipeField[];
  /** Needs an event of its own: a common event has no pages or self switches. */
  eventOnly?: boolean;
  make: (values: RecipeValues, oldScripts: boolean) => { commands: EventCommand[]; page?: EventPage };
}

const text = (value: RecipeValue) => String(value).trim();
const talk = (value: RecipeValue, indent = 0) => say(text(value), indent);
const answers = { first: "" } as const;
const words = (key: string, label: string, more: Partial<RecipeField> = {}): RecipeField => ({ key, label, kind: "words", ...answers, ...more });
const maybe = (key: string, label: string, more: Partial<RecipeField> = {}) => words(key, label, { optional: true, ...more });
const amount = (key: string, label: string, first: number, most: number, more: Partial<RecipeField> = {}): RecipeField => ({ key, label, kind: "amount", first, most, ...more });
const remember: RecipeField = { key: "letter", label: "Remember it with self switch", kind: "switch", first: "A" };
/** 0 is the event itself, -1 the player, and anything else another event on the map. */
const who: RecipeField = { key: "who", label: "Who", kind: "who", first: 0 };
const character = (id: RecipeValue) => Number(id) === -1 ? "$game_player" : Number(id) > 0 ? `get_character(${Number(id)})` : "get_self";
const isOn = (letter: RecipeValue) => [2, letter, 0];

const bag = (old: boolean) => old ? { has: "$PokemonBag.pbHasItem?", take: "$PokemonBag.pbDeleteItem" } : { has: "$bag.has?", take: "$bag.remove" };
const player = (old: boolean) => old ? "$Trainer" : "$player";

/** Extra rules for the battle that follows. */
const rules = (names: unknown[]) => {
  const wanted = names.filter((name): name is string => typeof name === "string" && name !== "");
  return wanted.length ? script(`setBattleRule(${wanted.map(quote).join(", ")})`) : [];
};

export const RECIPES: readonly Recipe[] = [
  {
    id: "question", name: "Yes or no question", about: "Ask a question and answer either way", group: "Talking",
    fields: [words("asks", "Asks"), maybe("yes", "If yes"), maybe("no", "If no")],
    make: (v) => ({ commands: [...talk(v.asks), ...ask((i) => talk(v.yes, i), (i) => talk(v.no, i))] }),
  },
  {
    id: "first-time", name: "First time only", about: "Says one thing once, then another after that", group: "Talking", eventOnly: true,
    fields: [words("first", "The first time"), words("later", "Every time after"), remember],
    make: (v) => ({ commands: either(isOn(v.letter), (i) => talk(v.later, i), (i) => [...talk(v.first, i), selfSwitch(String(v.letter), i)]) }),
  },
  {
    id: "time", name: "Day or night", about: "Says different things at night", group: "Talking",
    fields: [words("day", "In the day"), words("night", "At night")],
    make: (v) => ({ commands: either([12, "PBDayNight.isNight?"], (i) => talk(v.night, i), (i) => talk(v.day, i)) }),
  },
  {
    id: "badges", name: "Needs badges", about: "Checks how many badges they have", group: "Talking",
    fields: [amount("badges", "Badges needed", 1, 99), words("yes", "With enough"), words("no", "Without enough")],
    make: (v, old) => ({ commands: either([12, `${player(old)}.badge_count >= ${v.badges}`], (i) => talk(v.yes, i), (i) => talk(v.no, i)) }),
  },
  {
    id: "has-pokemon", name: "Needs a Pokémon", about: "Checks the party for a Pokémon", group: "Talking",
    fields: [{ key: "species", label: "Pokémon", kind: "pokemon", ...answers }, words("yes", "If it is in the party"), words("no", "If not")],
    make: (v, old) => ({ commands: either([12, `${player(old)}.has_species?(:${v.species})`], (i) => talk(v.yes, i), (i) => talk(v.no, i)) }),
  },
  {
    id: "count-add", name: "Add to a count", about: "Puts a number up, such as berries found", group: "Counting",
    fields: [{ key: "count", label: "Count", kind: "count", first: 0, suggest: "Berries found" }, amount("quantity", "Add", 1, 9999)],
    make: (v) => ({ commands: [addTo(Number(v.count), Number(v.quantity))] }),
  },
  {
    id: "count-check", name: "Check a count", about: "Says one thing with enough, and another without", group: "Counting",
    fields: [{ key: "count", label: "Count", kind: "count", first: 0, suggest: "Berries found" }, amount("quantity", "How many is enough", 3, 9999),
      words("yes", "With enough"), { ...words("no", "Without enough"), hint: "Write {count} where the number so far should go." }],
    // 1 is “or more”, so going past the number still counts.
    make: (v) => {
      const told = (words: RecipeValue) => String(words).replace(/\{count\}/gi, `\\v[${v.count}]`);
      return { commands: either([1, v.count, 0, v.quantity, 1], (i) => talk(told(v.yes), i), (i) => talk(told(v.no), i)) };
    },
  },
  {
    id: "gift", name: "Give an item once", about: "Gives it the first time you talk to them", group: "Giving and taking", eventOnly: true,
    fields: [words("before", "Says"), { key: "item", label: "Item", kind: "items", ...answers }, amount("quantity", "How many", 1, 99),
      words("later", "Every time after"), remember],
    make: (v) => ({ commands: either(isOn(v.letter), (i) => talk(v.later, i), (i) => [
      ...talk(v.before, i),
      // A full bag leaves it to be given another time.
      ...when(`pbReceiveItem(${count(String(v.item), Number(v.quantity))})`, (inner) => [selfSwitch(String(v.letter), inner)], i),
    ]) }),
  },
  {
    id: "wants-item", name: "Wants an item", about: "Checks the bag for an item and can take it", group: "Giving and taking",
    fields: [{ key: "item", label: "Item", kind: "items", ...answers }, amount("quantity", "How many", 1, 99),
      { key: "take", label: "Take it from the bag", kind: "check", first: true }, words("yes", "If they have it"), words("no", "If not")],
    make: (v, old) => {
      const what = count(String(v.item), Number(v.quantity));
      return { commands: either([12, `${bag(old).has}(${what})`],
        (i) => [...(v.take ? script(`${bag(old).take}(${what})`, i) : []), ...talk(v.yes, i)], (i) => talk(v.no, i)) };
    },
  },
  {
    id: "pay", name: "Costs money", about: "Takes money if the player agrees", group: "Giving and taking",
    fields: [amount("price", "Price", 500, 999999), words("asks", "Asks", { hint: "The player's money shows beside the question." }), words("yes", "Once paid"), words("poor", "Without enough money"), maybe("no", "If they say no")],
    make: (v) => {
      const asks = talk(v.asks);
      // \G shows the money. It belongs to the last box, which stays up for the answer.
      const last = asks.map(({ code }) => code).lastIndexOf(101);
      if (last >= 0) asks[last] = command(101, [`\\G${asks[last].parameters[0]}`]);
      return { commands: [...asks, ...ask(
        (i) => either([7, v.price, 0], (inner) => [command(125, [1, 0, v.price], inner), ...talk(v.yes, inner)], (inner) => talk(v.poor, inner), i),
        (i) => talk(v.no, i))] };
    },
  },
  {
    id: "tutor", name: "Teach a move", about: "Teaches a move to a Pokémon the player picks", group: "Giving and taking",
    fields: [{ key: "move", label: "Move", kind: "moves", ...answers }, words("asks", "Asks"), words("yes", "Once learned"), maybe("no", "If not")],
    make: (v) => ({ commands: [...talk(v.asks), ...ask(
      (i) => either([12, `pbMoveTutorChoose(:${v.move})`], (inner) => talk(v.yes, inner), (inner) => talk(v.no, inner), i),
      (i) => talk(v.no, i))] }),
  },
  {
    id: "trade", name: "Trade Pokémon", about: "Swaps one of the player's Pokémon", group: "Giving and taking", eventOnly: true,
    fields: [{ key: "wants", label: "Wants", kind: "pokemon", ...answers }, { key: "gives", label: "Gives", kind: "pokemon", ...answers },
      { key: "nickname", label: "Nickname of the one given", kind: "line", ...answers }, { key: "trader", label: "Trader's name", kind: "line", ...answers },
      words("asks", "Asks"), words("done", "After the trade"), maybe("no", "If they do not trade"), words("later", "Every time after"), remember],
    // Essentials sets variables 1 and 3 aside for the Pokémon being chosen.
    make: (v) => ({ commands: either(isOn(v.letter), (i) => talk(v.later, i), (i) => [
      ...talk(v.asks, i),
      ...ask((a) => [
        ...script(`pbChoosePokemonForTrade(1, 3, :${v.wants})`, a),
        ...either([12, "pbGet(1) >= 0"], (b) => [
          ...script(`pbStartTrade(pbGet(1), :${v.gives},\n  ${quote(text(v.nickname))}, ${quote(text(v.trader))})`, b),
          selfSwitch(String(v.letter), b), ...talk(v.done, b),
        ], (b) => talk(v.no, b), a),
      ], (a) => talk(v.no, a), i),
    ]) }),
  },
  {
    id: "heal", name: "Heal the party", about: "Fades out and heals the party", group: "Giving and taking",
    fields: [maybe("before", "Says"), maybe("after", "Afterwards")],
    make: (v, old) => ({ commands: [...talk(v.before), tone(-255, 10), command(106, [20]),
      ...script(`${player(old)}.heal_party`), tone(0, 10), command(106, [10]), ...talk(v.after)] }),
  },
  {
    id: "wild", name: "Wild battle", about: "Starts a battle with a Pokémon", group: "Battles",
    fields: [{ key: "species", label: "Pokémon", kind: "pokemon", ...answers }, amount("level", "Level", 20, 100),
      { key: "stay", label: "Cannot run away", kind: "check", first: false }, { key: "noCatch", label: "Cannot be caught", kind: "check", first: false },
      { key: "canLose", label: "The story goes on if they lose", kind: "check", first: false },
      maybe("won", "Afterwards"), maybe("lost", "After losing", { when: "canLose" })],
    make: (v, old) => {
      const start = `${old ? "pbWildBattle" : "WildBattle.start"}(:${v.species}, ${v.level})`;
      return { commands: [...rules([v.stay && "cannotRun", v.noCatch && "disablePokeBalls", v.canLose && "canLose"]),
        ...(v.canLose ? either([12, start], (i) => talk(v.won, i), (i) => talk(v.lost, i)) : when(start, (i) => talk(v.won, i)))] };
    },
  },
  {
    id: "trainer", name: "Trainer battle", about: "Starts a battle with a trainer", group: "Battles",
    fields: [{ key: "trainer", label: "Trainer", kind: "trainers", ...answers }, maybe("before", "Before the battle"),
      { key: "double", label: "Two at a time", kind: "check", first: false },
      { key: "canLose", label: "The story goes on if they lose", kind: "check", first: false },
      maybe("won", "After the player wins"), maybe("lost", "After the player loses", { when: "canLose" })],
    make: (v, old) => {
      const start = `${old ? "pbTrainerBattle" : "TrainerBattle.start"}(${trainerCall(String(v.trainer)).call})`;
      return { commands: [...talk(v.before), ...rules([v.double && "double", v.canLose && "canLose"]),
        ...(v.canLose ? either([12, start], (i) => talk(v.won, i), (i) => talk(v.lost, i)) : when(start, (i) => talk(v.won, i)))] };
    },
  },
  {
    id: "exclaim", name: "Surprise", about: "Shows an exclamation mark", group: "Scenes",
    fields: [who],
    make: (v) => ({ commands: script(`pbExclaim(${character(v.who)})`) }),
  },
  {
    id: "notice", name: "Walk up to the player", about: "Notices them, then comes over to talk", group: "Scenes",
    fields: [{ ...who, label: "Who walks over", kind: "who", hint: "They need a straight line to the player." }, maybe("words", "Says")],
    make: (v) => ({ commands: [...script(`pbNoticePlayer(${character(v.who)})`), ...talk(v.words)] }),
  },
  {
    id: "cry", name: "Pokémon cry", about: "Plays a cry, with a message if you like", group: "Scenes",
    fields: [{ key: "species", label: "Pokémon", kind: "pokemon", ...answers }, maybe("words", "Says")],
    make: (v) => ({ commands: [...script(`GameData::Species.play_cry(:${v.species})`), ...talk(v.words)] }),
  },
  {
    id: "walk", name: "Walk somewhere", about: "Moves someone and waits until they get there", group: "Scenes",
    fields: [who,
      { key: "way", label: "Direction", kind: "options", first: 1, options: [[1, "Down"], [2, "Left"], [3, "Right"], [4, "Up"]] },
      amount("steps", "Steps", 3, 50)],
    make: (v) => ({ commands: move(Number(v.who), Array.from({ length: Number(v.steps) }, () => step(Number(v.way)))) }),
  },
  {
    id: "who-are-you", name: "Who the player is", about: "Lets them choose a character and a name", group: "Scenes",
    fields: [words("asks", "Asks", { first: "Which one is you?" }), { key: "first", label: "First choice", kind: "line", first: "Boy" }, { key: "second", label: "Second choice", kind: "line", first: "Girl", hint: "These are players 1 and 2 in Game data, under Settings." },
      words("name", "Before they type a name", { first: "And what's your name?" })],
    make: (v, old) => ({ commands: [...talk(v.asks), command(102, [[text(v.first), text(v.second)], 0]),
      command(402, [0, text(v.first)]), ...script(`pbChangePlayer(${old ? 0 : 1})`, 1), command(0, [], 1),
      command(402, [1, text(v.second)]), ...script(`pbChangePlayer(${old ? 1 : 2})`, 1), command(0, [], 1), command(404),
      ...talk(v.name), ...script("pbTrainerName")] }),
  },
  {
    id: "vanish", name: "Disappear for good", about: "Removes the event after a fade", group: "Scenes", eventOnly: true,
    fields: [maybe("words", "Says first"), { ...remember, hint: "This adds an empty page to the event, which takes over from then on." }],
    make: (v) => ({
      commands: [...talk(v.words), tone(-255, 10), command(106, [10]), selfSwitch(String(v.letter)), command(106, [10]), tone(0, 10)],
      page: page([], { selfSwitch: String(v.letter) }),
    }),
  },
];

export const RECIPE_GROUPS = ["Talking", "Counting", "Giving and taking", "Battles", "Scenes"] as const;

/** The answers a form starts with. Suggests a self switch the event does not use yet. */
export const firstValues = (recipe: Recipe, usedLetters: readonly string[]): RecipeValues =>
  Object.fromEntries(recipe.fields.map((field) => [field.key,
    field.kind === "switch" ? ["A", "B", "C", "D"].find((letter) => !usedLetters.includes(letter)) ?? "A" : field.first ?? ""]));

/** What still has to be filled in, or null. */
export function recipeNeeds(recipe: Recipe, values: RecipeValues): string | null {
  const missing = recipe.fields.find((field) => field.kind === "count" ? !values[field.key] : !field.optional && typeof values[field.key] === "string" && !text(values[field.key]));
  return missing ? `Fill in “${missing.label}”` : null;
}

/** Self switches an event sets, checks or waits for. */
export function usedSelfSwitches(pages: readonly EventPage[]): string[] {
  const used = new Set<string>();
  for (const { condition, list } of pages) {
    if (condition.self_switch_valid) used.add(condition.self_switch_ch);
    for (const { code, parameters } of list) {
      if (code === 123) used.add(String(parameters[0]));
      if (code === 111 && parameters[0] === 2) used.add(String(parameters[1]));
    }
  }
  return [...used].sort();
}
