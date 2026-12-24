import { pbsBaseName } from "./pbsFiles";
import type { PbsFileText } from "./pbsFiles";

/**
 * Knows where PBS files mention other records by internal ID. Renaming and the
 * project check both walk files with it, so they always agree on what counts.
 */
export type RecordKind = "species" | "move" | "item" | "ability" | "type" | "trainerType";

export const KIND_BASE: Record<RecordKind, string> = {
  species: "pokemon", move: "moves", item: "items", ability: "abilities", type: "types", trainerType: "trainer_types",
};

export interface Mention {
  filename: string;
  kind: RecordKind;
  id: string;
  /** Header of the section it is in, such as `CAMPER,Ned`. */
  section: string;
  /** Field name, or empty for headers and plain rows. */
  key: string;
  /** This is the record itself rather than something that uses it. */
  defines: boolean;
}

/** The kind of ID in each comma-separated part. */
type Parts = (parts: string[]) => (RecordKind | null)[];
const every = (kind: RecordKind): Parts => (parts) => parts.map(() => kind);
const first = (kind: RecordKind): Parts => (parts) => parts.map((_, i) => (i ? null : kind));
const learnset: Parts = (parts) => parts.map((_, i) => (i % 2 ? "move" : null));

/** What an evolution's detail refers to, where it is an ID at all. */
const METHOD_DETAIL: Record<string, RecordKind> = {
  HappinessMove: "move", HasMove: "move", HappinessMoveType: "type", HasMoveType: "type",
  HappinessHoldItem: "item", HoldItem: "item", HoldItemMale: "item", HoldItemFemale: "item", DayHoldItem: "item",
  NightHoldItem: "item", HoldItemHappiness: "item", Item: "item", ItemMale: "item", ItemFemale: "item",
  ItemDay: "item", ItemNight: "item", ItemHappiness: "item", TradeItem: "item",
  HasInParty: "species", TradeSpecies: "species",
};
const evolutions: Parts = (parts) => parts.map((_, i) => {
  if (i % 3 === 0) return "species";
  return i % 3 === 2 ? METHOD_DETAIL[parts[i - 1].trim()] ?? null : null;
});

const SPECIES_FIELDS: Record<string, Parts> = {
  Types: every("type"), Abilities: every("ability"), HiddenAbilities: every("ability"),
  Moves: learnset, TutorMoves: every("move"), EggMoves: every("move"),
  Evolutions: evolutions, Evolution: evolutions, Offspring: every("species"), Incense: every("item"),
  WildItemCommon: every("item"), WildItemUncommon: every("item"), WildItemRare: every("item"),
  MegaStone: every("item"), MegaMove: every("move"),
};

interface FileRules {
  header?: Parts;
  /** The header names the record, so the file defines it. */
  defines?: boolean;
  fields?: Record<string, Parts>;
  /** Rows that are not `Key = value`. */
  row?: Parts;
}

const RULES: Record<string, FileRules> = {
  pokemon: { header: first("species"), defines: true, fields: SPECIES_FIELDS },
  pokemon_forms: { header: first("species"), fields: SPECIES_FIELDS },
  pokemon_metrics: { header: first("species") },
  shadow_pokemon: { header: first("species"), fields: { Moves: every("move") } },
  moves: { header: first("move"), defines: true, fields: { Type: every("type") } },
  items: { header: first("item"), defines: true, fields: { Move: every("move") } },
  abilities: { header: first("ability"), defines: true },
  types: {
    header: first("type"), defines: true,
    fields: { Weaknesses: every("type"), Resistances: every("type"), Immunities: every("type") },
  },
  berry_plants: { header: first("item") },
  trainer_types: { header: first("trainerType"), defines: true, fields: { PokeBall: every("item") } },
  trainers: {
    header: first("trainerType"),
    fields: {
      Items: every("item"), Pokemon: first("species"), Moves: every("move"), Ability: every("ability"),
      Item: every("item"), Ball: every("item"),
    },
  },
  phone: { header: (parts) => (parts.length > 1 ? first("trainerType")(parts) : [null]) },
  metadata: { fields: { StartItemStorage: every("item"), TrainerType: every("trainerType") } },
  encounters: { row: (parts) => (/^\s*\d+\s*$/.test(parts[0]) ? parts.map((_, i) => (i === 1 ? "species" : null)) : []) },
  regional_dexes: { row: every("species") },
};

const FACILITY_TRAINERS: FileRules = { fields: { Type: every("trainerType") } };

/** Battle Tower and cup files can have any name, so they are known by their contents. */
const isFacilityTeam = (text: string) => /^\s*\w+;\w*;\w*;[\w,]*;/m.test(text);
const isFacilityTrainers = (text: string) => /^\s*PokemonNos\s*=/m.test(text);

type Visit = (mention: Mention) => string | void;

/** Swap the IDs in one separated list, leaving spacing alone. */
function mapParts(text: string, separator: string, kinds: Parts, visit: (kind: RecordKind, id: string) => string | void) {
  const parts = text.split(separator);
  const kindOf = kinds(parts);
  return parts.map((part, i) => {
    const kind = kindOf[i];
    const id = part.trim();
    if (!kind || !id) return part;
    const next = visit(kind, id);
    return next === undefined ? part : part.replace(id, () => next);
  }).join(separator);
}

function walkFile(file: PbsFileText, visit: Visit): string {
  const { filename, text } = file;
  const base = pbsBaseName(filename);
  const isTeam = base === null && isFacilityTeam(text);
  const rules = base ? RULES[base] : isFacilityTrainers(text) ? FACILITY_TRAINERS : undefined;
  if (!rules && !isTeam) return text;
  let section = "";
  let changed = false;

  const lines = text.split("\n").map((raw) => {
    const comment = raw.indexOf("#");
    const content = comment < 0 ? raw : raw.slice(0, comment);
    if (!content.trim() || content.trim() === "\ufeff") return raw;
    const see = (key: string, defines = false) => (kind: RecordKind, id: string) =>
      visit({ filename, kind, id, section, key, defines });
    let next = content;

    const header = /^(\ufeff?\s*\[)(.*?)(\]\s*)$/.exec(content);
    if (header) {
      section = header[2].trim();
      if (rules?.header) {
        next = header[1] + mapParts(header[2], ",", rules.header, see("", rules.defines)) + header[3];
      }
    } else if (isTeam) {
      // SPECIES;ITEM;NATURE;EVS;MOVE,MOVE,MOVE,MOVE
      const parts = content.split(";");
      const kinds: (RecordKind | null)[] = ["species", "item", null, null, "move"];
      section = parts[0].trim();
      next = parts.map((part, i) => (kinds[i] ? mapParts(part, ",", every(kinds[i]!), see("")) : part)).join(";");
    } else {
      const field = /^(\s*(\w+)\s*=)(.*)$/s.exec(content);
      if (field) {
        const kinds = rules?.fields?.[field[2]];
        if (kinds) next = field[1] + mapParts(field[3], ",", kinds, see(field[2]));
      } else if (rules?.row) {
        next = mapParts(content, ",", rules.row, see(""));
      }
    }
    if (next === content) return raw;
    changed = true;
    return next + (comment < 0 ? "" : raw.slice(comment));
  });
  return changed ? lines.join("\n") : text;
}

export function findMentions(files: readonly PbsFileText[]): Mention[] {
  const mentions: Mention[] = [];
  for (const file of files) walkFile(file, (mention) => { mentions.push(mention); });
  return mentions;
}

/** Encounters and trainers can name a form: `SHELLOS_1` is form 1 of SHELLOS. */
export function speciesOfForm(id: string): string | null {
  return /^(.+)_\d+$/.exec(id)?.[1] ?? null;
}

export interface RenamePlan {
  writes: PbsFileText[];
  /** Everything that will change, the record itself included. */
  mentions: Mention[];
}

export function planRename(files: readonly PbsFileText[], kind: RecordKind, from: string, to: string): RenamePlan {
  if (!/^[A-Za-z_]\w*$/.test(to)) {
    throw new Error("An ID can only use letters, numbers and underscores, and can't start with a number.");
  }
  if (from === to) throw new Error("That is already its ID.");
  const defined = new Set(findMentions(files)
    .filter((mention) => mention.kind === kind && mention.defines).map((mention) => mention.id));
  if (defined.has(to)) throw new Error(`${to} is already used.`);
  const newId = (id: string) => {
    if (id === from) return to;
    const isForm = kind === "species" && !defined.has(id) && speciesOfForm(id) === from;
    return isForm ? to + id.slice(from.length) : undefined;
  };
  const mentions: Mention[] = [];
  const writes: PbsFileText[] = [];
  for (const file of files) {
    const text = walkFile(file, (mention) => {
      const next = mention.kind === kind ? newId(mention.id) : undefined;
      if (next !== undefined) mentions.push(mention);
      return next;
    });
    if (text !== file.text) writes.push({ filename: file.filename, text });
  }
  return { writes, mentions };
}
