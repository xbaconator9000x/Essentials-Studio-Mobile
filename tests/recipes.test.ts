// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import type { EventCommand } from "../src/types";
import { page } from "../src/services/eventMaker/commands";
import { RECIPES, firstValues, recipeNeeds, usedSelfSwitches, type RecipeValues } from "../src/services/recipes";
import { leansOn, pageCommands, placeCommands, readSnippets, receiveSnippet, shareSnippet, writeSnippets } from "../src/services/snippets";

const c = (code: number, parameters: unknown[] = [], indent = 0): EventCommand => ({ code, indent, parameters });
const filled = (id: string, more: RecipeValues = {}) => {
  const recipe = RECIPES.find((one) => one.id === id)!;
  const values = firstValues(recipe, []);
  for (const { key, kind } of recipe.fields) {
    if (kind === "words" || kind === "line") values[key] = `Words for ${key}`;
    if (["items", "pokemon", "moves"].includes(kind)) values[key] = "THING";
    if (kind === "count") values[key] = 6;
    if (kind === "trainers") values[key] = "LEADER,Liam,1";
  }
  return { recipe, values: { ...values, ...more } };
};
const make = (id: string, more?: RecipeValues, old = false) => { const { recipe, values } = filled(id, more); return recipe.make(values, old); };
const scripts = (commands: EventCommand[]) => commands.flatMap(({ code, parameters }) => code === 355 || code === 655 ? [parameters[0]] : code === 111 && parameters[0] === 12 ? [parameters[1]] : []);

describe("recipes", () => {
  it("makes whole, nestable commands every time, filled in or left bare", () => {
    for (const recipe of RECIPES) for (const old of [false, true]) {
      const { values } = filled(recipe.id);
      const bare = Object.fromEntries(recipe.fields.map(({ key, optional }) => [key, optional ? "" : values[key]]));
      for (const answers of [values, { ...values, canLose: true, stay: true, double: true }, bare]) {
        const { commands } = recipe.make(answers, old);
        expect(placeCommands(commands, 2), recipe.id).toHaveLength(commands.length);
        expect(commands.flatMap(({ parameters }) => parameters).some((one) => one === undefined), recipe.id).toBe(false);
      }
    }
  });

  it("asks for what is missing, and nothing else", () => {
    for (const recipe of RECIPES) {
      const { values } = filled(recipe.id);
      expect(recipeNeeds(recipe, values), recipe.id).toBeNull();
      const needed = recipe.fields.find(({ kind, optional }) => !optional && ["words", "line", "items", "pokemon", "trainers", "moves"].includes(kind));
      if (recipe.fields.some(({ kind }) => kind === "count")) expect(recipeNeeds(recipe, { ...values, count: 0 })).not.toBeNull();
      if (needed) expect(recipeNeeds(recipe, { ...values, [needed.key]: " " })).not.toBeNull();
    }
  });

  it("only remembers a gift once it is in the bag", () => {
    const { commands } = make("gift", { letter: "B", quantity: 3 });
    expect(commands.map(({ code, indent }) => [code, indent])).toEqual([
      [111, 0], [101, 1], [0, 1], [411, 0], [101, 1], [111, 1], [123, 2], [0, 2], [412, 1], [0, 1], [412, 0],
    ]);
    expect(commands[0].parameters).toEqual([2, "B", 0]);
    expect(commands[5].parameters).toEqual([12, "pbReceiveItem(:THING, 3)"]);
    expect(commands[6].parameters).toEqual(["B", 0]);
  });

  it("still counts as enough after going past the number", () => {
    const { commands } = make("count-check", { quantity: 3, no: "Only {count} so far." });
    expect(commands[0].parameters).toEqual([1, 6, 0, 3, 1]);
    expect(commands.some(({ parameters }) => parameters[0] === "Only \\v[6] so far.")).toBe(true);
  });

  it("writes for the scripts the project has", () => {
    expect(scripts(make("wants-item").commands)).toEqual(["$bag.has?(:THING)", "$bag.remove(:THING)"]);
    expect(scripts(make("wants-item", { take: false }, true).commands)).toEqual(["$PokemonBag.pbHasItem?(:THING)"]);
    expect(scripts(make("trainer", { double: true, canLose: true }).commands)).toEqual(['setBattleRule("double", "canLose")', 'TrainerBattle.start(:LEADER, "Liam", 1)']);
    expect(scripts(make("trainer", {}, true).commands)).toEqual(['pbTrainerBattle(:LEADER, "Liam", 1)']);
  });

  it("can move the event, the player or anyone else on the map", () => {
    expect([0, -1, 7].flatMap((who) => scripts(make("exclaim", { who }).commands))).toEqual(["pbExclaim(get_self)", "pbExclaim($game_player)", "pbExclaim(get_character(7))"]);
    expect(scripts(make("notice", { who: 7 }).commands)).toEqual(["pbNoticePlayer(get_character(7))"]);
    expect(make("walk", { who: 7, steps: 2 }).commands[0]).toMatchObject({ code: 209, parameters: [7, {}] });
  });

  it("shows the money with the question that asks for it", () => {
    const { commands } = make("pay", { asks: "Hello.\nA drink for $500?" });
    expect(commands.slice(0, 2).map(({ parameters }) => parameters[0])).toEqual(["Hello.", "\\GA drink for $500?"]);
    expect(commands.find(({ code }) => code === 111)!.parameters).toEqual([7, 500, 0]);
    expect(commands.find(({ code }) => code === 125)!.parameters).toEqual([1, 0, 500]);
  });

  it("leaves an empty page behind when someone disappears, on a switch nothing else uses", () => {
    const used = usedSelfSwitches([page([c(123, ["A", 0])]), page([c(111, [2, "C", 0])], { selfSwitch: "B" })]);
    expect(used).toEqual(["A", "B", "C"]);
    const recipe = RECIPES.find(({ id }) => id === "vanish")!;
    const made = recipe.make(firstValues(recipe, used), false);
    expect(made.page!.condition).toMatchObject({ self_switch_valid: true, self_switch_ch: "D" });
    expect(made.page!.graphic.character_name).toBe("");
  });
});

describe("snippets", () => {
  beforeEach(() => localStorage.clear());
  const block = [c(111, [0, 12, 0]), c(101, ["You have \\v[7]."], 1), c(0, [], 1), c(412), c(201, [0, 5, 1, 1, 0, 0]), c(209, [3, { list: [] }]), c(355, ["pbSet(9, 1)"])];
  const snippet = { id: "a", name: "Piece", project: "/p", mapId: 2, commands: block };

  it("keeps several commands and puts them in at any depth", () => {
    expect(placeCommands(block, 2).map(({ indent }) => indent)).toEqual([2, 3, 3, 2, 2, 2, 2]);
    expect(pageCommands([...block, c(0)])).toEqual(block);
    expect(placeCommands(block.slice(0, 2), 0)).toEqual([]);
    expect(placeCommands([c(401, ["loose"])], 0)).toEqual([]);
  });

  it("stores them and ignores anything damaged", () => {
    writeSnippets([snippet]);
    expect(readSnippets()).toEqual([snippet]);
    localStorage.setItem("essentials-studio:snippets", JSON.stringify([{ ...snippet, commands: block.slice(0, 2) }, { name: 3 }, null, snippet]));
    expect(readSnippets()).toHaveLength(1);
    localStorage.setItem("essentials-studio:snippets", "{nope");
    expect(readSnippets()).toEqual([]);
  });

  it("says which numbers it leans on", () => {
    expect(leansOn(block)).toEqual({ project: ["switch 12", "variable 7", "map 5", "variable 9"], map: ["event 3"] });
  });

  it("travels as text without the project it came from", () => {
    const text = shareSnippet(snippet);
    expect(text).not.toContain("/p");
    expect(receiveSnippet(`Try this! ${text} cheers`)).toMatchObject({ name: "Piece", project: "", mapId: null, commands: block });
    expect(() => receiveSnippet("hello")).toThrow("no snippet");
    expect(() => receiveSnippet(text.slice(0, -9))).toThrow("incomplete");
  });
});
