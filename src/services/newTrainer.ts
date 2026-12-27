/** Adding a trainer to a project: who they are, their kind if it is a new one, their pictures and their team. */
import type { TrainerEntry, TrainerPokemon, TrainerTypeEntry } from "../types/pbsEntityTypes";
import { writeAsset } from "./assets";
import { saveTrainers, saveTrainerTypes } from "./pbsDistributor";
import { loadTrainers, serializeTrainerHeader } from "./pbsUnified";
import { battleSprite, clearBackground, toPng, type Pixels } from "./pokemonArt";
import { keepSavePoint } from "./savePoints";
import { teamProblem, type BattleData } from "./team";

export interface NewKind { id: string; name: string; gender: string; baseMoney: number; skillLevel?: number; battleBGM?: string; base: string }
export interface NewTrainer {
  name: string;
  /** A kind already in the project, when `made` is null. */
  type: string;
  made: NewKind | null;
  loseText: string;
  team: TrainerPokemon[];
}
export type TrainerSlot = "battle" | "walking";
export interface TrainerPicture { pixels: Pixels; url: string }
export type TrainerPictures = Partial<Record<TrainerSlot, TrainerPicture>>;
/** Under Graphics. */
export const trainerPath = (slot: TrainerSlot, id: string) => slot === "battle" ? `Trainers/${id}.png` : `Characters/trainer_${id}.png`;

export const trainerPicture = (pixels: Pixels): TrainerPicture => ({ pixels, url: toPng(pixels) });
/** A picture from the device, made right for its place. */
export function fitTrainer(slot: TrainerSlot, drawn: Pixels): Pixels {
  if (slot === "battle") return battleSprite(drawn, 160);
  if (drawn.width % 4 || drawn.height % 4) throw new Error("A walking picture needs four steps across and four directions down, so its width and height have to divide by four.");
  return clearBackground(drawn);
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** Teams of the same name and kind are told apart by number, as rematches are. */
export function nextTeam(trainers: readonly TrainerEntry[], type: string, name: string): number {
  const used = trainers.filter((one) => same(one.trainerType, type) && one.name === name.trim()).map(({ version }) => version);
  let number = 0;
  while (used.includes(number)) number++;
  return number;
}

export function trainerProblem(trainer: NewTrainer, types: readonly TrainerTypeEntry[], data: BattleData | null): string | null {
  const name = trainer.name.trim(), { made } = trainer;
  if (!name) return "Give them a name";
  if (/[,[\]#]/.test(name)) return "A name cannot have a comma, a # or square brackets in it";
  if (!made && !types.some(({ id }) => id === trainer.type)) return "Choose what kind of trainer they are";
  if (made && !made.name.trim()) return "Name the new kind of trainer";
  if (made && !/^[A-Za-z_]\w*$/.test(made.id)) return "The kind’s ID needs letters or numbers from the English alphabet, starting with a letter";
  if (made && types.some(({ id }) => same(id, made.id))) return `There is already a kind called ${made.id}`;
  return teamProblem(trainer.team, data);
}

/** Write it all, on top of whatever the files say by now. Returns the trainer's name in trainers.txt. */
export async function saveNewTrainer(projectPath: string, trainer: NewTrainer, pictures: TrainerPictures): Promise<string> {
  const { trainers, trainerTypes } = await loadTrainers(projectPath);
  const { made } = trainer;
  const problem = trainerProblem(trainer, trainerTypes, null);
  if (problem) throw new Error(problem);
  const type = made?.id ?? trainer.type, name = trainer.name.trim(), version = nextTeam(trainers, type, name);
  const id = serializeTrainerHeader(type, name, version);
  await keepSavePoint(projectPath);
  // The kind first: a trainer without one stops the game from starting.
  if (made) {
    const { base, ...entry } = made;
    const from = trainerTypes.find((one) => one.id === base);
    await saveTrainerTypes(projectPath, [...trainerTypes, { ...entry, name: made.name.trim(), introBGM: from?.introBGM, victoryBGM: from?.victoryBGM, pokeBall: from?.pokeBall, flags: from?.flags }]);
  }
  await saveTrainers(projectPath, [...trainers, { id, trainerType: type, name, version, loseText: trainer.loseText.trim() || "...", items: [], team: trainer.team }]);
  if (made) await saveTrainerPictures(projectPath, type, pictures);
  return id;
}

export async function saveTrainerPictures(projectPath: string, id: string, pictures: TrainerPictures): Promise<void> {
  for (const slot of ["battle", "walking"] as const) {
    const chosen = pictures[slot];
    if (chosen) await writeAsset(projectPath, `Graphics/${trainerPath(slot, id)}`, chosen.url.split(",", 2)[1], true);
  }
}
