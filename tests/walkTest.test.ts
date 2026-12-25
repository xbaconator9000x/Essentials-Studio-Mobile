import { describe, expect, it } from "vitest";
import type { EventCommand, EventPage, RpgEvent } from "../src/types";
import { WalkWorld, type Direction, type WalkMap, type WalkSetup } from "../src/services/walkTest/world";
import { parseConnections } from "../src/services/mapConnections";

// Tiles: . floor, # wall, ~ water, v ledge, i ice, > floor that cannot be left to the right, r roof over the player, c counter
const TILE: Record<string, number> = { ".": 384, "#": 385, "~": 386, v: 387, i: 388, ">": 389, r: 390, c: 391 };
const passages: number[] = [], priorities: number[] = [], terrainTags: number[] = [];
passages[384] = 0; passages[385] = 15; passages[386] = 15; passages[387] = 7; passages[388] = 0; passages[389] = 4; passages[390] = 15; passages[391] = 0x8f;
priorities[390] = 1; terrainTags[386] = 7; terrainTags[387] = 1; terrainTags[388] = 12;

function map(id: number, rows: string[], events: RpgEvent[] = [], over: string[] = []): WalkMap {
  const width = rows[0].length, height = rows.length, size = width * height;
  const tiles = Array<number>(size * 3).fill(0);
  rows.forEach((row, y) => [...row].forEach((c, x) => { tiles[y * width + x] = TILE[c]; }));
  over.forEach((row, y) => [...row].forEach((c, x) => { if (c !== " ") tiles[size + y * width + x] = TILE[c]; }));
  return { id, name: `Map ${id}`, width, height, tiles, passages, priorities, terrainTags, events };
}
const cmd = (code: number, parameters: unknown[] = [], indent = 0): EventCommand => ({ code, indent, parameters });
const page = (list: EventCommand[], more: Omit<Partial<EventPage>, "condition" | "graphic"> & { condition?: Partial<EventPage["condition"]>; sprite?: string; facing?: number } = {}): EventPage => {
  const { condition, sprite = "", facing = 2, ...rest } = more;
  return {
    condition: { switch1_valid: false, switch2_valid: false, variable_valid: false, self_switch_valid: false, switch1_id: 1, switch2_id: 1, variable_id: 1, variable_value: 0, self_switch_ch: "A", ...condition },
    graphic: { tile_id: 0, character_name: sprite, character_hue: 0, direction: facing, pattern: 0, opacity: 255, blend_type: 0 },
    move_type: 0, move_speed: 3, move_frequency: 3, move_route: { repeat: true, skippable: false, list: [{ code: 0, parameters: [] }] },
    walk_anime: true, step_anime: false, direction_fix: false, through: false, always_on_top: false, trigger: 0, list: [...list, cmd(0)], ...rest,
  };
};
const event = (id: number, x: number, y: number, pages: EventPage[], name = `EV${id}`): RpgEvent => ({ id, name, x, y, pages });
const text = (words: string, indent = 0) => cmd(101, [words], indent);

async function start(maps: WalkMap[], x: number, y: number, setup: Partial<WalkSetup> = {}) {
  const world = new WalkWorld({ loadMap: async (id) => maps.find((one) => one.id === id) ?? null, random: () => 0.5, playerSprite: "hero", ...setup });
  await world.enter(maps[0].id, x, y);
  await settle();
  const run = async (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { world.update(0.05); await settle(); } };
  /** Hold a direction long enough for some tiles, then let go. */
  const go = async (direction: Direction, tiles = 1) => {
    world.player.turn(direction);
    world.hold(direction);
    await run(0.25 * tiles - 0.1);
    world.hold(0);
    await run(0.4);
  };
  return { world, run, go, at: () => [world.player.x, world.player.y] };
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const said = (world: WalkWorld) => (world.ui as { text: string } | null)?.text;

describe("walking", () => {
  it("stops at walls, map edges and one-way sides, and passes under roofs", async () => {
    const { go, at } = await start([map(1, ["...#", ".>..", "...."], [], ["    ", "    ", " r  "])], 0, 0);
    await go(6, 3); expect(at()).toEqual([2, 0]);
    await go(8); expect(at()).toEqual([2, 0]);
    await go(2); await go(4); expect(at()).toEqual([2, 1]);
    await go(8); await go(4, 2); await go(2); await go(6, 2); expect(at()).toEqual([1, 1]);
    await go(2); expect(at()).toEqual([1, 1]);
  });

  it("turns on the spot for a tap", async () => {
    const { world, run, at } = await start([map(1, ["...", "...", "..."])], 1, 1);
    world.hold(4); await run(0.05); world.hold(0); await run(0.3);
    expect([at(), world.player.direction]).toEqual([[1, 1], 4]);
  });

  it("jumps down ledges but not up them", async () => {
    const { go, at } = await start([map(1, [".", "v", "."])], 0, 0);
    await go(2); expect(at()).toEqual([0, 2]);
    await go(8); expect(at()).toEqual([0, 2]);
  });

  it("slides over ice until something is in the way", async () => {
    const { go, run, at } = await start([map(1, [".iiii#"])], 0, 0);
    await go(6); await run(2); expect(at()).toEqual([4, 0]);
  });

  it("surfs after asking, and comes ashore", async () => {
    const { world, go, run, at } = await start([map(1, [".~~."])], 0, 0);
    await go(6); expect(at()).toEqual([0, 0]);
    world.act(); expect(said(world)).toContain("Surf");
    world.answer(0); await run(0.5); expect(at()).toEqual([1, 0]);
    await go(6, 2); await run(0.5); await go(6); expect([at(), world.surfing]).toEqual([[3, 0], false]);
  });

  it("moves through choices with the direction pad and picks with A", async () => {
    const choice = page([cmd(102, [["Yes", "No"], 0]), cmd(402, [0, "Yes"]), cmd(121, [1, 1, 0], 1), cmd(0, [], 1), cmd(402, [1, "No"]), cmd(121, [2, 2, 0], 1), cmd(0, [], 1), cmd(404)], { sprite: "npc" });
    const { world, run } = await start([map(1, ["..."], [event(1, 1, 0, [choice])])], 0, 0);
    world.player.turn(6); world.act(); await run(0.1);
    expect([world.ui?.kind, world.picked]).toEqual(["choice", 0]);
    const press = (direction: Direction) => { world.hold(direction); world.hold(direction); world.hold(0); };
    press(8); expect(world.picked).toBe(1);
    press(2); press(2); expect(world.picked).toBe(1);
    world.act(); await run(0.1);
    expect([world.switches.get(1) ?? false, world.switches.get(2), world.ui]).toEqual([false, true, null]);
  });

  it("walks between connected maps", async () => {
    const maps = [map(1, ["...", "...", "..."]), map(2, ["....", "...."])];
    const { world, go, at } = await start(maps, 2, 0, { connections: parseConnections("1,E,0,2,W,1") });
    await go(6); expect([world.map.id, at()]).toEqual([2, [0, 1]]);
    await go(4); expect([world.map.id, at()]).toEqual([1, [2, 0]]);
    expect(world.neighbours).toHaveLength(1);
  });

  it("goes through anything when asked to", async () => {
    const { world, go, at } = await start([map(1, [".#."])], 0, 0);
    world.ghost = true;
    await go(6, 2); expect(at()).toEqual([2, 0]);
  });
});

describe("events", () => {
  it("talks to people, who turn to face the player, and over counters", async () => {
    const people = [event(1, 2, 0, [page([text("Hello \\PN!"), cmd(401, ["Nice day."])], { sprite: "npc" })])];
    const { world, go, run, at } = await start([map(1, ["...", "..."], people)], 0, 0);
    await go(6, 2); expect(at()).toEqual([1, 0]);
    world.act(); await run(0.1);
    expect(said(world)).toBe("Hello Player! Nice day.");
    expect(world.eventActor(1)!.direction).toBe(4);
    world.answer(); await run(0.1); expect(world.ui).toBeNull();
    const shop = await start([map(1, [".c."], [event(1, 2, 0, [page([text("Welcome")], { sprite: "npc" })])])], 0, 0);
    shop.world.player.turn(6); shop.world.act(); await shop.run(0.1);
    expect(said(shop.world)).toBe("Welcome");
  });

  it("follows choices, and choices joined together", async () => {
    const block = (options: string[], cancel: number, base: string) => [
      cmd(102, [options, cancel]),
      ...options.flatMap((_, i) => [cmd(402, [i, options[i]]), text(`${base}${i}`, 1), cmd(0, [], 1)]),
      ...(cancel === 5 ? [cmd(403), text(`${base}cancel`, 1), cmd(0, [], 1)] : []), cmd(404),
    ];
    const list = [text("Pick"), ...block(["a", "b", "c", "d"], 0, "first"), ...block(["e", "f"], 5, "second"), text("done")];
    for (const [answer, expected] of [[1, "first1"], [5, "second1"], [6, "secondcancel"]] as const) {
      const { world, run } = await start([map(1, [".."], [event(1, 1, 0, [page(list, { sprite: "npc" })])])], 0, 0);
      world.player.turn(6); world.act(); await run(0.1);
      expect(world.ui).toMatchObject({ kind: "choice", text: "Pick", options: ["a", "b", "c", "d", "e", "f"], cancel: 6 });
      world.answer(answer); await run(0.1); expect(said(world)).toBe(expected);
      world.answer(); await run(0.1); expect(said(world)).toBe("done");
    }
  });

  it("branches, loops, counts and changes pages with a self switch", async () => {
    const list = [
      cmd(122, [1, 1, 0, 0, 0]),
      cmd(112), cmd(122, [1, 1, 1, 0, 1], 1), cmd(111, [1, 1, 0, 3, 1], 1), cmd(113, [], 2), cmd(0, [], 2), cmd(412, [], 1), cmd(0, [], 1), cmd(413),
      cmd(111, [0, 9, 0]), text("on", 1), cmd(0, [], 1), cmd(411), text("off \\v[1]", 1), cmd(0, [], 1), cmd(412),
      cmd(123, ["A", 0]),
    ];
    const people = [event(1, 1, 0, [page(list, { sprite: "npc" }), page([text("again")], { sprite: "npc", condition: { self_switch_valid: true } })])];
    const { world, run } = await start([map(1, [".."], people)], 0, 0);
    world.player.turn(6); world.act(); await run(0.1);
    expect(said(world)).toBe("off 3");
    world.answer(); await run(0.2); world.act(); await run(0.1);
    expect(said(world)).toBe("again");
  });

  it("goes through doors and reports one that leads nowhere", async () => {
    const door = (to: number) => page([cmd(209, [-1, { repeat: false, skippable: true, list: [{ code: 37, parameters: [] }, { code: 4, parameters: [] }, { code: 38, parameters: [] }, { code: 0, parameters: [] }] }]), cmd(210), cmd(201, [0, to, 1, 1, 8, 1]), text("Inside")], { sprite: "door", trigger: 1 });
    const inside = map(2, ["...", "...", "..."]);
    const { world, go, run, at } = await start([map(1, ["#.#", "..."], [event(1, 1, 0, [door(2)])]), inside], 1, 1);
    await go(8); await run(1);
    expect([world.map.id, at(), said(world)]).toEqual([2, [1, 1], "Inside"]);
    const lost = await start([map(1, ["#.#", "..."], [event(1, 1, 0, [door(77)])])], 1, 1);
    await lost.go(8); await lost.run(1);
    expect(lost.world.map.id).toBe(1);
    expect(lost.world.notes).toMatchObject([{ problem: true, eventId: 1, text: "Sends the player to map 77, which does not exist." }]);
  });

  it("has trainers notice, walk up and battle, once", async () => {
    const list = [cmd(355, ["pbTrainerIntro(:YOUNGSTER)"]), cmd(355, ["pbNoticePlayer(get_self)"]), text("Fight!"),
      cmd(111, [12, "TrainerBattle.start(:YOUNGSTER, \"Ben\")"]), cmd(123, ["A", 0], 1), cmd(0, [], 1), cmd(412), cmd(355, ["pbTrainerEnd"])];
    const trainer = event(1, 0, 0, [page(list, { sprite: "boy", facing: 6, trigger: 2 }), page([text("You won")], { sprite: "boy", condition: { self_switch_valid: true } })], "Trainer(3)");
    const { world, go, run } = await start([map(1, [".....", "....."], [trainer])], 4, 1);
    await go(8); await run(1); expect(world.runningEvent).toBeNull();
    await go(4); await run(3);
    expect(said(world)).toBe("Fight!");
    expect(world.eventActor(1)!.x).toBe(2);
    world.answer(); await run(0.1);
    expect(world.ui).toMatchObject({ text: "Battle: Youngster Ben", options: ["Win", "Lose"] });
    world.answer(0); await run(0.2);
    expect(world.getSelfSwitch(1, 1, "A")).toBe(true);
    world.player.turn(4); world.act(); await run(0.1); expect(said(world)).toBe("You won");
    expect(world.notes).toEqual([]);
  });

  it("asks about conditions it cannot run, and notes scripts it skipped", async () => {
    const list = [cmd(355, ["$scene.something_new"]), cmd(655, ["$game_switches[4] = true"]), cmd(111, [12, "my_own_check?"]), text("yes", 1), cmd(0, [], 1), cmd(411), text("no", 1), cmd(0, [], 1), cmd(412)];
    const { world, run } = await start([map(1, [".."], [event(1, 1, 0, [page(list, { sprite: "npc" })])])], 0, 0);
    world.player.turn(6); world.act(); await run(0.1);
    expect(said(world)).toContain("my_own_check?");
    world.answer(1); await run(0.1);
    expect([said(world), world.getSwitch(4)]).toEqual(["no", true]);
    expect(world.notes).toMatchObject([{ problem: false, text: "Skipped a script: $scene.something_new" }]);
  });

  it("runs parallel and common events, and spots an autorun that never ends", async () => {
    const people = [event(1, 0, 0, [page([cmd(122, [2, 2, 1, 0, 1]), cmd(106, [4])], { trigger: 4 })]), event(2, 2, 0, [page([cmd(106, [1])], { trigger: 3, condition: { switch1_valid: true, switch1_id: 5 } })], "Stuck")];
    const commonEvents = [null, { id: 1, name: "Clock", trigger: 2, switch_id: 7, list: [cmd(122, [3, 3, 0, 0, 8]), cmd(106, [20]), cmd(0)] }];
    const { world, run, go, at } = await start([map(1, ["...."], people)], 3, 0, { commonEvents });
    await run(1); expect(world.numberOf(2)).toBeGreaterThan(3); expect(world.numberOf(3)).toBe(0);
    world.setSwitch(7, true); await run(0.1); expect(world.numberOf(3)).toBe(8);
    world.setSwitch(5, true); await run(4);
    expect(world.notes).toMatchObject([{ problem: true, eventId: 2 }]);
    await go(4); expect(at()).toEqual([3, 0]);
    world.stopEvent(); await go(4); expect(at()).toEqual([2, 0]);
  });

  it("says when someone is told to walk into a wall for ever", async () => {
    const route = { repeat: false, skippable: false, list: [{ code: 3, parameters: [] }, { code: 0, parameters: [] }] };
    const { world, run } = await start([map(1, ["..#"], [event(1, 1, 0, [page([cmd(209, [0, route]), cmd(210), text("never")], { sprite: "npc" })])])], 0, 0);
    world.player.turn(6); world.act(); await run(5);
    expect(world.ui).toBeNull();
    expect(world.notes[0]).toMatchObject({ problem: true, eventId: 1 });
  });

  it("meets wild Pokémon in grass, and not when they are turned off", async () => {
    const grass = map(1, ["......"]);
    grass.terrainTags = Object.assign([], { 384: 2 });
    const encounters = new Map([[1, [{ type: "Land", density: 100, slots: [{ probability: 100, species: "PIDGEY_1", minLevel: 3, maxLevel: 3 }] }]]]);
    const { world, go } = await start([grass], 0, 0, { encounters, random: () => 0, hour: () => 12 });
    world.wild = false; await go(6); expect(world.ui).toBeNull();
    world.wild = true; await go(6);
    expect(world.ui).toEqual({ kind: "message", text: "A wild Pidgey appeared! Level 3.", picture: "Pokemon/Front/PIDGEY_1" });
    world.answer(); await go(4); expect(world.ui).not.toBeNull();
  });

  it("starts a map's music, and plays what events ask for", async () => {
    const heard: unknown[][] = [];
    const music = { play: (...what: unknown[]) => heard.push(what), fade: (...what: unknown[]) => heard.push(["fade", ...what]), playing: () => ({ name: "Town", volume: 100, pitch: 100 }) };
    const file = (name: string) => ({ __class: "RPG::AudioFile", name, volume: 80, pitch: 100 });
    const jukebox = page([cmd(247), cmd(241, [file("Battle")]), cmd(250, [file("Ding")]), cmd(242, [2]), cmd(248)], { sprite: "npc" });
    const town = { ...map(1, ["..."], [event(1, 1, 0, [jukebox])]), bgm: { name: "Town", volume: 100, pitch: 100 } };
    const { world, run } = await start([town], 0, 0, { music });
    world.player.turn(6); world.act(); await run(0.3);
    expect(heard.map(([kind, what]) => [kind, (what as { name?: string })?.name ?? what])).toEqual(
      [["bgm", "Town"], ["bgm", "Battle"], ["se", "Ding"], ["fade", "bgm"], ["bgm", "Town"], ["bgs", "Town"]]);
  });
});
