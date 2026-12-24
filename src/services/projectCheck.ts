import type { MapInfo } from "../types";
import { filesFor, pbsBaseName } from "./pbsFiles";
import type { PbsFileText } from "./pbsFiles";
import { normalizePbsHeader, parsePbsText, assertCurrentPbsLayout } from "./pbsText";
import { findMentions, KIND_BASE, speciesOfForm } from "./pbsReferences";
import type { RecordKind } from "./pbsReferences";
import { eachCommandList, textRuns } from "./projectScan";
import type { ProjectScan } from "./projectScan";
import { describeTarget } from "./projectSearch";
import type { Target } from "./projectSearch";
import { listPbsFiles, readRawPbsFile } from "./tauriApi";

/** PBS files the game reads, leaving out ones it ignores such as backups in v20. */
export async function loadAllPbs(projectPath: string): Promise<PbsFileText[]> {
  const all = await listPbsFiles(projectPath);
  const used = all.filter((name) => {
    const base = pbsBaseName(name);
    return base === null || filesFor(base, all).includes(name);
  });
  // A file with an unusual name can't be opened here.
  const texts = await Promise.all(used.map((filename) =>
    readRawPbsFile(projectPath, filename).then((text) => ({ filename, text }), () => null)));
  return texts.filter((file) => file !== null);
}

export interface Problem {
  /** An error stops the game compiling or breaks an event. */
  severity: "error" | "warning";
  title: string;
  /** Every place it happens, the first being where to go. */
  targets: Target[];
  detail?: string;
}

const KIND_NAME: Record<RecordKind, string> = {
  species: "Pokémon", move: "move", item: "item", ability: "ability", type: "type", trainerType: "trainer type",
};

/** Files Essentials reads loosely: a bad ID there is skipped, not fatal. */
const LENIENT = new Set<string | null>([null, "shadow_pokemon", "phone"]);

class Problems {
  private byTitle = new Map<string, Problem>();

  add(severity: Problem["severity"], title: string, target?: Target, detail?: string) {
    const known = this.byTitle.get(title);
    if (!known) {
      this.byTitle.set(title, { severity, title, targets: target ? [target] : [], detail });
      return;
    }
    if (severity === "error") known.severity = "error";
    if (target && !known.targets.some((other) => describeTarget(other) === describeTarget(target))) known.targets.push(target);
  }

  list(): Problem[] {
    const order = (problem: Problem) => (problem.severity === "error" ? 0 : 1);
    return [...this.byTitle.values()].sort((a, b) => order(a) - order(b));
  }
}

interface Known {
  ids: Record<RecordKind, Set<string>>;
  trainers: Set<string>;
}

function isKnown(known: Known, kind: RecordKind, id: string): boolean {
  if (known.ids[kind].has(id)) return true;
  return kind === "species" && known.ids.species.has(speciesOfForm(id) ?? "");
}

function checkPbs(files: readonly PbsFileText[], mapIds: Set<number>, problems: Problems): Known | null {
  try {
    for (const { filename, text } of files) {
      if (filename === "pokemon.txt") assertCurrentPbsLayout(filename, text, parsePbsText(text));
    }
  } catch {
    problems.add("warning", "Game data was not checked: this project uses the PBS layout from Essentials v19 or older");
    return null;
  }

  const mentions = findMentions(files);
  const ids = Object.fromEntries(Object.keys(KIND_BASE).map((kind) => [kind, new Set<string>()])) as Known["ids"];
  for (const mention of mentions) if (mention.defines) ids[mention.kind].add(mention.id);
  const known: Known = { ids, trainers: new Set() };
  for (const { filename, kind, id, section, defines } of mentions) {
    // Without a list to compare with, every mention would look wrong.
    if (defines || !ids[kind].size || isKnown(known, kind, id)) continue;
    problems.add(LENIENT.has(pbsBaseName(filename)) ? "warning" : "error",
      `Unknown ${KIND_NAME[kind]} ${id}`, { type: "pbs", filename, section });
  }

  for (const { filename, text } of files) {
    const base = pbsBaseName(filename);
    const { sections } = parsePbsText(text);
    if (base === null || !sections.length) continue;
    const seen = new Set<string>();
    for (const { header, fields } of sections) {
      const key = normalizePbsHeader(header);
      const target: Target = { type: "pbs", filename, section: header };
      if (seen.has(key) && base !== "battle_facility_lists") problems.add("error", `[${header}] appears twice in ${filename}`, target);
      seen.add(key);

      const mapId = Number(key.split(",")[0]);
      if ((base === "encounters" || base === "map_metadata") && !mapIds.has(mapId)) {
        const what = base === "encounters" ? "Encounters" : "Map settings";
        problems.add("warning", `${what} for maps that do not exist`, target);
      }
      if (base === "trainers") {
        known.trainers.add(key);
        const team = fields.filter((field) => field.key === "Pokemon").length;
        if (!team) problems.add("error", `Trainer ${header} has no Pokémon`, target);
      }
      for (const { key: name, value } of fields) {
        if (!["Home", "HealingSpot", "DiveMap", "FlySpot"].includes(name)) continue;
        const to = parseInt(value, 10);
        if (to && !mapIds.has(to)) problems.add("error", `${name} in ${filename} points to map ${to}, which does not exist`, target);
      }
    }
  }
  for (const { filename, text } of files) {
    if (pbsBaseName(filename) !== "map_connections") continue;
    for (const line of text.split(/\r?\n/)) {
      const parts = line.replace(/#.*$/, "").split(",");
      if (parts.length < 6) continue;
      for (const id of [parseInt(parts[0], 10), parseInt(parts[3], 10)]) {
        if (!mapIds.has(id)) {
          problems.add("error", `A map connection uses map ${id}, which does not exist`, { type: "pbs", filename, section: "" });
        }
      }
    }
  }
  return known;
}

/** Calls whose first argument is a record, by kind. */
const CALLS: [RegExp, RecordKind][] = [
  [/\b(?:pbWildBattle(?:Core)?|WildBattle\.start|pbAddPokemon(?:Silent)?|pbAddToParty(?:Silent)?|pbAddForeignPokemon|pbGenerateEgg)\b\s*\(?\s*:(\w+)/g, "species"],
  [/\b(?:pbItemBall|pbReceiveItem|pbStoreItem|pbGetKeyItem)\b\s*\(?\s*:(\w+)/g, "item"],
  [/\$(?:bag|PokemonBag)\.\w+[?!]?\s*\(?\s*:(\w+)/g, "item"],
];
const MART = /\bpbPokemonMart\b\s*\(?\s*\[([^\]]*)\]/g;
// Arguments may run on over lines that end with a comma.
const TRAINER_BATTLE = /\b(?:TrainerBattle\.start|pbTrainerBattle)\b((?:[^\n]*,[ \t]*\n)*[^\n]*)/g;
const WILD_PAIRS = /\bWildBattle\.start\b((?:[^\n]*,[ \t]*\n)*[^\n]*)/g;

/** Records that a piece of event script relies on. */
export function scriptMentions(code: string): { kind: RecordKind; id: string }[] {
  const text = code.replace(/#(?!\{).*$/gm, "");
  const found = CALLS.flatMap(([call, kind]) => [...text.matchAll(call)].map((match) => ({ kind, id: match[1] })));
  for (const [, stock] of text.matchAll(MART)) {
    for (const [, id] of stock.matchAll(/:(\w+)/g)) found.push({ kind: "item", id });
  }
  // Double wild battles name each Pokémon with its level.
  for (const [, args] of text.matchAll(WILD_PAIRS)) {
    for (const [, id] of args.matchAll(/:(\w+)\s*,\s*\d+/g)) {
      if (!found.some((other) => other.kind === "species" && other.id === id)) found.push({ kind: "species", id });
    }
  }
  return found;
}

export function scriptTrainers(code: string): { type: string; name: string; version: number }[] {
  const text = code.replace(/#(?!\{).*$/gm, "");
  return [...text.matchAll(TRAINER_BATTLE)].flatMap(([, args]) =>
    [...args.matchAll(/:(\w+)\s*,\s*"([^"]*)"(?:\s*,\s*(\d+))?/g)]
      .map(([, type, name, version]) => ({ type, name, version: Number(version ?? 0) })));
}

function checkEvents(scan: ProjectScan, known: Known | null, mapIds: Set<number>, characters: Set<string> | null, problems: Problems) {
  const maps = new Map(scan.maps.map((map) => [map.id, map]));
  const commons = new Set(scan.commonEvents.map((event) => event.id));

  eachCommandList(scan, (list, at) => {
    list.forEach(({ code, parameters: p }, index) => {
      if (code === 201 && p[0] === 0) {
        const id = Number(p[1]);
        const map = maps.get(id);
        if (!mapIds.has(id)) problems.add("error", `Transfer to map ${id}, which does not exist`, at(index));
        else if (map && (Number(p[2]) >= map.width || Number(p[3]) >= map.height)) {
          problems.add("error", `Transfer to ${p[2]}, ${p[3]}, outside ${map.name} (map ${id})`, at(index));
        }
      } else if (code === 117 && commons.size && !commons.has(Number(p[0]))) {
        problems.add("error", `Common event ${p[0]} is called but does not exist`, at(index));
      }
    });
    if (!known) return;
    for (const run of textRuns(list)) {
      if (run.kind !== "script") continue;
      for (const { kind, id } of scriptMentions(run.text)) {
        if (known.ids[kind].size && !isKnown(known, kind, id)) problems.add("error", `Unknown ${KIND_NAME[kind]} ${id}`, at(run.command));
      }
      for (const { type, name, version } of scriptTrainers(run.text)) {
        if (!known.ids.trainerType.has(type)) problems.add("error", `Unknown trainer type ${type}`, at(run.command));
        else if (!known.trainers.has(normalizePbsHeader(`${type},${name},${version}`))) {
          problems.add("error", `No trainer ${type} "${name}"${version ? ` version ${version}` : ""} in trainers.txt`, at(run.command));
        }
      }
    }
  });

  if (!characters) return;
  for (const map of scan.maps) {
    for (const event of map.events) {
      event.pages.forEach((page, index) => {
        const name = page.graphic.character_name;
        if (!name || characters.has(name.toLowerCase())) return;
        problems.add("warning", `Missing character graphic ${name}`,
          { type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: index });
      });
    }
  }
}

export function checkProject(
  scan: ProjectScan, pbs: readonly PbsFileText[], mapInfos: Record<number, MapInfo>, characters: readonly string[] | null,
): Problem[] {
  const problems = new Problems();
  for (const { message } of scan.problems) problems.add("error", message);
  const mapIds = new Set(Object.keys(mapInfos).map(Number));
  const known = checkPbs(pbs, mapIds, problems);
  const names = characters && new Set(characters.map((name) => name.replace(/\.\w{3,4}$/, "").toLowerCase()));
  checkEvents(scan, known, mapIds, names, problems);
  return problems.list();
}
