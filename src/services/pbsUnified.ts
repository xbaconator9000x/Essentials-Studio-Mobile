/**
 * PBS Unified Loader — merges raw PBS sections into typed entities.
 *
 * The `read*` functions are pure so saving can re-read a file and compare it
 * with the editor. Field names cover Essentials v20 to v22.
 */
import { readRawPbsFile } from "./tauriApi";
import { assertCurrentPbsLayout, normalizePbsHeader, parsePbsText } from "./pbsText";
import { parseEncounters } from "./pbsEncounters";
import type { PbsField, PbsSection } from "../types/pbsTypes";
import type {
  PokemonEntry, MoveEntry, AbilityEntry, ItemEntry, TypeEntry,
  TrainerEntry, TrainerTypeEntry, EncounterEntry,
  MapMetaEntry, MetadataEntry, PlayerChar,
  BaseStats, LearnMove, Evolution, PokemonForm, TrainerPokemon,
} from "../types/pbsEntityTypes";

// ── Field helpers ─────────────────────────────────────────────────────────────

// Loaders call field*(sec.fields, ...) dozens of times per section. A naive
// .find() is O(n) per call; cache a key→value Map per fields array (keyed on the
// array's identity so it's GC'd with the section). The last copy of a repeated key
// wins, as it does in the Essentials compiler.
const fieldMapCache = new WeakMap<PbsField[], Map<string, string>>();
function fieldMap(fields: PbsField[]): Map<string, string> {
  let m = fieldMapCache.get(fields);
  if (!m) {
    m = new Map();
    for (const f of fields) m.set(f.key, f.value);
    fieldMapCache.set(fields, m);
  }
  return m;
}

function field(fields: PbsField[], key: string): string {
  return fieldMap(fields).get(key) ?? "";
}

function fieldOr(fields: PbsField[], key: string, fallback: string): string {
  return fieldMap(fields).get(key) ?? fallback;
}

function fieldNum(fields: PbsField[], key: string, fallback: number): number;
function fieldNum(fields: PbsField[], key: string): number | undefined;
function fieldNum(fields: PbsField[], key: string, fallback?: number): number | undefined {
  const n = parseFloat(field(fields, key));
  return isNaN(n) ? fallback : n;
}

/** First of several names a field has had across versions. */
function fieldAny(fields: PbsField[], ...keys: string[]): string {
  return keys.map((key) => field(fields, key)).find(Boolean) ?? "";
}

/** Read one PBS file, refusing layouts this editor would misread. */
export function readPbsSections(filename: string, text: string): PbsSection[] {
  const parsed = parsePbsText(text);
  assertCurrentPbsLayout(filename, text, parsed);
  return parsed.sections;
}

async function loadSections(projectPath: string, filename: string): Promise<PbsSection[]> {
  return readPbsSections(filename, await readRawPbsFile(projectPath, filename));
}

function fieldBool(fields: PbsField[], key: string): boolean {
  const v = (fieldMap(fields).get(key) ?? "").toLowerCase();
  return v === "true" || v === "yes" || v === "1";
}

function fieldList(fields: PbsField[], key: string): string[] {
  const v = field(fields, key);
  if (!v) return [];
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}

// ── Parse helpers (exported for use in distributor) ───────────────────────────

/**
 * PE v21.1 BaseStats order: HP, Atk, Def, Speed, SpAtk, SpDef
 */
export function parseBaseStats(csv: string): BaseStats {
  const p = csv.split(",").map((s) => parseInt(s.trim(), 10));
  return {
    hp:  p[0] ?? 0,
    atk: p[1] ?? 0,
    def: p[2] ?? 0,
    spe: p[3] ?? 0,  // Speed is 4th in PE
    spa: p[4] ?? 0,  // SpAtk is 5th
    spd: p[5] ?? 0,  // SpDef is 6th
  };
}

/** IVs and EVs may give one number for every stat. */
function parseSpread(csv: string): BaseStats {
  const stats = csv.split(",");
  return parseBaseStats(Array.from({ length: 6 }, (_, i) => stats[i]?.trim() || stats[0]).join(","));
}

export function serializeBaseStats(s: BaseStats): string {
  // Write in PE order: HP, Atk, Def, Spe, SpAtk, SpDef
  return `${s.hp},${s.atk},${s.def},${s.spe},${s.spa},${s.spd}`;
}

/** Parse "level,MOVE,level,MOVE,..." learnset */
export function parseMoves(raw: string): LearnMove[] {
  const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
  const moves: LearnMove[] = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const level = parseInt(parts[i], 10);
    if (!isNaN(level)) moves.push({ level, move: parts[i + 1] });
  }
  return moves;
}

export function serializeMoves(moves: LearnMove[]): string {
  return moves.map((m) => `${m.level},${m.move}`).join(",");
}

/** Parse "SPECIES,Method,Param,...". The parameter may be blank: "ALAKAZAM,Trade,". */
export function parseEvolutions(raw: string): Evolution[] {
  if (!raw.trim()) return [];
  const parts = raw.split(",").map((p) => p.trim());
  const evolutions: Evolution[] = [];
  for (let i = 0; i + 1 < parts.length; i += 3) {
    evolutions.push({ species: parts[i], method: parts[i + 1], parameter: parts[i + 2] ?? "" });
  }
  return evolutions;
}

/** v22 writes one `Evolution` line per evolution; earlier versions use one list. */
function readEvolutions(fields: PbsField[]): Evolution[] {
  const joined = field(fields, "Evolutions");
  if (joined) return parseEvolutions(joined);
  return fields.filter((f) => f.key === "Evolution").flatMap((f) => parseEvolutions(f.value));
}

export function serializeEvolutions(evolutions: Evolution[]): string {
  return evolutions.map((e) => `${e.species},${e.method},${e.parameter}`).join(",");
}

/** One "SPECIES,Method[,Param]" value per evolution, as v22 writes them. */
export function splitEvolutions(joined: string): string[] {
  return parseEvolutions(joined).map((e) =>
    [e.species, e.method, e.parameter].filter(Boolean).join(","));
}

/** Parse trainer header "TYPE,Name[,Version]" */
export function parseTrainerHeader(header: string): { type: string; name: string; version: number } {
  const parts = header.split(",").map((p) => p.trim());
  return {
    type: parts[0] ?? "",
    name: parts[1] ?? "",
    version: parts[2] ? parseInt(parts[2], 10) : 0,
  };
}

export function serializeTrainerHeader(type: string, name: string, version: number): string {
  return version > 0 ? `${type},${name},${version}` : `${type},${name}`;
}

/**
 * Parse trainer team from section fields.
 * PE v21.1 uses multiple `Pokemon = SPECIES,LEVEL` fields with following property fields.
 * The Rust parser stores all `key=value` lines including duplicates in order.
 */
export function parseTrainerTeam(fields: PbsField[]): TrainerPokemon[] {
  const team: TrainerPokemon[] = [];
  let current: TrainerPokemon | null = null;

  // Trainer-level field keys to skip when grouping pokemon properties
  const TRAINER_KEYS = new Set(["LoseText", "Items", "DoubleBattle", "AILevel", "BattlerAlly"]);

  for (const f of fields) {
    if (f.key === "Pokemon") {
      if (current) team.push(current);
      const [species, levelStr] = f.value.split(",").map((s) => s.trim());
      current = { species: species ?? "", level: parseInt(levelStr ?? "1", 10), moves: [] };
    } else if (current && !TRAINER_KEYS.has(f.key)) {
      switch (f.key) {
        case "Moves":
          current.moves = f.value.split(",").map((s) => s.trim()).filter(Boolean);
          break;
        case "Item":
          current.heldItem = f.value;
          break;
        case "AbilityIndex":
          current.abilityIndex = parseInt(f.value, 10);
          break;
        case "Ability":
          current.ability = f.value;
          break;
        case "Gender":
          current.gender = f.value;
          break;
        case "Nature":
          current.nature = f.value;
          break;
        case "Form":
          current.form = parseInt(f.value, 10);
          break;
        case "Happiness":
          current.happiness = parseInt(f.value, 10);
          break;
        case "Shiny":
          current.shiny = f.value.toLowerCase() === "yes" || f.value.toLowerCase() === "true";
          break;
        case "SuperShiny":
          current.superShiny = f.value.toLowerCase() === "yes" || f.value.toLowerCase() === "true";
          break;
        case "Name":
          current.nickname = f.value;
          break;
        case "Ball":
          current.ball = f.value;
          break;
        case "Shadow":
          current.shadow = f.value.toLowerCase() === "yes" || f.value.toLowerCase() === "true";
          break;
        case "IV":
          current.ivs = parseSpread(f.value);
          break;
        case "EV":
          current.evs = parseSpread(f.value);
          break;
      }
    }
  }
  if (current) team.push(current);
  return team;
}

// ── Loaders ───────────────────────────────────────────────────────────────────

const TYPE_COLORS: Record<string, string> = {
  NORMAL:   "#A8A878", FIRE:     "#F08030", WATER:    "#6890F0",
  ELECTRIC: "#F8D030", GRASS:    "#78C850", ICE:      "#98D8D8",
  FIGHTING: "#C03028", POISON:   "#A040A0", GROUND:   "#E0C068",
  FLYING:   "#A890F0", PSYCHIC:  "#F85888", BUG:      "#A8B820",
  ROCK:     "#B8A038", GHOST:    "#705898", DRAGON:   "#7038F8",
  DARK:     "#705848", STEEL:    "#B8B8D0", FAIRY:    "#EE99AC",
};

/** Load pokemon.txt + pokemon_forms.txt + pokemon_metrics.txt → PokemonEntry[] */
export async function loadPokemon(projectPath: string): Promise<PokemonEntry[]> {
  const [baseSections, formSections, metricSections] = await Promise.all([
    loadSections(projectPath, "pokemon.txt"),
    loadSections(projectPath, "pokemon_forms.txt"),
    loadSections(projectPath, "pokemon_metrics.txt"),
  ]);
  return readPokemon(baseSections, formSections, metricSections);
}

export function readPokemon(
  baseSections: PbsSection[], formSections: PbsSection[], metricSections: PbsSection[],
): PokemonEntry[] {

  // Build form map: SPECIES -> form list
  const formMap = new Map<string, PokemonForm[]>();
  for (const sec of formSections) {
    const [speciesId, formNumber] = normalizePbsHeader(sec.header).split(",");
    if (!speciesId || !formNumber) continue;
    const typesRaw = field(sec.fields, "Types");
    const types = typesRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const form: PokemonForm = {
      formNumber: parseInt(formNumber, 10),
      formName: field(sec.fields, "FormName"),
      type1: types[0] || undefined,
      type2: types[1] || undefined,
      megaStone: field(sec.fields, "MegaStone") || undefined,
      pokedex: field(sec.fields, "Pokedex") || undefined,
      color: field(sec.fields, "Color") || undefined,
      generation: field(sec.fields, "Generation") ? parseInt(field(sec.fields, "Generation"), 10) : undefined,
    };
    const statsRaw = field(sec.fields, "BaseStats");
    if (statsRaw) form.baseStats = parseBaseStats(statsRaw);
    const abilitiesRaw = field(sec.fields, "Abilities");
    if (abilitiesRaw) form.abilities = abilitiesRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const hiddenRaw = field(sec.fields, "HiddenAbilities");
    if (hiddenRaw) form.hiddenAbility = hiddenRaw;
    const heightRaw = field(sec.fields, "Height");
    if (heightRaw) form.height = parseFloat(heightRaw);
    const weightRaw = field(sec.fields, "Weight");
    if (weightRaw) form.weight = parseFloat(weightRaw);
    const movesRaw = field(sec.fields, "Moves");
    if (movesRaw) form.moves = parseMoves(movesRaw);
    const evolutions = readEvolutions(sec.fields);
    if (evolutions.length) form.evolutions = evolutions;
    if (!formMap.has(speciesId)) formMap.set(speciesId, []);
    formMap.get(speciesId)!.push(form);
  }

  // Build metrics map
  const metricsMap = new Map<string, PokemonEntry["metrics"]>();
  for (const sec of metricSections) {
    // `[PICHU,2]` positions one form. Only the species' own entry is edited here.
    const speciesId = normalizePbsHeader(sec.header);
    if (!speciesId || speciesId.includes(",")) continue;
    const foParts = fieldOr(sec.fields, "FrontSprite", "0,0").split(",").map((s) => parseInt(s.trim(), 10));
    const boParts = fieldOr(sec.fields, "BackSprite", "0,0").split(",").map((s) => parseInt(s.trim(), 10));
    metricsMap.set(speciesId, {
      frontSpriteOffset: [foParts[0] ?? 0, foParts[1] ?? 0],
      backSpriteOffset:  [boParts[0] ?? 0, boParts[1] ?? 0],
      shadowX:    parseInt(fieldOr(sec.fields, "ShadowX", "0"), 10),
      shadowSize: parseInt(fieldOr(sec.fields, "ShadowSize", "2"), 10),
    });
  }

  const entries: PokemonEntry[] = [];
  for (const sec of baseSections) {
    const id = sec.header;
    const typesRaw = field(sec.fields, "Types");
    const types = typesRaw.split(",").map((s) => s.trim()).filter(Boolean);
    const statsRaw = field(sec.fields, "BaseStats");

    // Wild items
    const wildCommon = field(sec.fields, "WildItemCommon");
    const wildUncommon = field(sec.fields, "WildItemUncommon");
    const wildRare = field(sec.fields, "WildItemRare");
    const wildItems = (wildCommon || wildUncommon || wildRare)
      ? { common: wildCommon || undefined, uncommon: wildUncommon || undefined, rare: wildRare || undefined }
      : undefined;

    entries.push({
      id,
      name: fieldOr(sec.fields, "Name", id),
      type1: types[0] ?? "NORMAL",
      type2: types[1] || undefined,
      baseStats: statsRaw ? parseBaseStats(statsRaw) : { hp: 0, atk: 0, def: 0, spe: 0, spa: 0, spd: 0 },
      evYield: field(sec.fields, "EVs"),
      abilities: fieldList(sec.fields, "Abilities"),
      hiddenAbility: field(sec.fields, "HiddenAbilities") || undefined,
      genderRatio: fieldAny(sec.fields, "GenderRatio", "GenderRate") || "Female50Percent",
      catchRate: parseInt(fieldOr(sec.fields, "CatchRate", "45"), 10),
      happiness: parseInt(fieldOr(sec.fields, "Happiness", "70"), 10),
      expYield: parseInt(fieldAny(sec.fields, "BaseExp", "BaseEXP") || "100", 10),
      growthRate: fieldOr(sec.fields, "GrowthRate", "Medium"),
      eggGroups: fieldList(sec.fields, "EggGroups"),
      hatchSteps: parseInt(fieldAny(sec.fields, "HatchSteps", "StepsToHatch") || "1", 10),
      height: parseFloat(fieldOr(sec.fields, "Height", "0.1")),
      weight: parseFloat(fieldOr(sec.fields, "Weight", "0.1")),
      moves: parseMoves(field(sec.fields, "Moves")),
      tutorMoves: fieldList(sec.fields, "TutorMoves"),
      eggMoves: fieldList(sec.fields, "EggMoves"),
      evolutions: readEvolutions(sec.fields),
      color: fieldOr(sec.fields, "Color", "Red"),
      shape: fieldOr(sec.fields, "Shape", "Head"),
      habitat: field(sec.fields, "Habitat") || undefined,
      category: field(sec.fields, "Category") || undefined,
      pokedex: field(sec.fields, "Pokedex") || undefined,
      generation: field(sec.fields, "Generation") ? parseInt(field(sec.fields, "Generation"), 10) : undefined,
      flags: fieldList(sec.fields, "Flags"),
      wildItems,
      incense: field(sec.fields, "Incense") || undefined,
      offspring: fieldList(sec.fields, "Offspring").length ? fieldList(sec.fields, "Offspring") : undefined,
      forms: formMap.get(id) ?? [],
      metrics: metricsMap.get(id),
    });
  }
  return entries;
}

/** Load moves.txt → MoveEntry[] */
export async function loadMoves(projectPath: string): Promise<MoveEntry[]> {
  return readMoves(await loadSections(projectPath, "moves.txt"));
}

export function readMoves(sections: PbsSection[]): MoveEntry[] {
  return sections.map((sec) => ({
    id: sec.header,
    name: fieldOr(sec.fields, "Name", sec.header),
    type: fieldOr(sec.fields, "Type", "NORMAL"),
    category: fieldOr(sec.fields, "Category", "Physical"),
    power: parseInt(fieldOr(sec.fields, "Power", "0"), 10),
    accuracy: parseInt(fieldOr(sec.fields, "Accuracy", "100"), 10),
    pp: parseInt(fieldOr(sec.fields, "TotalPP", "5"), 10),
    target: fieldOr(sec.fields, "Target", "NearOther"),
    priority: parseInt(fieldOr(sec.fields, "Priority", "0"), 10),
    functionCode: fieldOr(sec.fields, "FunctionCode", "None"),
    effectChance: parseInt(fieldOr(sec.fields, "EffectChance", "0"), 10),
    flags: fieldList(sec.fields, "Flags"),
    description: fieldOr(sec.fields, "Description", ""),
  }));
}

/** Load abilities.txt → AbilityEntry[] */
export async function loadAbilities(projectPath: string): Promise<AbilityEntry[]> {
  return readAbilities(await loadSections(projectPath, "abilities.txt"));
}

export function readAbilities(sections: PbsSection[]): AbilityEntry[] {
  return sections.map((sec) => ({
    id: sec.header,
    name: fieldOr(sec.fields, "Name", sec.header),
    description: fieldOr(sec.fields, "Description", ""),
    flags: fieldList(sec.fields, "Flags"),
  }));
}

/** Load items.txt → ItemEntry[] */
export async function loadItems(projectPath: string): Promise<ItemEntry[]> {
  return readItems(await loadSections(projectPath, "items.txt"));
}

export function readItems(sections: PbsSection[]): ItemEntry[] {
  return sections.map((sec) => {
    const price = parseInt(fieldOr(sec.fields, "Price", "0"), 10);
    const sellRaw = field(sec.fields, "SellPrice");
    const bpRaw = field(sec.fields, "BPPrice");
    const consumableRaw = field(sec.fields, "Consumable");
    return {
      id: sec.header,
      name: fieldOr(sec.fields, "Name", sec.header),
      namePlural: fieldOr(sec.fields, "NamePlural", fieldOr(sec.fields, "Name", sec.header)),
      pocket: field(sec.fields, "Pocket"),
      price,
      sellPrice: sellRaw ? parseInt(sellRaw, 10) : undefined,
      bpPrice: bpRaw ? parseInt(bpRaw, 10) : undefined,
      fieldUse: field(sec.fields, "FieldUse") || undefined,
      battleUse: field(sec.fields, "BattleUse") || undefined,
      consumable: consumableRaw ? consumableRaw.toLowerCase() !== "false" : undefined,
      move: field(sec.fields, "Move") || undefined,
      description: fieldOr(sec.fields, "Description", ""),
      flags: fieldList(sec.fields, "Flags"),
    };
  });
}

/** Load types.txt → TypeEntry[] */
export async function loadTypes(projectPath: string): Promise<TypeEntry[]> {
  return readTypes(await loadSections(projectPath, "types.txt"));
}

export function readTypes(sections: PbsSection[]): TypeEntry[] {
  return sections.map((sec) => ({
    id: sec.header,
    name: fieldOr(sec.fields, "Name", sec.header),
    iconPosition: parseInt(fieldOr(sec.fields, "IconPosition", "0"), 10),
    isSpecial: fieldBool(sec.fields, "IsSpecialType"),
    isPseudoType: fieldBool(sec.fields, "IsPseudoType") || undefined,
    weaknesses: fieldList(sec.fields, "Weaknesses"),
    resistances: fieldList(sec.fields, "Resistances"),
    immunities: fieldList(sec.fields, "Immunities"),
    flags: fieldList(sec.fields, "Flags").length ? fieldList(sec.fields, "Flags") : undefined,
    color: TYPE_COLORS[sec.header] ?? "#888888",
  }));
}

/** Load trainers.txt + trainer_types.txt → { trainers, trainerTypes } */
export async function loadTrainers(projectPath: string): Promise<{
  trainers: TrainerEntry[];
  trainerTypes: TrainerTypeEntry[];
}> {
  const [trainers, types] = await Promise.all([
    loadSections(projectPath, "trainers.txt"),
    loadSections(projectPath, "trainer_types.txt"),
  ]);
  return { trainers: readTrainers(trainers), trainerTypes: readTrainerTypes(types) };
}

export function readTrainerTypes(sections: PbsSection[]): TrainerTypeEntry[] {
  return sections.map((sec) => ({
    id: sec.header,
    name: fieldOr(sec.fields, "Name", sec.header),
    gender: fieldOr(sec.fields, "Gender", "Unknown"),
    baseMoney: fieldNum(sec.fields, "BaseMoney", 30),
    skillLevel: fieldNum(sec.fields, "SkillLevel"),
    battleBGM: field(sec.fields, "BattleBGM") || undefined,
    victoryBGM: field(sec.fields, "VictoryBGM") || undefined,
    introBGM: field(sec.fields, "IntroBGM") || undefined,
    pokeBall: field(sec.fields, "PokeBall") || undefined,
    flags: fieldList(sec.fields, "Flags").length ? fieldList(sec.fields, "Flags") : undefined,
  }));
}

export function readTrainers(sections: PbsSection[]): TrainerEntry[] {
  return sections.map((sec) => {
    const { type, name, version } = parseTrainerHeader(sec.header);
    return {
      id: sec.header,
      trainerType: type,
      name,
      version,
      loseText: field(sec.fields, "LoseText"),
      items: fieldList(sec.fields, "Items"),
      team: parseTrainerTeam(sec.fields),
    };
  });
}

/** Load encounters.txt → EncounterEntry[] */
export async function loadEncounters(
  projectPath: string,
  mapNames: Map<number, string>
): Promise<EncounterEntry[]> {
  const text = await readRawPbsFile(projectPath, "encounters.txt");
  return parseEncounters(text).entries.map((entry) => ({
    ...entry, mapName: mapNames.get(entry.mapId) ?? entry.mapName,
  }));
}

/** Load map_metadata.txt → MapMetaEntry[] */
export async function loadMapMeta(
  projectPath: string,
  mapNames: Map<number, string>
): Promise<MapMetaEntry[]> {
  const text = await readRawPbsFile(projectPath, "map_metadata.txt");
  // Up to v19 this data lived in metadata.txt, which the game would keep using.
  if (!text) await loadSections(projectPath, "metadata.txt");
  return readMapMeta(readPbsSections("map_metadata.txt", text), mapNames);
}

export function readMapMeta(sections: PbsSection[], mapNames: Map<number, string>): MapMetaEntry[] {
  return sections.map(({ header, fields }) => {
    const mapId = parseInt(header, 10);
    const text = (key: string) => field(fields, key) || undefined;
    const flag = (key: string) => fieldBool(fields, key) || undefined;
    const numbers = (key: string) => fieldList(fields, key).map((value) => parseInt(value, 10));
    const position = numbers("MapPosition");
    const heal = numbers("HealingSpot");
    const weather = fieldList(fields, "Weather");
    const flags = fieldList(fields, "Flags");
    return {
      mapId,
      mapName: field(fields, "Name") || mapNames.get(mapId) || `Map ${mapId}`,
      outdoor: flag("Outdoor"),
      showArea: flag("ShowArea"),
      canBicycle: flag("Bicycle"),
      bicycleAlways: flag("BicycleAlways"),
      safariMap: flag("SafariMap"),
      darkMap: flag("DarkMap"),
      dungeon: flag("Dungeon"),
      snapEdges: flag("SnapEdges"),
      noReflections: flag("NoReflections"),
      stillReflections: flag("StillReflections"),
      healingSpot: heal.length >= 3 ? [heal[0], heal[1], heal[2]] : undefined,
      weather: weather[0],
      weatherChance: weather[1] ? parseInt(weather[1], 10) : undefined,
      environment: text("Environment"),
      region: position.length >= 3 ? position[0] : undefined,
      mapPosition: position.length >= 3 ? [position[1], position[2]] : undefined,
      mapSize: text("MapSize"),
      battleBack: text("BattleBack"),
      diveMap: fieldNum(fields, "DiveMap"),
      locationSign: text("LocationSign"),
      wildBattleBGM: text("WildBattleBGM"),
      trainerBattleBGM: text("TrainerBattleBGM"),
      wildVictoryBGM: text("WildVictoryBGM"),
      trainerVictoryBGM: text("TrainerVictoryBGM"),
      wildCaptureME: text("WildCaptureME"),
      mapFlags: flags.length ? flags : undefined,
    };
  });
}

/**
 * Load metadata.txt → MetadataEntry
 *   [0] — global settings
 *   [1], [2], ... — player character definitions
 */
export async function loadMetadata(projectPath: string): Promise<MetadataEntry> {
  return readMetadata(await loadSections(projectPath, "metadata.txt"));
}

export function readMetadata(sections: PbsSection[]): MetadataEntry {
  const numbered = sections.map((sec) => ({ number: parseInt(sec.header, 10), fields: sec.fields }));
  const fields = numbered.find((sec) => sec.number === 0)?.fields ?? [];
  const home = field(fields, "Home").split(",").map((part) => part.trim());
  const text = (key: string) => field(fields, key) || undefined;
  const startItems = fieldList(fields, "StartItemStorage");

  const playerChars: PlayerChar[] = numbered.filter((sec) => sec.number > 0).map((sec) => {
    const own = (key: string) => field(sec.fields, key) || undefined;
    const spot = fieldList(sec.fields, "Home");
    return {
      number: sec.number,
      trainerType: field(sec.fields, "TrainerType"),
      walkCharset: field(sec.fields, "WalkCharset"),
      runCharset: own("RunCharset"),
      cycleCharset: own("CycleCharset"),
      surfCharset: own("SurfCharset"),
      diveCharset: own("DiveCharset"),
      fishCharset: own("FishCharset"),
      surfFishCharset: own("SurfFishCharset"),
      home: spot.length >= 3
        ? [parseInt(spot[0], 10), parseInt(spot[1], 10), parseInt(spot[2], 10), spot[3] ?? "2"]
        : undefined,
    };
  });

  return {
    startingMap: parseInt(home[0], 10) || 1,
    startingX: parseInt(home[1], 10) || 0,
    startingY: parseInt(home[2], 10) || 0,
    startingDirection: home[3] || "2",
    startMoney: fieldNum(fields, "StartMoney"),
    startItemStorage: startItems.length ? startItems : undefined,
    storageCreator: text("StorageCreator"),
    wildBattleBGM: text("WildBattleBGM"),
    trainerBattleBGM: text("TrainerBattleBGM"),
    wildVictoryBGM: text("WildVictoryBGM"),
    trainerVictoryBGM: text("TrainerVictoryBGM"),
    wildCaptureME: text("WildCaptureME"),
    surfBGM: text("SurfBGM"),
    bicycleBGM: text("BicycleBGM"),
    playerChars,
  };
}
