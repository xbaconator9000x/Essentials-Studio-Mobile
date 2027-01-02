import { describe, expect, it } from "vitest";
import type { RpgEvent } from "../src/types";
import { makeActor, makeEvent, makeWayBack, usesOldScripts, whyNot, type MakerPlan, type MakerProject } from "../src/services/eventMaker/makers";
import { wrap } from "../src/services/eventMaker/commands";
import { WalkWorld, type WalkMap } from "../src/services/walkTest/world";

const project: MakerProject = { oldScripts: false, characters: ["NPC 01", "Object ball", "doors1", "trainer_CAMPER"], sounds: ["Door enter"] };
const person = { sprite: "NPC 01", facing: 2 };

const field = (id: number, events: RpgEvent[]): WalkMap => ({
  id, name: `Map ${id}`, width: 7, height: 7, tiles: Array.from({ length: 147 }, (_, i) => i < 49 ? 384 : 0),
  passages: Object.assign([], { 384: 0 }), priorities: [], terrainTags: [], events,
});
const placed = (event: RpgEvent, id: number, x: number, y: number) => ({ ...structuredClone(event), id, x, y });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Put events on a map and play them. */
async function play(maps: WalkMap[], x: number, y: number, facing: 2 | 4 | 6 | 8) {
  const world = new WalkWorld({ loadMap: async (id) => maps.find((map) => map.id === id) ?? null, random: () => 0.5, playerSprite: "hero" });
  await world.enter(maps[0].id, x, y);
  const run = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { world.update(0.05); await settle(); } };
  world.player.turn(facing);
  await run(0.1);
  const walk = async () => { world.hold(facing); await run(0.2); world.hold(0); await run(3); };
  const heard: string[] = [];
  /** Read everything, choosing the first option each time. */
  const talk = async () => {
    for (let i = 0; i < 12; i++) {
      await run(0.6);
      if (!world.ui) break;
      heard.push(world.ui.text);
      world.answer(0);
    }
    await run(0.5);
    return heard.splice(0);
  };
  return { world, run, walk, talk };
}

describe("ready-made events play the way they should", () => {
  it("gives a present once", async () => {
    const event = makeEvent({ kind: "person", ...person, movement: "still", text: "Take this!", item: "POTION", quantity: 2, after: "Use it well." }, project);
    const { world, talk } = await play([field(1, [placed(event, 1, 3, 2)])], 3, 3, 8);
    world.act(); expect((await talk())[0]).toBe("Take this!");
    world.act(); expect(await talk()).toEqual(["Use it well."]);
    expect(world.notes).toEqual([]);
  });

  const shared = (kind: "one" | "two") => makeEvent({ kind: "starter", sprite: "Object ball", species: kind === "one" ? "BULBASAUR" : "SQUIRTLE", level: 5, text: `Take ${kind}?`, taken: 7, after: "Leave the rest." }, project);
  it("lets the player have one starter and no more", async () => {
    const { world, talk } = await play([field(1, [placed(shared("one"), 1, 3, 2), placed(shared("two"), 2, 4, 3)])], 3, 3, 8);
    world.act(); expect((await talk())[0]).toBe("Take one?");
    world.player.turn(6); world.act();
    expect(await talk()).toEqual(["Leave the rest."]);
    world.player.turn(8); world.act();
    expect(await talk()).toEqual([]);
    expect(world.notes).toEqual([]);
  });

  const scene = (more: Partial<Extract<MakerPlan, { kind: "scene" }>> = {}) => ({
    kind: "scene" as const, ...person, stands: { mapId: 1, x: 3, y: 0 }, starts: "step" as const, wide: 2, tall: 1, comes: true, text: "Wait!",
    trainer: "", won: "", item: "POTION", then: "leaves" as const, after: "", done: 5, ...more,
  });
  it("has someone walk over, hand something across and leave, once", async () => {
    const plan = scene();
    const maps = [field(1, [placed(makeActor(plan), 1, 3, 0), placed(makeEvent(plan, project, 1, { mapId: 1, x: 2, y: 4 }), 2, 2, 4)])];
    const { world, run, walk } = await play(maps, 3, 5, 8);
    await walk();
    const heard: string[] = [];
    for (let i = 0; i < 30; i++) { await run(0.5); if (world.ui) { heard.push(world.ui.text); world.answer(0); } }
    expect(heard).toEqual(["Wait!", "Got POTION.".replace("POTION", "Potion")]);
    expect(world.getSwitch(5)).toBe(true);
    world.player.turn(2); await walk();
    expect(world.ui).toBeFalsy();
    expect(world.notes).toEqual([]);
  });

  it("covers the whole path, and reaches the player from off to the side", async () => {
    const plan = scene({ stands: { mapId: 1, x: 6, y: 1 }, item: "", then: "stays", after: "Go on." });
    const { world, run, walk } = await play([field(1, [placed(makeActor(plan), 1, 6, 1), placed(makeEvent(plan, project, 1, { mapId: 1, x: 2, y: 4 }), 2, 2, 4)])], 2, 5, 8);
    await walk();
    await run(4);
    const who = world.eventActor(1)!;
    expect(Math.abs(who.x - world.player.x) + Math.abs(who.y - world.player.y)).toBe(1);
    expect(makeEvent(scene(), project, 1).name).toBe("Scene size(2,1)");
  });

  it("never traps the player in a scene that starts by itself", () => {
    const [first] = makeEvent(scene({ starts: "open" }), project, 1).pages;
    expect(first.trigger).toBe(3);
    // The self switch that ends it does not wait on there being room in the bag.
    expect(first.list.find(({ code }) => code === 123)?.indent).toBe(0);
  });

  it("counts an item only once it is in the bag", () => {
    const { list } = makeEvent({ kind: "item", item: "ORANBERRY", quantity: 1, hidden: false, counts: 6 }, project).pages[0];
    expect(list.slice(0, 3).map(({ code, indent }) => [code, indent])).toEqual([[111, 0], [122, 1], [123, 1]]);
    expect(list[1].parameters).toEqual([6, 6, 1, 0, 1]);
  });

  it("has a gym leader battle once, then let the one in the way go", async () => {
    const leader = makeEvent({ kind: "leader", ...person, trainer: "LEADER_Brock,Brock", before: "Ready?", won: "Well done.", badge: 1, badgeName: "Boulder Badge", item: "TM39", beaten: 9, after: "Go on, then." }, project);
    const guard = makeEvent({ kind: "guard", ...person, text: "Beat the gym first.", needs: "switch", until: 9, badges: 1, thanks: "" }, project);
    const { world, talk } = await play([field(1, [placed(leader, 1, 3, 2), placed(guard, 2, 4, 3)])], 3, 3, 6);
    world.act(); expect(await talk()).toEqual(["Beat the gym first."]);
    world.player.turn(8); world.act();
    const heard = (await talk()).join("|");
    expect(heard).toContain("Ready?"); expect(heard).toContain("Well done."); expect(heard).toContain("Boulder Badge");
    world.act(); expect(await talk()).toEqual(["Go on, then."]);
    world.player.turn(6); world.act(); expect(await talk()).toEqual([]);
    expect(JSON.stringify(leader.pages[0].list)).toContain("$player.badges[0] = true");
  });

  it("asks for what those need", () => {
    const starter = { kind: "starter", sprite: "", species: "BULBASAUR", level: 5, text: "?", taken: 0, after: "" } as const;
    expect(whyNot(starter)).toMatch(/switch/); expect(whyNot({ ...starter, taken: 3 })).toBeNull();
    const guard = { kind: "guard", ...person, text: "No.", needs: "badges", until: 0, badges: 2, thanks: "" } as const;
    expect(whyNot(guard)).toBeNull(); expect(whyNot({ ...guard, needs: "switch" })).toMatch(/switch/);
  });

  it("has trainers see the player, battle once and remember it", async () => {
    const event = makeEvent({ kind: "trainer", sprite: "trainer_CAMPER", facing: 2, trainer: 'CAMPER,Li "Ace" Am,1', sight: 4, before: "Hey!", after: "You're good." }, project);
    expect(event.name).toBe("Trainer(4)");
    const code = event.pages[0].list.find(({ code }) => code === 111)!.parameters[1];
    expect(code).toBe('TrainerBattle.start(:CAMPER, "Li \\"Ace\\" Am", 1)');
    const { world, walk, talk } = await play([field(1, [placed(event, 1, 3, 1)])], 2, 4, 6);
    await walk();
    const heard = await talk();
    expect(heard[0]).toBe("Hey!"); expect(heard[1]).toContain("Am");
    world.player.turn(8); world.act();
    expect(await talk()).toEqual(["You're good."]);
    expect(world.notes).toEqual([]);
  });

  it("goes through a door and back out", async () => {
    const plan = { kind: "door", sprite: "doors1", to: { mapId: 2, x: 3, y: 4 } } as const;
    const { world, walk } = await play([
      field(1, [placed(makeEvent(plan, project), 1, 5, 1)]),
      field(2, [placed(makeWayBack(plan, { mapId: 1, x: 5, y: 1 }), 1, 3, 5)]),
    ], 5, 2, 8);
    await walk();
    expect([world.map.id, world.player.x, world.player.y]).toEqual([2, 3, 4]);
    world.player.turn(2); world.hold(2);
    for (let i = 0; i < 8 && world.map.id === 2; i++) { world.update(0.05); await settle(); }
    world.hold(0);
    for (let i = 0; i < 40; i++) { world.update(0.05); await settle(); }
    expect([world.map.id, world.player.x, world.player.y]).toEqual([1, 5, 2]);
    expect(world.notes).toEqual([]);
  });

  it("picks up an item once and then is gone", async () => {
    const event = makeEvent({ kind: "item", item: "POTION", quantity: 1, hidden: false, counts: 0 }, project);
    expect(event.pages[0].graphic.character_name).toBe("Object ball");
    const { world, talk } = await play([field(1, [placed(event, 1, 3, 2)])], 3, 3, 8);
    world.act(); expect(await talk()).not.toEqual([]);
    world.act(); expect(await talk()).toEqual([]);
  });

  it("heals only after a yes, and gives a Pokémon once", async () => {
    const nurse = makeEvent({ kind: "nurse", ...person }, project);
    const gift = makeEvent({ kind: "gift", ...person, species: "EEVEE", level: 5, text: "Want an Eevee?", after: "" }, project);
    const { world, talk } = await play([field(1, [placed(nurse, 1, 3, 2), placed(gift, 2, 2, 3)])], 3, 3, 8);
    world.act(); expect((await talk()).at(-1)).toBe("We hope to see you again!");
    world.player.turn(4); world.act(); expect((await talk())[0]).toContain("Want an Eevee?");
    world.act(); expect(await talk()).toEqual([]);
  });
});

describe("ready-made event details", () => {
  it("writes battles and healing the way older games need", () => {
    const old = { ...project, oldScripts: true };
    const text = (plan: MakerPlan) => JSON.stringify(makeEvent(plan, old));
    expect(text({ kind: "pokemon", ...person, species: "MEW", level: 9, text: "Mew!" })).toContain("pbWildBattle(:MEW, 9)");
    expect(text({ kind: "nurse", ...person })).toContain("$Trainer.heal_party");
    expect(usesOldScripts(["def pbTrainerBattle(a)\nend"])).toBe(true);
    expect(usesOldScripts(["def pbTrainerBattle(a)\nend", "class TrainerBattle\nend"])).toBe(false);
    expect(usesOldScripts(["# loads scripts from a folder"])).toBe(false);
  });

  it("lists a shop's goods as one script, and closes every page", () => {
    const shop = makeEvent({ kind: "shop", ...person, items: ["POTION", "ANTIDOTE"] }, project);
    expect(shop.pages[0].list.map(({ code, parameters }) => [code, parameters[0]])).toEqual(
      [[355, "pbPokemonMart(["], [655, "  :POTION,"], [655, "  :ANTIDOTE"], [655, "])"], [0, undefined]]);
  });

  it("wraps long messages without losing or cutting words", () => {
    const text = "Technology is incredible! You can now store and recall items and Pokémon as data via PC.";
    expect(wrap(text).join(" ")).toBe(text);
    expect(Math.max(...wrap(text).map((line) => line.length))).toBeLessThanOrEqual(46);
  });

  it("says what is missing", () => {
    expect(whyNot({ kind: "sign", text: " " })).toBe("Write what it says");
    expect(whyNot({ kind: "item", item: "", quantity: 1, hidden: false, counts: 0 })).toBe("Choose the item");
    expect(whyNot({ kind: "pc" })).toBeNull();
  });
});
