/**
 * PBS Distributor
 * Turns typed entities back into PBS fields and saves the differences.
 * Inverse of the pbsUnified.ts readers.
 */
import { readRawPbsFile, writeRawPbsFile } from "./tauriApi";
import { mergeEncounters } from "./pbsEncounters";
import { assertPbsReadsBack, mergePbsText } from "./pbsText";
import type { PbsMergeRules } from "./pbsText";
import type { PbsSection, PbsField } from "../types/pbsTypes";
import type {
  PokemonEntry, MoveEntry, AbilityEntry, ItemEntry, TypeEntry,
  TrainerEntry, TrainerTypeEntry, EncounterEntry, MapMetaEntry, MetadataEntry,
  TrainerPokemon,
} from "../types/pbsEntityTypes";
import {
  readAbilities, readItems, readMapMeta, readMetadata, readMoves, readPbsSections, readPokemon,
  readTrainerTypes, readTrainers, readTypes, serializeBaseStats, serializeEvolutions, serializeMoves as serializeLearnset,
  serializeTrainerHeader, splitEvolutions,
} from "./pbsUnified";

interface PlannedWrite {
  filename: string;
  text: string;
  changed: boolean;
}

/**
 * Work out a file's new text. `reread` parses text and writes it back out as
 * fields, so what is on disk and what is in the editor compare like for like.
 */
function planMerge(
  filename: string, text: string, edited: PbsSection[],
  reread: (sections: PbsSection[]) => PbsSection[], rules?: PbsMergeRules,
) {
  const result = mergePbsText(text, reread(readPbsSections(filename, text)), edited, rules);
  if (result.text !== text) {
    assertPbsReadsBack(filename, edited, reread(readPbsSections(filename, result.text)));
  }
  return { filename, changed: result.text !== text, ...result };
}

/** Every file is checked before the first one is written. */
async function writePlanned(projectPath: string, plans: PlannedWrite[]): Promise<void> {
  for (const plan of plans) {
    if (plan.changed) await writeRawPbsFile(projectPath, plan.filename, plan.text);
  }
}

async function saveFile(
  projectPath: string, filename: string, edited: PbsSection[],
  reread: (sections: PbsSection[]) => PbsSection[],
): Promise<void> {
  const text = await readRawPbsFile(projectPath, filename);
  await writePlanned(projectPath, [planMerge(filename, text, edited, reread)]);
}

// ── Field builder ─────────────────────────────────────────────────────────────

function f(key: string, value: string | number | boolean | undefined | null): PbsField | null {
  if (value === undefined || value === null || value === "") return null;
  // Each PBS field is one line, so a pasted line break becomes a space.
  return { key, value: String(value).replace(/\s*\r?\n\s*/g, " ").trim() };
}

function fields(...items: (PbsField | null)[]): PbsField[] {
  return items.filter((x): x is PbsField => x !== null);
}

/** Essentials writes heights and weights with a decimal place. */
const decimal = (value: number) => (Number.isInteger(value) ? value.toFixed(1) : String(value));

// ── Pokémon serialization ──────────────────────────────────────────────────────

export function serializePokemon(entries: PokemonEntry[]): {
  pokemon: PbsSection[];
  pokemon_forms: PbsSection[];
  pokemon_metrics: PbsSection[];
} {
  const pokemon: PbsSection[] = [];
  const pokemon_forms: PbsSection[] = [];
  const pokemon_metrics: PbsSection[] = [];

  for (const e of entries) {
    const types = e.type2 ? `${e.type1},${e.type2}` : e.type1;
    const sec: PbsSection = {
      header: e.id,
      fields: fields(
        f("Name", e.name),
        f("Types", types),
        f("BaseStats", serializeBaseStats(e.baseStats)),
        e.evYield ? f("EVs", e.evYield) : null,
        f("GenderRatio", e.genderRatio),
        f("GrowthRate", e.growthRate),
        f("BaseExp", e.expYield),
        f("Abilities", e.abilities.join(",")),
        e.hiddenAbility ? f("HiddenAbilities", e.hiddenAbility) : null,
        f("CatchRate", e.catchRate),
        f("Happiness", e.happiness),
        e.moves.length ? f("Moves", serializeLearnset(e.moves)) : null,
        e.tutorMoves.length ? f("TutorMoves", e.tutorMoves.join(",")) : null,
        e.eggMoves.length ? f("EggMoves", e.eggMoves.join(",")) : null,
        e.eggGroups.length ? f("EggGroups", e.eggGroups.join(",")) : null,
        f("HatchSteps", e.hatchSteps),
        f("Height", decimal(e.height)),
        f("Weight", decimal(e.weight)),
        f("Color", e.color),
        f("Shape", e.shape),
        e.habitat ? f("Habitat", e.habitat) : null,
        e.category ? f("Category", e.category) : null,
        e.pokedex ? f("Pokedex", e.pokedex) : null,
        e.generation != null ? f("Generation", e.generation) : null,
        e.evolutions.length ? f("Evolutions", serializeEvolutions(e.evolutions)) : null,
        e.flags?.length ? f("Flags", e.flags.join(",")) : null,
        e.wildItems?.common ? f("WildItemCommon", e.wildItems.common) : null,
        e.wildItems?.uncommon ? f("WildItemUncommon", e.wildItems.uncommon) : null,
        e.wildItems?.rare ? f("WildItemRare", e.wildItems.rare) : null,
        e.incense ? f("Incense", e.incense) : null,
        e.offspring?.length ? f("Offspring", e.offspring.join(",")) : null,
      ),
    };
    pokemon.push(sec);

    // Forms
    e.forms.forEach((form) => {
      const formTypes = [form.type1, form.type2].filter(Boolean).join(",");
      const formSec: PbsSection = {
        header: `${e.id},${form.formNumber}`,
        fields: fields(
          f("FormName", form.formName),
          f("Types", formTypes),
          form.megaStone ? f("MegaStone", form.megaStone) : null,
          form.baseStats ? f("BaseStats", serializeBaseStats(form.baseStats)) : null,
          form.abilities?.length ? f("Abilities", form.abilities.join(",")) : null,
          form.hiddenAbility ? f("HiddenAbilities", form.hiddenAbility) : null,
          form.height != null ? f("Height", decimal(form.height)) : null,
          form.weight != null ? f("Weight", decimal(form.weight)) : null,
          form.color ? f("Color", form.color) : null,
          form.pokedex ? f("Pokedex", form.pokedex) : null,
          form.generation != null ? f("Generation", form.generation) : null,
          form.moves?.length ? f("Moves", serializeLearnset(form.moves)) : null,
          form.evolutions?.length ? f("Evolutions", serializeEvolutions(form.evolutions)) : null,
        ),
      };
      pokemon_forms.push(formSec);
    });

    // Metrics
    if (e.metrics) {
      const m = e.metrics;
      pokemon_metrics.push({
        header: e.id,
        fields: fields(
          f("FrontSprite", `${m.frontSpriteOffset[0]},${m.frontSpriteOffset[1]}`),
          f("BackSprite", `${m.backSpriteOffset[0]},${m.backSpriteOffset[1]}`),
          f("ShadowX", m.shadowX),
          f("ShadowSize", m.shadowSize),
        ),
      });
    }
  }

  return { pokemon, pokemon_forms, pokemon_metrics };
}

const POKEMON_RULES: PbsMergeRules = {
  aliases: { GenderRatio: ["GenderRate"], BaseExp: ["BaseEXP"], HatchSteps: ["StepsToHatch"] },
  splitField: { joined: "Evolutions", single: "Evolution", split: splitEvolutions },
};

/** Keep `[PICHU,2]` style sprite positions with a species that was renamed or removed. */
function followSpecies(text: string, renamed: Map<string, string>, removed: string[]): string {
  if (!renamed.size && !removed.length) return text;
  const perForm = readPbsSections("pokemon_metrics.txt", text).filter((sec) => sec.header.includes(","));
  const speciesOf = (sec: PbsSection) => sec.header.split(",")[0].trim();
  const kept = perForm
    .filter((sec) => !removed.includes(speciesOf(sec)))
    .map((sec) => {
      const species = renamed.get(speciesOf(sec));
      return species ? { ...sec, header: sec.header.replace(/^[^,]*/, () => species) } : sec;
    });
  return mergePbsText(text, perForm, kept).text;
}

export async function savePokemon(projectPath: string, entries: PokemonEntry[]): Promise<void> {
  const [baseText, formText, metricText] = await Promise.all(
    ["pokemon.txt", "pokemon_forms.txt", "pokemon_metrics.txt"].map((name) => readRawPbsFile(projectPath, name)),
  );
  const edited = serializePokemon(entries);
  // A species list is needed to read the other two files; the editor's own list
  // plus the one on disk covers records on both sides of the comparison.
  const reread = (kind: "pokemon" | "pokemon_forms" | "pokemon_metrics") => (sections: PbsSection[]) => {
    if (kind === "pokemon") return serializePokemon(readPokemon(sections, [], [])).pokemon;
    const species = [...new Set([
      ...entries.map((entry) => entry.id),
      ...readPbsSections("pokemon.txt", baseText).map((sec) => sec.header),
    ])].map((header) => ({ header, fields: [] }));
    return serializePokemon(kind === "pokemon_forms"
      ? readPokemon(species, sections, [])
      : readPokemon(species, [], sections))[kind];
  };
  const base = planMerge("pokemon.txt", baseText, edited.pokemon, reread("pokemon"), POKEMON_RULES);
  const forms = planMerge("pokemon_forms.txt", formText, edited.pokemon_forms, reread("pokemon_forms"), POKEMON_RULES);
  const metrics = planMerge("pokemon_metrics.txt", metricText, edited.pokemon_metrics, reread("pokemon_metrics"));
  metrics.text = followSpecies(metrics.text, base.renamed, base.removed);
  metrics.changed = metrics.text !== metricText;
  await writePlanned(projectPath, [base, forms, metrics]);
}

// ── Moves serialization ────────────────────────────────────────────────────────

export const saveMoves = (projectPath: string, entries: MoveEntry[]) =>
  saveFile(projectPath, "moves.txt", serializeMoves(entries), (sections) => serializeMoves(readMoves(sections)));

function serializeMoves(entries: MoveEntry[]): PbsSection[] {
  return entries.map((e) => ({
    header: e.id,
    fields: fields(
      f("Name", e.name),
      f("Type", e.type),
      f("Category", e.category),
      e.power ? f("Power", e.power) : null,
      f("Accuracy", e.accuracy),
      f("TotalPP", e.pp),
      f("Target", e.target),
      e.priority ? f("Priority", e.priority) : null,
      f("FunctionCode", e.functionCode),
      e.effectChance ? f("EffectChance", e.effectChance) : null,
      e.flags.length ? f("Flags", e.flags.join(",")) : null,
      f("Description", e.description),
    ),
  }));
}

// ── Abilities serialization ────────────────────────────────────────────────────

export const saveAbilities = (projectPath: string, entries: AbilityEntry[]) =>
  saveFile(projectPath, "abilities.txt", serializeAbilities(entries), (sections) => serializeAbilities(readAbilities(sections)));

function serializeAbilities(entries: AbilityEntry[]): PbsSection[] {
  return entries.map((e) => ({
    header: e.id,
    fields: fields(
      f("Name", e.name),
      f("Description", e.description),
      e.flags.length ? f("Flags", e.flags.join(",")) : null,
    ),
  }));
}

// ── Items serialization ────────────────────────────────────────────────────────

export const saveItems = (projectPath: string, entries: ItemEntry[]) =>
  saveFile(projectPath, "items.txt", serializeItems(entries), (sections) => serializeItems(readItems(sections)));

function serializeItems(entries: ItemEntry[]): PbsSection[] {
  return entries.map((e) => ({
    header: e.id,
    fields: fields(
      f("Name", e.name),
      f("NamePlural", e.namePlural),
      f("Pocket", e.pocket),
      f("Price", e.price),
      e.sellPrice != null ? f("SellPrice", e.sellPrice) : null,
      e.bpPrice != null ? f("BPPrice", e.bpPrice) : null,
      e.fieldUse ? f("FieldUse", e.fieldUse) : null,
      e.battleUse ? f("BattleUse", e.battleUse) : null,
      e.consumable !== undefined ? f("Consumable", e.consumable) : null,
      e.move ? f("Move", e.move) : null,
      f("Description", e.description),
      e.flags.length ? f("Flags", e.flags.join(",")) : null,
    ),
  }));
}

// ── Types serialization ────────────────────────────────────────────────────────

export const saveTypes = (projectPath: string, entries: TypeEntry[]) =>
  saveFile(projectPath, "types.txt", serializeTypes(entries), (sections) => serializeTypes(readTypes(sections)));

function serializeTypes(entries: TypeEntry[]): PbsSection[] {
  return entries.map((e) => ({
    header: e.id,
    fields: fields(
      f("Name", e.name),
      f("IconPosition", e.iconPosition),
      e.isSpecial ? f("IsSpecialType", "true") : null,
      e.isPseudoType ? f("IsPseudoType", "true") : null,
      e.weaknesses.length ? f("Weaknesses", e.weaknesses.join(",")) : null,
      e.resistances.length ? f("Resistances", e.resistances.join(",")) : null,
      e.immunities.length ? f("Immunities", e.immunities.join(",")) : null,
      e.flags?.length ? f("Flags", e.flags.join(",")) : null,
    ),
  }));
}

// ── Trainers serialization ─────────────────────────────────────────────────────

function serializeTrainerPokemon(team: TrainerPokemon[]): PbsField[] {
  const result: PbsField[] = [];
  for (const poke of team) {
    result.push({ key: "Pokemon", value: `${poke.species},${poke.level}` });
    if (poke.nickname) result.push({ key: "Name", value: poke.nickname });
    if (poke.moves.length) result.push({ key: "Moves", value: poke.moves.join(",") });
    if (poke.heldItem) result.push({ key: "Item", value: poke.heldItem });
    if (poke.ability) result.push({ key: "Ability", value: poke.ability });
    if (poke.abilityIndex != null) result.push({ key: "AbilityIndex", value: String(poke.abilityIndex) });
    if (poke.gender) result.push({ key: "Gender", value: poke.gender });
    if (poke.nature) result.push({ key: "Nature", value: poke.nature });
    if (poke.form != null) result.push({ key: "Form", value: String(poke.form) });
    if (poke.happiness != null) result.push({ key: "Happiness", value: String(poke.happiness) });
    if (poke.shiny) result.push({ key: "Shiny", value: "true" });
    if (poke.superShiny) result.push({ key: "SuperShiny", value: "true" });
    if (poke.shadow) result.push({ key: "Shadow", value: "true" });
    if (poke.ball) result.push({ key: "Ball", value: poke.ball });
    if (poke.ivs) result.push({ key: "IV", value: serializeBaseStats(poke.ivs) });
    if (poke.evs) result.push({ key: "EV", value: serializeBaseStats(poke.evs) });
  }
  return result;
}

function serializeTrainers(trainers: TrainerEntry[]): PbsSection[] {
  return trainers.map((t) => ({
    header: serializeTrainerHeader(t.trainerType, t.name, t.version),
    fields: fields(
      t.items.length ? f("Items", t.items.join(",")) : null,
      f("LoseText", t.loseText),
      ...serializeTrainerPokemon(t.team),
    ),
  }));
}

function serializeTrainerTypes(trainerTypes: TrainerTypeEntry[]): PbsSection[] {
  return trainerTypes.map((tt) => ({
    header: tt.id,
    fields: fields(
      f("Name", tt.name),
      f("Gender", tt.gender),
      f("BaseMoney", tt.baseMoney),
      f("SkillLevel", tt.skillLevel),
      f("PokeBall", tt.pokeBall),
      f("Flags", tt.flags?.join(",")),
      f("IntroBGM", tt.introBGM),
      f("BattleBGM", tt.battleBGM),
      f("VictoryBGM", tt.victoryBGM),
    ),
  }));
}

export const saveTrainers = async (projectPath: string, trainers: TrainerEntry[]) => {
  const text = await readRawPbsFile(projectPath, "trainers.txt");
  await writePlanned(projectPath, [planMerge("trainers.txt", text, serializeTrainers(trainers),
    (sections) => serializeTrainers(readTrainers(sections)), { groupKey: "Pokemon" })]);
};

export const saveTrainerTypes = (projectPath: string, trainerTypes: TrainerTypeEntry[]) =>
  saveFile(projectPath, "trainer_types.txt", serializeTrainerTypes(trainerTypes),
    (sections) => serializeTrainerTypes(readTrainerTypes(sections)));

// ── Encounters ────────────────────────────────────────────────────────────────

export async function saveEncounters(projectPath: string, entries: EncounterEntry[]): Promise<void> {
  const text = await readRawPbsFile(projectPath, "encounters.txt");
  const merged = mergeEncounters(text, entries);
  await writePlanned(projectPath, [{ filename: "encounters.txt", text: merged, changed: merged !== text }]);
}

// ── Map metadata ──────────────────────────────────────────────────────────────

function serializeMapMeta(entries: MapMetaEntry[]): PbsSection[] {
  const flag = (key: string, value?: boolean) => (value ? f(key, "true") : null);
  return entries.map((e) => ({
    header: String(e.mapId).padStart(3, "0"),
    fields: fields(
      f("Name", e.mapName),
      e.mapPosition ? f("MapPosition", [e.region ?? 0, ...e.mapPosition].join(",")) : null,
      f("MapSize", e.mapSize),
      flag("Outdoor", e.outdoor),
      flag("ShowArea", e.showArea),
      f("LocationSign", e.locationSign),
      flag("Bicycle", e.canBicycle),
      flag("BicycleAlways", e.bicycleAlways),
      e.weather ? f("Weather", `${e.weather},${e.weatherChance ?? 100}`) : null,
      flag("NoReflections", e.noReflections),
      flag("StillReflections", e.stillReflections),
      f("DiveMap", e.diveMap),
      f("HealingSpot", e.healingSpot?.join(",")),
      flag("DarkMap", e.darkMap),
      flag("SafariMap", e.safariMap),
      flag("Dungeon", e.dungeon),
      flag("SnapEdges", e.snapEdges),
      f("BattleBack", e.battleBack),
      f("Environment", e.environment),
      f("WildBattleBGM", e.wildBattleBGM),
      f("TrainerBattleBGM", e.trainerBattleBGM),
      f("WildVictoryBGM", e.wildVictoryBGM),
      f("TrainerVictoryBGM", e.trainerVictoryBGM),
      f("WildCaptureME", e.wildCaptureME),
      f("Flags", e.mapFlags?.join(",")),
    ),
  }));
}

export const saveMapMeta = (projectPath: string, entries: MapMetaEntry[]) =>
  saveFile(projectPath, "map_metadata.txt", serializeMapMeta(entries), (sections) => {
    // Use the editor's fallback names so an unnamed map does not look edited.
    const names = new Map(entries.map((entry) => [entry.mapId, entry.mapName]));
    return serializeMapMeta(readMapMeta(sections, names));
  });

// ── Global metadata ───────────────────────────────────────────────────────────

function serializeMetadata(meta: MetadataEntry): PbsSection[] {
  return [
    {
      header: "0",
      fields: fields(
        f("StartMoney", meta.startMoney),
        f("StartItemStorage", meta.startItemStorage?.join(",")),
        f("Home", [meta.startingMap, meta.startingX, meta.startingY, meta.startingDirection].join(",")),
        f("StorageCreator", meta.storageCreator),
        f("WildBattleBGM", meta.wildBattleBGM),
        f("TrainerBattleBGM", meta.trainerBattleBGM),
        f("WildVictoryBGM", meta.wildVictoryBGM),
        f("TrainerVictoryBGM", meta.trainerVictoryBGM),
        f("WildCaptureME", meta.wildCaptureME),
        f("SurfBGM", meta.surfBGM),
        f("BicycleBGM", meta.bicycleBGM),
      ),
    },
    ...meta.playerChars.map((char) => ({
      header: String(char.number),
      fields: fields(
        f("TrainerType", char.trainerType),
        f("WalkCharset", char.walkCharset),
        f("RunCharset", char.runCharset),
        f("CycleCharset", char.cycleCharset),
        f("SurfCharset", char.surfCharset),
        f("DiveCharset", char.diveCharset),
        f("FishCharset", char.fishCharset),
        f("SurfFishCharset", char.surfFishCharset),
        f("Home", char.home?.join(",")),
      ),
    })),
  ];
}

export async function saveMetadata(projectPath: string, meta: MetadataEntry): Promise<void> {
  const text = await readRawPbsFile(projectPath, "metadata.txt");
  // A missing [0] section is only a difference once there is a file to compare.
  const reread = (sections: PbsSection[]) => {
    const all = serializeMetadata(readMetadata(sections));
    return sections.some((sec) => parseInt(sec.header, 10) === 0) ? all : all.slice(1);
  };
  await writePlanned(projectPath, [planMerge("metadata.txt", text, serializeMetadata(meta), reread)]);
}
