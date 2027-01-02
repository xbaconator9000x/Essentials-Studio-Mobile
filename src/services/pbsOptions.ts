/** Values Essentials v20 to v22 accept. A game can add its own to most of these. */
export const GROWTH_RATES = ["Medium", "Erratic", "Fluctuating", "Parabolic", "Fast", "Slow"] as const;
export const GENDER_RATIOS = [
  ["AlwaysMale", "Always male"], ["FemaleOneEighth", "1/8 female"], ["Female25Percent", "1/4 female"],
  ["Female50Percent", "Half and half"], ["Female75Percent", "3/4 female"], ["FemaleSevenEighths", "7/8 female"],
  ["AlwaysFemale", "Always female"], ["Genderless", "Genderless"],
] as const;
export const BODY_COLORS = ["Red", "Blue", "Yellow", "Green", "Black", "Brown", "Purple", "Gray", "White", "Pink"] as const;
export const BODY_SHAPES = [
  "Head", "Serpentine", "Finned", "HeadArms", "HeadBase", "BipedalTail", "HeadLegs", "Quadruped",
  "Winged", "Multiped", "MultiBody", "Bipedal", "MultiWinged", "Insectoid",
] as const;
export const EGG_GROUPS = [
  "Undiscovered", "Monster", "Water1", "Bug", "Flying", "Field", "Fairy", "Grass", "Humanlike",
  "Water3", "Mineral", "Amorphous", "Water2", "Ditto", "Dragon",
];
export const HABITATS = ["Grassland", "Forest", "WatersEdge", "Sea", "Cave", "Mountain", "RoughTerrain", "Urban", "Rare"] as const;
export const EVOLUTION_METHODS = [
  "Level", "LevelMale", "LevelFemale", "LevelDay", "LevelNight", "LevelMorning", "LevelAfternoon", "LevelEvening",
  "LevelNoWeather", "LevelSun", "LevelRain", "LevelSnow", "LevelSandstorm", "LevelCycling", "LevelSurfing",
  "LevelDiving", "LevelCoins", "LevelDarkness", "LevelDarkInParty", "AttackGreater", "AtkDefEqual", "DefenseGreater",
  "Silcoon", "Cascoon", "Ninjask", "Shedinja", "Happiness", "HappinessMale", "HappinessFemale", "HappinessDay",
  "HappinessNight", "HappinessMove", "HappinessMoveType", "HappinessHoldItem", "MaxHappiness", "Beauty", "HoldItem",
  "HoldItemMale", "HoldItemFemale", "DayHoldItem", "NightHoldItem", "HoldItemHappiness", "HasMove", "HasMoveType",
  "HasInParty", "Location", "LocationFlag", "Region", "Counter", "LevelBattle", "Item", "ItemMale", "ItemFemale",
  "ItemDay", "ItemNight", "ItemHappiness", "Trade", "TradeMale", "TradeFemale", "TradeDay", "TradeNight", "TradeItem",
  "TradeSpecies", "AfterBattleCounter", "Event", "None",
];
export type EvolutionNeeds = "item" | "move" | "type" | "species" | "map" | "nothing" | "words" | "number";
/** What the last box of an evolution holds, as the game's own scripts read it in v19 to v22. */
export function evolutionNeeds(method: string): EvolutionNeeds {
  if (/^(HappinessMove|HasMove)$/.test(method)) return "move";
  if (/^(HappinessMoveType|HasMoveType)$/.test(method)) return "type";
  if (/^(HasInParty|TradeSpecies)$/.test(method)) return "species";
  if (/^(HoldItem(Male|Female|Happiness)?|DayHoldItem|NightHoldItem|HappinessHoldItem|TradeItem|Item(Male|Female|Day|Night|Happiness)?)$/.test(method)) return "item";
  if (method === "Location") return "map";
  if (/^(None|MaxHappiness|(Happiness|Trade)(Male|Female|Day|Night)?)$/.test(method)) return "nothing";
  // A plugin's own method could want anything.
  if (!EVOLUTION_METHODS.includes(method) || method === "LocationFlag") return "words";
  return "number";
}
const NUMBERS: Record<string, string> = {
  Beauty: "Beauty", Region: "Region number", Counter: "Count", AfterBattleCounter: "Count", LevelCoins: "Coins", Event: "Number",
};
export const evolutionNumber = (method: string) => NUMBERS[method] ?? "Level";

/** How an item can be used, in words. The file keeps the game's own names. */
export const FIELD_USES = [
  ["OnPokemon", "On a Pokémon"], ["Direct", "Straight away"], ["TM", "Teaches a move (TM)"], ["HM", "Teaches a move (HM)"], ["TR", "Teaches a move once (TR)"],
] as const;
export const BATTLE_USES = [
  ["OnPokemon", "On a Pokémon in the party"], ["OnMove", "On one of its moves"], ["OnBattler", "On the Pokémon battling"],
  ["OnFoe", "On the other side"], ["Direct", "Straight away"],
] as const;
export const NATURES = [
  "HARDY", "LONELY", "BRAVE", "ADAMANT", "NAUGHTY", "BOLD", "DOCILE", "RELAXED", "IMPISH", "LAX", "TIMID", "HASTY",
  "SERIOUS", "JOLLY", "NAIVE", "MODEST", "MILD", "QUIET", "BASHFUL", "RASH", "CALM", "GENTLE", "SASSY", "CAREFUL", "QUIRKY",
] as const;
export const MOVE_TARGETS = [
  "None", "User", "NearAlly", "UserOrNearAlly", "AllAllies", "UserAndAllies", "NearFoe", "RandomNearFoe",
  "AllNearFoes", "Foe", "AllFoes", "NearOther", "AllNearOthers", "Other", "AllBattlers", "UserSide", "FoeSide", "BothSides",
] as const;
export const WEATHERS = ["Rain", "Storm", "Snow", "Blizzard", "Sandstorm", "HeavyRain", "Sun", "Fog"] as const;
export const ENVIRONMENTS = [
  "None", "Grass", "TallGrass", "MovingWater", "StillWater", "Puddle", "Underwater", "Cave", "Rock", "Sand", "Forest",
  "ForestGrass", "Snow", "Ice", "Volcano", "Graveyard", "Sky", "Space", "UltraSpace",
] as const;
export const DIRECTIONS = [["2", "Down"], ["4", "Left"], ["6", "Right"], ["8", "Up"]] as const;
export const ENCOUNTER_GROUPS: readonly (readonly [string, readonly string[]])[] = [
  ["Grass", ["Land", "LandDay", "LandNight", "LandMorning", "LandAfternoon", "LandEvening", "PokeRadar", "BugContest"]],
  ["Cave", ["Cave", "CaveDay", "CaveNight", "CaveMorning", "CaveAfternoon", "CaveEvening"]],
  ["Water", ["Water", "WaterDay", "WaterNight", "WaterMorning", "WaterAfternoon", "WaterEvening"]],
  ["Fishing", ["OldRod", "GoodRod", "SuperRod"]],
  ["Other", ["RockSmash", "HeadbuttLow", "HeadbuttHigh"]],
];

/** Pockets are numbered up to v21.1 and named from v22. */
const NUMBERED_POCKETS = [
  ["1", "Items"], ["2", "Medicine"], ["3", "Poké Balls"], ["4", "TMs & HMs"],
  ["5", "Berries"], ["6", "Mail"], ["7", "Battle Items"], ["8", "Key Items"],
] as const;
const NAMED_POCKETS = [
  ["Items", "Items"], ["Medicine", "Medicine"], ["PokeBalls", "Poké Balls"], ["Machines", "TMs & HMs"],
  ["Berries", "Berries"], ["Mail", "Mail"], ["HeldItems", "Held Items"], ["MegaStones", "Mega Stones"],
  ["BattleItems", "Battle Items"], ["KeyItems", "Key Items"],
] as const;
export const pocketOptions = (used: Iterable<string>): readonly (readonly [string, string])[] => {
  for (const pocket of used) if (pocket) return /^\d+$/.test(pocket) ? NUMBERED_POCKETS : NAMED_POCKETS;
  return NUMBERED_POCKETS;
};
