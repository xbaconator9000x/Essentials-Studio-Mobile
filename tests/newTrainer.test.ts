import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PokemonEntry, TrainerEntry, TrainerPokemon, TrainerTypeEntry, TypeEntry } from "../src/types/pbsEntityTypes";

const io = vi.hoisted(() => ({ load: vi.fn(), trainers: vi.fn(async () => {}), types: vi.fn(async () => {}), asset: vi.fn(async () => {}), point: vi.fn(async () => {}) }));
vi.mock("../src/services/pbsUnified", async (real) => ({ ...await real<object>(), loadTrainers: io.load }));
vi.mock("../src/services/pbsDistributor", () => ({ saveTrainers: io.trainers, saveTrainerTypes: io.types }));
vi.mock("../src/services/assets", () => ({ writeAsset: io.asset }));
vi.mock("../src/services/savePoints", () => ({ keepSavePoint: io.point }));
import { fitTrainer, nextTeam, saveNewTrainer, trainerProblem, type NewTrainer } from "../src/services/newTrainer";
import { effect, fears, movesFor, reward, speciesOf, teamProblem, usualMoves, type BattleData } from "../src/services/team";
import { blank } from "../src/services/pokemonArt";

const species = (id: string, type1: string, type2?: string) => ({
  id, name: id, type1, type2, abilities: ["ONE"], hiddenAbility: "TWO", tutorMoves: ["CUT", "TACKLE"], eggMoves: ["WISH"], forms: [{ formNumber: 1, formName: "Odd", type1: "WATER", moves: [{ level: 1, move: "SPLASH" }] }],
  moves: [{ level: 0, move: "BURST" }, { level: 1, move: "TACKLE" }, { level: 5, move: "GROWL" }, { level: 9, move: "EMBER" }, { level: 12, move: "TACKLE" }, { level: 30, move: "FLY" }],
} as unknown as PokemonEntry);
const type = (id: string, weaknesses: string[], resistances: string[] = [], immunities: string[] = []) => ({ id, name: id, weaknesses, resistances, immunities, isPseudoType: id === "QMARKS" } as unknown as TypeEntry);
const data: BattleData = {
  pokemon: [species("LEAF", "GRASS"), species("BIRD", "FLYING", "GRASS")], moves: [], abilities: [], items: [],
  types: [type("GRASS", ["FIRE", "ICE"], ["WATER", "GROUND"]), type("FLYING", ["ICE"], ["GRASS"], ["GROUND"]), type("FIRE", ["WATER"]), type("ICE", ["FIRE"]), type("WATER", ["GRASS"]), type("GROUND", []), type("QMARKS", [])],
};
const member = (id: string, level = 10): TrainerPokemon => ({ species: id, level, moves: [] });

describe("a team", () => {
  it("knows the last four moves of its level, each once, as the game does", () => {
    expect(usualMoves(data.pokemon[0], 9)).toEqual(["BURST", "TACKLE", "GROWL", "EMBER"]);
    expect(usualMoves(data.pokemon[0], 12)).toEqual(["BURST", "GROWL", "EMBER", "TACKLE"]);
    expect(movesFor(data.pokemon[0]).map(({ move, how }) => `${move}: ${how}`)).toEqual(["BURST: On evolving", "TACKLE: Level 1", "GROWL: Level 5", "EMBER: Level 9", "FLY: Level 30", "CUT: TM or tutor", "WISH: Egg"]);
  });
  it("takes its form into account", () => {
    expect(speciesOf(data, { species: "BIRD", form: 1 })).toMatchObject({ type1: "WATER", type2: undefined, abilities: ["ONE"] });
    expect(speciesOf(data, { species: "NONE" })).toBeNull();
  });
  it("sees what hurts most of it", () => {
    expect(effect("ICE", ["FLYING", "GRASS"], data.types)).toBe(4);
    expect(effect("GROUND", ["FLYING", "GRASS"], data.types)).toBe(0);
    expect(effect("ICE", ["GRASS", "GRASS"], data.types)).toBe(2);
    expect(fears([member("LEAF"), member("BIRD")], data)).toEqual([{ type: "FIRE", weak: 2 }, { type: "ICE", weak: 2 }]);
    expect(reward([member("LEAF", 7), member("BIRD", 12)], 20)).toBe(240);
  });
  it("is refused when the game would refuse it", () => {
    expect(teamProblem([], data)).toMatch(/at least one/);
    expect(teamProblem([member("LEAF"), member("")], data)).toBe("Choose Pokémon 2");
    expect(teamProblem([member("GONE")], data)).toMatch(/GONE/);
    expect(teamProblem([member("LEAF")], data)).toBeNull();
  });
});

describe("a new trainer", () => {
  const camper: TrainerTypeEntry = { id: "CAMPER", name: "Camper", gender: "Male", baseMoney: 16, introBGM: "Hello", flags: ["Smart"] };
  const liam: TrainerEntry = { id: "CAMPER,Liam", trainerType: "CAMPER", name: "Liam", version: 0, loseText: "", items: [], team: [] };
  const plan: NewTrainer = { name: "Liam", type: "CAMPER", made: null, loseText: "", team: [member("LEAF")] };
  const made = { id: "BEEKEEPER", name: "Beekeeper", gender: "Female", baseMoney: 40, base: "CAMPER" };
  beforeEach(() => { vi.clearAllMocks(); io.load.mockResolvedValue({ trainers: [liam], trainerTypes: [camper] }); });

  it("is a rematch when there is one of that name", async () => {
    expect(nextTeam([liam, { ...liam, version: 1 }], "CAMPER", "Liam ")).toBe(2);
    expect(nextTeam([liam], "CAMPER", "Mia")).toBe(0);
    expect(await saveNewTrainer("/p", plan, {})).toBe("CAMPER,Liam,1");
    expect(io.types).not.toHaveBeenCalled();
    expect(io.asset).not.toHaveBeenCalled();
    expect(io.point).toHaveBeenCalled();
    expect((io.trainers.mock.calls as unknown[][])[0][1]).toEqual([liam, expect.objectContaining({ version: 1, loseText: "...", team: plan.team })]);
  });
  it("brings a kind of its own, written before the trainer that needs it", async () => {
    const picture = { pixels: blank(1, 1), url: "data:image/png;base64,AAA" };
    expect(await saveNewTrainer("/p", { ...plan, made }, { battle: picture, walking: picture })).toBe("BEEKEEPER,Liam");
    expect((io.types.mock.calls as unknown[][])[0][1]).toEqual([camper, expect.objectContaining({ id: "BEEKEEPER", gender: "Female", introBGM: "Hello", flags: ["Smart"] })]);
    expect((io.types.mock.calls as unknown[][])[0][1]).not.toEqual(expect.arrayContaining([expect.objectContaining({ base: "CAMPER" })]));
    expect(io.types.mock.invocationCallOrder[0]).toBeLessThan(io.trainers.mock.invocationCallOrder[0]);
    expect((io.asset.mock.calls as unknown[][]).map((call) => call[1])).toEqual(["Graphics/Trainers/BEEKEEPER.png", "Graphics/Characters/trainer_BEEKEEPER.png"]);
  });
  it("says what is missing before touching anything", async () => {
    expect(trainerProblem({ ...plan, name: "A, B" }, [camper], data)).toMatch(/comma/);
    expect(trainerProblem({ ...plan, type: "" }, [camper], data)).toMatch(/what kind/);
    expect(trainerProblem({ ...plan, made: { ...made, id: "camper" } }, [camper], data)).toMatch(/already/);
    expect(trainerProblem({ ...plan, made: { ...made, id: "1st" } }, [camper], data)).toMatch(/starting with a letter/);
    await expect(saveNewTrainer("/p", { ...plan, team: [] }, {})).rejects.toThrow(/at least one/);
    expect(io.point).not.toHaveBeenCalled();
  });
  it("turns away a walking picture without four steps", () => {
    expect(() => fitTrainer("walking", blank(130, 192))).toThrow(/four steps/);
    expect(fitTrainer("walking", blank(128, 192)).width).toBe(128);
  });
});
