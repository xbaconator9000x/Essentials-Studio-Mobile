import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EventCommand, RpgEvent } from "../src/types";
import { findMentions, planRename } from "../src/services/pbsReferences";
import { checkProject, scriptMentions, scriptTrainers } from "../src/services/projectCheck";
import type { ProjectScan } from "../src/services/projectScan";
import { describeTarget, searchId, searchText, searchUses } from "../src/services/projectSearch";
import { renameRecord } from "../src/services/renameRecord";

const disk = vi.hoisted(() => ({ files: {} as Record<string, string>, assets: [] as string[], failOn: "" }));
vi.mock("../src/services/tauriApi", () => ({
  listPbsFiles: async () => Object.keys(disk.files).sort(),
  readRawPbsFile: async (_: string, name: string) => disk.files[name] ?? "",
  writeRawPbsFile: async (_: string, name: string, text: string) => {
    if (name === disk.failOn && text.includes("NEWMON")) throw new Error("disk full");
    disk.files[name] = text;
  },
  renameRecordAssets: async (_: string, kind: string, from: string, to: string) => {
    disk.assets.push(`${kind} ${from}>${to}`);
    return [];
  },
}));

const FILES: Record<string, string> = {
  "types.txt": "[GRASS]\nName = Grass\nResistances = GRASS\n",
  "abilities.txt": "[GRASS]\nName = Same name as a type\n",
  "moves.txt": "[CUT]\nType = GRASS\n",
  "items.txt": "[ORB]\nName = Orb\nPocket = 1\n[TM01]\nMove = CUT\n",
  "trainer_types.txt": "[CAMPER]\nName = Camper\n",
  "pokemon.txt": "[SPROUT] # SPROUT here stays\nTypes = GRASS\nAbilities = GRASS\nMoves = 1,CUT,5 , CUT\nEvolutions = VINE,Item,ORB,VINE,HasInParty,SPROUT\nPokedex = SPROUT text\n[VINE]\nTypes = GRASS\n",
  "pokemon_forms.txt": "[SPROUT,1]\nMegaStone = ORB\n",
  "trainers.txt": "[CAMPER,Ned]\nItems = ORB\nPokemon = SPROUT_1,10\n    Name = SPROUT\n    Moves = CUT,\n",
  "encounters.txt": "[001]\nLand,21\n    100,SPROUT,5\n",
  "regional_dexes.txt": "[0]\nSPROUT,VINE\n",
  "my_tower.txt": "SPROUT;ORB;HARDY;HP,ATK;CUT,,,\n",
};
const pbs = () => Object.entries(FILES).map(([filename, text]) => ({ filename, text }));

const command = (code: number, ...parameters: unknown[]): EventCommand => ({ code, indent: 0, parameters });
const event = (id: number, name: string, list: EventCommand[], graphic = ""): RpgEvent => ({
  id, name, x: 0, y: 0,
  pages: [{ condition: { switch1_valid: false, switch2_valid: false, variable_valid: false }, graphic: { character_name: graphic }, list }],
} as unknown as RpgEvent);
const scanOf = (...events: RpgEvent[]): ProjectScan => ({
  maps: [{ id: 1, name: "Town", width: 20, height: 15, events }],
  commonEvents: [{ __class: "RPG::CommonEvent", id: 3, name: "Heal", trigger: 1, switch_id: 7, list: [command(121, 5, 9, 0)] }],
  scripts: [{ id: 1, title: "Main", source: "x = 1\npbGet(4) if $game_switches[7]\nSTARTER = :SPROUT" }],
  problems: [],
});
const MAPS = { 1: { name: "Town" } } as never;

describe("mentions of records", () => {
  it("knows the kind of each ID, even when two kinds share a name", () => {
    const kinds = findMentions(pbs()).filter(({ id, defines }) => id === "GRASS" && !defines).map(({ key, kind }) => `${key} ${kind}`);
    expect(kinds.sort()).toEqual(["Abilities ability", "Resistances type", "Type type", "Types type", "Types type"]);
  });

  it("renames every mention and nothing that only looks like one", () => {
    const { writes, mentions } = planRename(pbs(), "species", "SPROUT", "NEWMON");
    const text = Object.fromEntries(writes.map((file) => [file.filename, file.text]));
    expect(text["pokemon.txt"]).toBe(FILES["pokemon.txt"].replace("[SPROUT]", "[NEWMON]").replace("HasInParty,SPROUT", "HasInParty,NEWMON"));
    expect(text["pokemon_forms.txt"]).toContain("[NEWMON,1]");
    expect(text["trainers.txt"]).toBe(FILES["trainers.txt"].replace("SPROUT_1", "NEWMON_1"));
    expect(text["encounters.txt"]).toContain("100,NEWMON,5");
    expect(text["regional_dexes.txt"]).toContain("NEWMON,VINE");
    expect(text["my_tower.txt"]).toMatch(/^NEWMON;ORB/);
    expect(mentions).toHaveLength(7);
  });

  it("rejects IDs that are taken or not valid", () => {
    expect(() => planRename(pbs(), "species", "SPROUT", "VINE")).toThrow(/already used/);
    expect(() => planRename(pbs(), "species", "SPROUT", "1UP")).toThrow(/can't start with a number/);
    expect(() => planRename(pbs(), "species", "SPROUT", "A,B")).toThrow(/can only use/);
    expect(planRename(pbs(), "type", "GRASS", "CUT").writes.length).toBeGreaterThan(0);
  });
});

describe("renaming on disk", () => {
  beforeEach(() => { disk.files = { ...FILES }; disk.assets = []; disk.failOn = ""; });

  it("renames files named after the record too", async () => {
    await renameRecord("", "species", "SPROUT", "NEWMON");
    expect(disk.assets).toEqual(["species SPROUT>NEWMON"]);
    expect(disk.files["encounters.txt"]).toContain("NEWMON");
  });

  it("puts everything back if one file fails", async () => {
    disk.failOn = "regional_dexes.txt";
    await expect(renameRecord("", "species", "SPROUT", "NEWMON")).rejects.toThrow(/disk full.*Nothing was changed/);
    expect(disk.files).toEqual(FILES);
    expect(disk.assets).toEqual(["species SPROUT>NEWMON", "species NEWMON>SPROUT"]);
  });
});

describe("searching", () => {
  const scan = scanOf(event(1, "Guide", [
    command(101, "Take this shiny"), command(401, "orb with you. \\v[4]"),
    command(111, 0, 7, 0), command(122, 1, 4, 0, 0, 5), command(117, 3), command(201, 0, 1, 2, 3, 0, 0),
    command(355, "pbAddPokemon("), command(655, ":SPROUT, 5)"),
  ]));

  it("finds a phrase split over two lines of dialogue", () => {
    const [found] = searchText(scan, [], "shiny orb");
    expect(describeTarget(found.target)).toBe("Town (map 1) › Guide");
    expect(found.target).toMatchObject({ page: 0, command: 0 });
    expect(searchText(scan, pbs(), "my_tower")).toEqual([]);
    expect(searchText(scan, pbs(), "orb").some(({ target }) => target.type === "pbs" && target.section === "CAMPER,Ned")).toBe(true);
  });

  it("finds each way a switch, variable, common event or map is used", () => {
    const uses = (...args: Parameters<typeof searchUses>) => searchUses(...args).map(({ what }) => what);
    expect(uses(scan, "switch", 7)).toEqual(["Starts this common event", "Checked by a condition", "Turned on", "Line 2"]);
    expect(uses(scan, "switch", 4)).toEqual([]);
    expect(uses(scan, "variable", 4)).toEqual(["Changed", "Shown in dialogue", "Line 2"]);
    expect(uses(scan, "common", 3)).toEqual(["Called"]);
    expect(uses(scan, "map", 1)).toEqual(["Transfers to 2, 3"]);
  });

  it("finds code that names a record", () => {
    expect(searchId(scan, "SPROUT").map(({ target }) => target.type)).toEqual(["event", "script"]);
    expect(searchId(scan, "SPRO")).toEqual([]);
  });
});

describe("checking a project", () => {
  const titles = (scan: ProjectScan, files = pbs()) =>
    checkProject(scan, files, MAPS, ["hero.png"]).map(({ severity, title }) => `${severity}: ${title}`);

  it("is quiet about a good project", () => {
    expect(titles(scanOf(event(1, "Ned", [
      command(355, 'TrainerBattle.start(:CAMPER, "Ned")'), command(355, "pbReceiveItem(:ORB) # not :MISSING"),
      command(201, 0, 1, 19, 14, 0, 0), command(117, 3), command(355, "WildBattle.start(:SPROUT_1, 5)"),
    ], "Hero")))).toEqual([]);
  });

  it("reports broken links in events", () => {
    expect(titles(scanOf(event(1, "Ned", [
      command(355, "TrainerBattle.start(:CAMPER,"), command(655, '"Ned", 2)'), command(111, 12, "pbItemBall(:GONE)"),
      command(201, 0, 1, 20, 0, 0, 0), command(201, 0, 8, 0, 0, 0, 0), command(201, 1, 8, 9, 10, 0, 0), command(117, 4),
    ], "ghost")))).toEqual([
      "error: Transfer to 20, 0, outside Town (map 1)", "error: Transfer to map 8, which does not exist",
      "error: Common event 4 is called but does not exist",
      'error: No trainer CAMPER "Ned" version 2 in trainers.txt', "error: Unknown item GONE",
      "warning: Missing character graphic ghost",
    ]);
  });

  it("reports broken links in game data, grouped by what is missing", () => {
    const files = pbs().map((file) => (file.filename === "trainers.txt"
      ? { ...file, text: "[CAMPER,Ned]\nItems = NOPE,NOPE\nPokemon = VINE,3\n[CAMPER,Ted]\nItems = NOPE\n[CAMPER,Ned]\nPokemon = VINE,3\n" }
      : file.filename === "encounters.txt" ? { ...file, text: "[9]\nLand\n    1,VINE,5\n" } : file));
    const found = checkProject(scanOf(), files, MAPS, null);
    expect(found.map(({ title, targets }) => `${title}: ${targets.length}`)).toEqual([
      "Unknown item NOPE: 2", "Trainer CAMPER,Ted has no Pokémon: 1",
      "[CAMPER,Ned] appears twice in trainers.txt: 1", "Encounters for maps that do not exist: 1",
    ]);
  });

  it("reads calls the way Essentials scripts write them", () => {
    expect(scriptMentions("WildBattle.start(:A, 5, :B, 6)\npbPokemonMart([:X, :Y])\n$bag.remove(:Z)").map(({ kind, id }) => `${kind} ${id}`))
      .toEqual(["species A", "item Z", "item X", "item Y", "species B"]);
    expect(scriptTrainers('TrainerBattle.start(:A, "Al", 1, :B, "Bo")')).toEqual([
      { type: "A", name: "Al", version: 1 }, { type: "B", name: "Bo", version: 0 },
    ]);
  });
});
