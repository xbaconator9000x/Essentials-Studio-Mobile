import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadEncounters, loadItems, loadMapMeta, loadMetadata, loadMoves, loadPokemon, loadTrainers } from "../src/services/pbsUnified";
import {
  saveEncounters, saveItems, saveMapMeta, saveMetadata, saveMoves, savePokemon, saveTrainerTypes, saveTrainers,
} from "../src/services/pbsDistributor";
import { mergeConnections, parseConnections } from "../src/services/mapConnections";

const files = vi.hoisted(() => ({ current: {} as Record<string, string>, writes: [] as string[] }));
vi.mock("../src/services/tauriApi", () => ({
  listPbsFiles: async () => Object.keys(files.current).sort(),
  readRawPbsFile: async (_: string, name: string) => files.current[name] ?? "",
  writeRawPbsFile: async (_: string, name: string, text: string) => {
    files.writes.push(name);
    files.current[name] = text;
  },
}));

const SEP = "#-------------------------------";
const POKEMON = `\ufeff# Invented species for tests
${SEP}
[SPROUTLE]
Name = Sproutle
Types = GRASS
BaseStats = 40,41,42,43,44,45
GenderRatio = FemaleOneEighth
GrowthRate = Parabolic
BaseExp = 61
CatchRate = 45
Happiness = 50
Abilities = OVERGROW
Moves = 1,TACKLE,5,GROWL
HatchSteps = 5120
Height = 1.0
Weight = 6.90   # keep me
Color = Green
Shape = Quadruped
CustomField = a = b
Evolutions = THICKLE,Trade,,BRAMBLE,Level,30
${SEP}
[THICKLE]
Name = Thickle
Types = GRASS
BaseStats = 60,61,62,63,64,65
HatchSteps = 5120
`;
const FORMS = `[SPROUTLE,2]
FormName = Winter
Pokedex = Colder.
${SEP}
[SPROUTLE,5]
Types = ICE
`;
const METRICS = `[SPROUTLE]
BackSprite = 1,2
FrontSprite = 3,4
FrontSpriteAltitude = 7
ShadowX = 0
ShadowSize = 2
${SEP}
[SPROUTLE,2]
BackSprite = 9,9
FrontSprite = 9,9
`;
const TRAINERS = `[CAMPER,Ned]
LoseText = Oh well!
Pokemon = SPROUTLE,10
Pokemon = THICKLE,11
    Moves = CUT
    Item = BERRY
    IV = 20
    Shiny = yes
${SEP}
[CAMPER,Ned,1]
LoseText = Again?
Pokemon = THICKLE,30
`;
const ENCOUNTERS = `${SEP}
[002] # Meadow
Land,21
    60,SPROUTLE,10,12
    40,THICKLE,11
CaveDay,5
    100,THICKLE,9
${SEP}
[002,1] # Meadow at night
Land,7
    100,THICKLE,9
`;
const MAPS = `[001]   # Intro
Name = Intro
MapSize = 2,011
${SEP}
[002]   # Meadow
Name = Meadow
MapPosition = 1,13,12
Outdoor = true
SafariMap = true
BattleBack = field
`;

const lines = (text: string) => text.split(/\r?\n/);
/** Lines that differ between the original and saved file. */
function changes(name: string, before: string) {
  const old = lines(before);
  const now = lines(files.current[name]);
  return { gone: old.filter((line) => !now.includes(line)), added: now.filter((line) => !old.includes(line)) };
}

beforeEach(() => {
  files.writes = [];
  files.current = {
    "pokemon.txt": POKEMON, "pokemon_forms.txt": FORMS, "pokemon_metrics.txt": METRICS,
    "trainers.txt": TRAINERS, "encounters.txt": ENCOUNTERS, "map_metadata.txt": MAPS,
    "trainer_types.txt": "[CAMPER]\nName = Camper\nBaseMoney = 16\n",
    "items.txt": "[BERRY]\nName = Berry\nPocket = Berries\nPrice = 20\nPortionName = bite\n",
    "metadata.txt": `[0]\nStartMoney = 3000\nHome = 3,7,5,8\n${SEP}\n[2]\nTrainerType = CAMPER\nWalkCharset = hiker\n`,
    "moves.txt": "[CUT]\nName = Cut\nType = NORMAL\nCategory = Physical\nPower = 50\nAccuracy = 95\nTotalPP = 30\nTarget = NearOther\nFunctionCode = None\nDescription = Snip.\n",
  };
});

describe("saving without edits", () => {
  it("writes nothing at all", async () => {
    await savePokemon("", await loadPokemon(""));
    const { trainers, trainerTypes } = await loadTrainers("");
    await saveTrainers("", trainers);
    await saveTrainerTypes("", trainerTypes);
    await saveEncounters("", await loadEncounters("", new Map()));
    await saveMapMeta("", await loadMapMeta("", new Map()));
    await saveMetadata("", await loadMetadata(""));
    await saveItems("", await loadItems(""));
    await saveMoves("", await loadMoves(""));
    expect(files.writes).toEqual([]);
  });
});

describe("Pokémon", () => {
  it("reads current field names and evolutions with a blank detail", async () => {
    const [mon] = await loadPokemon("");
    expect(mon).toMatchObject({ genderRatio: "FemaleOneEighth", expYield: 61, hatchSteps: 5120 });
    expect(mon.evolutions).toEqual([
      { species: "THICKLE", method: "Trade", parameter: "" },
      { species: "BRAMBLE", method: "Level", parameter: "30" },
    ]);
  });

  it("changes only the edited lines and keeps comments", async () => {
    const mons = await loadPokemon("");
    mons[0].genderRatio = "Genderless";
    mons[0].weight = 7;
    await savePokemon("", mons);
    expect(changes("pokemon.txt", POKEMON)).toEqual({
      gone: ["GenderRatio = FemaleOneEighth", "Weight = 6.90   # keep me"],
      added: ["GenderRatio = Genderless", "Weight = 7.0   # keep me"],
    });
    expect(files.writes).toEqual(["pokemon.txt"]);
  });

  it("uses the field name a section already has", async () => {
    files.current["pokemon.txt"] = POKEMON.replace("GenderRatio", "GenderRate");
    const mons = await loadPokemon("");
    mons[0].genderRatio = "Genderless";
    await savePokemon("", mons);
    expect(files.current["pokemon.txt"]).toContain("GenderRate = Genderless");
    expect(files.current["pokemon.txt"]).not.toContain("GenderRatio");
  });

  it("writes one Evolution line each when the file does", async () => {
    files.current["pokemon.txt"] = POKEMON.replace(/Evolutions = .*/, "Evolution = THICKLE,Trade\nEvolution = BRAMBLE,Level,30");
    const mons = await loadPokemon("");
    mons[0].evolutions[1].parameter = "32";
    mons[1].evolutions.push({ species: "BRAMBLE", method: "Item", parameter: "BERRY" });
    await savePokemon("", mons);
    const text = files.current["pokemon.txt"];
    expect(text).toContain("Evolution = THICKLE,Trade\nEvolution = BRAMBLE,Level,32");
    expect(text).toContain("HatchSteps = 5120\nEvolution = BRAMBLE,Item,BERRY");
    expect(text).not.toContain("Evolutions");
  });

  it("keeps form numbers and never gives a form types it did not have", async () => {
    const mons = await loadPokemon("");
    expect(mons[0].forms.map((form) => form.formNumber)).toEqual([2, 5]);
    mons[0].forms[0].formName = "Snow";
    await savePokemon("", mons);
    expect(changes("pokemon_forms.txt", FORMS)).toEqual({ gone: ["FormName = Winter"], added: ["FormName = Snow"] });
  });

  it("renames a species in every file and keeps fields the editor does not show", async () => {
    const mons = await loadPokemon("");
    mons[0].id = "SEEDLET";
    await savePokemon("", mons);
    expect(files.current["pokemon.txt"]).toContain("[SEEDLET]\nName = Sproutle");
    expect(files.current["pokemon.txt"]).toContain("CustomField = a = b");
    expect(files.current["pokemon_forms.txt"]).toBe(FORMS.replaceAll("SPROUTLE", "SEEDLET"));
    expect(files.current["pokemon_metrics.txt"]).toBe(METRICS.replaceAll("SPROUTLE", "SEEDLET"));
  });

  it("deletes a species with its forms and sprite positions", async () => {
    await savePokemon("", (await loadPokemon("")).slice(1));
    expect(Object.entries(files.current).filter(([name]) => name.startsWith("pokemon"))
      .every(([, text]) => !text.includes("SPROUTLE"))).toBe(true);
    expect(files.current["pokemon.txt"]).toContain("[THICKLE]\nName = Thickle");
  });

  it("keeps Windows line endings", async () => {
    files.current["pokemon.txt"] = POKEMON.replaceAll("\n", "\r\n");
    const mons = await loadPokemon("");
    mons[1].evolutions = [{ species: "BRAMBLE", method: "Level", parameter: "9" }];
    await savePokemon("", mons);
    expect(files.current["pokemon.txt"]).toContain("HatchSteps = 5120\r\nEvolutions = BRAMBLE,Level,9\r\n");
    expect(files.current["pokemon.txt"].replaceAll("\r\n", "")).not.toContain("\n");
  });

  it("refuses the numbered layout of older versions", async () => {
    files.current["pokemon.txt"] = "[1]\nName = Sproutle\nInternalName = SPROUTLE\n";
    await expect(loadPokemon("")).rejects.toThrow(/v19 or older/);
    files.current["moves.txt"] = "1,CUT,Cut,000,50\n";
    await expect(loadMoves("")).rejects.toThrow(/v19 or older/);
  });

  it("writes no file when one of them would be wrong", async () => {
    const mons = await loadPokemon("");
    mons[0].name = "Changed";
    mons[0].forms[0].pokedex = "The #1 form";
    await expect(savePokemon("", mons)).rejects.toThrow(/contains #/);
    expect(files.writes).toEqual([]);
  });
});

describe("trainers", () => {
  it("gives a held item to the right team member", async () => {
    const { trainers } = await loadTrainers("");
    trainers[0].team[0].heldItem = "ORB";
    await saveTrainers("", trainers);
    expect(files.current["trainers.txt"]).toBe(
      TRAINERS.replace("Pokemon = SPROUTLE,10\n", "Pokemon = SPROUTLE,10\n    Item = ORB\n"));
  });

  it("removes and adds team members in place", async () => {
    const { trainers } = await loadTrainers("");
    trainers[0].team.shift();
    trainers[1].team.push({ species: "SPROUTLE", level: 31, moves: ["CUT"] });
    await saveTrainers("", trainers);
    expect(files.current["trainers.txt"]).toBe(TRAINERS.replace("Pokemon = SPROUTLE,10\n", "")
      .replace("Pokemon = THICKLE,30\n", "Pokemon = THICKLE,30\nPokemon = SPROUTLE,31\n    Moves = CUT\n"));
  });

  it("saves a new name and version in the header", async () => {
    const { trainers } = await loadTrainers("");
    trainers[1].name = "Ted";
    trainers[1].version = 2;
    await saveTrainers("", trainers);
    expect(changes("trainers.txt", TRAINERS)).toEqual({ gone: ["[CAMPER,Ned,1]"], added: ["[CAMPER,Ted,2]"] });
  });

  it("reads a single IV as every stat", async () => {
    const { trainers } = await loadTrainers("");
    expect(trainers[0].team[1].ivs).toEqual({ hp: 20, atk: 20, def: 20, spe: 20, spa: 20, spd: 20 });
  });
});

describe("encounters", () => {
  it("leaves the chance per step alone when a slot changes", async () => {
    const maps = await loadEncounters("", new Map());
    maps[0].tables[0].slots[1].species = "SPROUTLE";
    await saveEncounters("", maps);
    expect(changes("encounters.txt", ENCOUNTERS)).toEqual({ gone: ["    40,THICKLE,11"], added: ["    40,SPROUTLE,11"] });
  });

  it("edits the chance, adds a table and removes a map version", async () => {
    const maps = await loadEncounters("", new Map());
    maps[0].tables[0].density = 10;
    maps[0].tables.push({ type: "OldRod", slots: [{ probability: 100, species: "THICKLE", minLevel: 3, maxLevel: 5 }] });
    await saveEncounters("", [maps[0]]);
    expect(files.current["encounters.txt"]).toBe(ENCOUNTERS.slice(0, ENCOUNTERS.indexOf("[002,1]"))
      .replace("Land,21", "Land,10").replace("    100,THICKLE,9\n", "    100,THICKLE,9\nOldRod\n    100,THICKLE,3,5\n"));
  });

  it("will not save a row with no Pokémon", async () => {
    const maps = await loadEncounters("", new Map());
    maps[0].tables[0].slots.push({ probability: 1, species: "", minLevel: 1, maxLevel: 1 });
    await expect(saveEncounters("", maps)).rejects.toThrow(/choose a Pokémon/);
  });
});

describe("maps, metadata, items and connections", () => {
  it("keeps the region number and leading zeros in the size mask", async () => {
    const maps = await loadMapMeta("", new Map());
    maps[1].mapPosition = [4, 5];
    maps[1].safariMap = undefined;
    await saveMapMeta("", maps);
    expect(changes("map_metadata.txt", MAPS)).toEqual({
      gone: ["MapPosition = 1,13,12", "SafariMap = true"], added: ["MapPosition = 1,4,5"],
    });
  });

  it("keeps numeric directions and player numbers", async () => {
    const meta = await loadMetadata("");
    expect(meta.startingDirection).toBe("8");
    meta.playerChars[0].runCharset = "hiker_run";
    await saveMetadata("", meta);
    expect(files.current["metadata.txt"]).toContain("Home = 3,7,5,8");
    expect(files.current["metadata.txt"]).toContain("[2]\nTrainerType = CAMPER\nWalkCharset = hiker\nRunCharset = hiker_run\n");
  });

  it("keeps named pockets", async () => {
    const items = await loadItems("");
    items[0].price = 30;
    await saveItems("", items);
    expect(files.current["items.txt"]).toBe("[BERRY]\nName = Berry\nPocket = Berries\nPrice = 30\nPortionName = bite\n");
  });

  it("keeps connection comments and removes one with its own comment", () => {
    const text = `# Header\n${SEP}\n# A to B\n1,North,0,2,S,0\n# B to C\n2,E,1,3,W,0\n`;
    const all = parseConnections(text);
    expect(mergeConnections(text, all)).toBe(text);
    expect(mergeConnections(text, [{ ...all[0], offset1: 3 }]))
      .toBe(`# Header\n${SEP}\n# A to B\n1,N,3,2,S,0\n`);
  });
});

describe("extra files from packs", () => {
  const PACK = `[THICKLE]\nName = Thickle Plus\nTypes = GRASS\nHatchSteps = 1\n${SEP}\n[PACKMON]\nName = Packmon\nTypes = ICE\nNote = keep\n`;
  beforeEach(() => {
    files.current["dungeon_tilesets.txt"] = "";
    files.current["pokemon_My Pack.txt"] = PACK;
    files.current["pokemon_forms_My Pack.txt"] = "[SPROUTLE,7]\nFormName = Packed\n";
  });

  it("shows the record the game would use and saves it to its own file", async () => {
    const mons = await loadPokemon("");
    expect(mons.map((mon) => mon.name)).toEqual(["Sproutle", "Thickle Plus", "Packmon"]);
    expect(mons[0].forms.map((form) => form.formNumber)).toEqual([2, 5, 7]);
    await savePokemon("", mons);
    expect(files.writes).toEqual([]);

    mons[2].name = "Renamed";
    mons[0].forms[2].formName = "Boxed";
    await savePokemon("", mons);
    expect(files.writes).toEqual(["pokemon_My Pack.txt", "pokemon_forms_My Pack.txt"]);
    expect(files.current["pokemon_My Pack.txt"]).toBe(PACK.replace("Name = Packmon", "Name = Renamed"));
  });

  it("deletes a replaced record from both files", async () => {
    await savePokemon("", (await loadPokemon("")).filter((mon) => mon.id !== "THICKLE"));
    expect(files.current["pokemon.txt"]).not.toContain("[THICKLE]");
    expect(files.current["pokemon_My Pack.txt"]).toBe(PACK.slice(PACK.indexOf("[PACKMON]")));
  });

  it("puts new records in the main file", async () => {
    const mons = await loadPokemon("");
    mons.push({ ...structuredClone(mons[1]), id: "NEWMON", name: "Newmon", sourceFile: undefined });
    await savePokemon("", mons);
    expect(files.writes).toEqual(["pokemon.txt"]);
  });

  it("replaces and deletes encounter lists by map", async () => {
    files.current["encounters_My Pack.txt"] = "[2] # Meadow\nWater,2\n    100,PACKMON,5\n";
    const maps = await loadEncounters("", new Map());
    expect(maps.map((map) => map.tables[0].type)).toEqual(["Land", "Water"]);
    await saveEncounters("", maps);
    expect(files.writes).toEqual([]);
    await saveEncounters("", maps.slice(0, 1));
    expect(files.current["encounters.txt"]).toContain("[002,1]");
    expect(files.current["encounters.txt"]).not.toContain("[002] ");
    expect(files.current["encounters_My Pack.txt"]).not.toContain("PACKMON");
  });

  it("ignores extra files in versions that do not read them", async () => {
    delete files.current["dungeon_tilesets.txt"];
    expect((await loadPokemon("")).map((mon) => mon.name)).toEqual(["Sproutle", "Thickle"]);
  });
});

describe("older field names", () => {
  it("edits a move's power under the name the file uses", async () => {
    files.current["moves.txt"] = files.current["moves.txt"].replace("Power", "BaseDamage");
    const moves = await loadMoves("");
    expect(moves[0].power).toBe(50);
    moves[0].power = 60;
    await saveMoves("", moves);
    expect(files.current["moves.txt"]).toContain("BaseDamage = 60");
    expect(files.current["moves.txt"]).not.toContain("Power");
  });
});
