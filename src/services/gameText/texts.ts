/**
 * Every line a player can read, in one list, and how to write changed ones back.
 *
 * An entry's ID says exactly where it is, and an edit also carries the words it
 * was made from. If the game has moved on since, the edit is refused rather than
 * written over something else.
 */
import type { EventCommand, RpgEvent } from "../../types";
import { wrap } from "../eventMaker/commands";
import { replaceMultiLineBlock } from "../eventMultiLineEdit";
import { getTextLines } from "../eventTextLines";
import { pbsBaseName, type PbsFileText } from "../pbsFiles";
import { parsePbsText } from "../pbsText";
import type { ProjectScan } from "../projectScan";

export type TextKind = "message" | "choice" | "script" | "data";

export type TextPlace =
  | { type: "event"; mapId: number; mapName: string; eventId: number; eventName: string; page: number }
  | { type: "common"; id: number; name: string }
  | { type: "pbs"; filename: string; section: string; field: string };

export interface TextEntry {
  id: string;
  kind: TextKind;
  place: TextPlace;
  /** Position in the event's list of commands. */
  command: number;
  /** Which choice, or which piece of text in a script line. */
  part: number;
  text: string;
}

export interface TextEdit { entry: TextEntry; to: string }

/** A message as the game shows it: the lines it was split over become one. */
export function joinLines(lines: readonly string[]): string {
  return lines.reduce((all, line) => all === "" || line === "" || all.endsWith(" ") ? all + line : `${all} ${line}`, "");
}

// Text inside _INTL("..."), leaving out any that holds more than plain words.
const LITERAL = /(_I(?:NTL|SPRINTF)\(\s*")((?:[^"\\]|\\.)*)"/g;
const plain = (source: string) => !/\\[^\\"#]|(?<!\\)#[{$@]/.test(source.replace(/\\\\/g, ""));
const unescape = (source: string) => source.replace(/\\(["\\#])/g, "$1");
const escape = (text: string) => text.replace(/["\\]/g, "\\$&").replace(/#(?=[{$@])/g, "\\#");

function literals(source: string): { start: number; end: number; text: string }[] {
  return [...source.matchAll(LITERAL)].filter((match) => match[2].trim() && plain(match[2])).map((match) => {
    const start = match.index + match[1].length;
    return { start, end: start + match[2].length, text: unescape(match[2]) };
  });
}

type Found = Pick<TextEntry, "kind" | "command" | "part" | "text">;

/** The readable text in one list of commands. */
export function textsIn(list: readonly EventCommand[]): Found[] {
  const found: Found[] = [];
  const script = (command: number, source: unknown) => {
    if (typeof source === "string") literals(source).forEach(({ text }, part) => found.push({ kind: "script", command, part, text }));
  };
  for (let i = 0; i < list.length; i++) {
    const { code, parameters, indent } = list[i];
    if (code === 101) {
      let end = i + 1;
      while (list[end]?.code === 401 && list[end].indent === indent) end++;
      const text = joinLines(getTextLines(list[i], list.slice(i + 1, end)));
      if (text.trim()) found.push({ kind: "message", command: i, part: 0, text });
      i = end - 1;
    } else if (code === 102 && Array.isArray(parameters[0])) {
      parameters[0].forEach((choice, part) => {
        if (typeof choice === "string" && choice.trim()) found.push({ kind: "choice", command: i, part, text: choice });
      });
    } else if (code === 355 || code === 655) script(i, parameters[0]);
    else if (code === 111 && parameters[0] === 12) script(i, parameters[1]);
  }
  return found;
}

/** Put new words in a list of commands. Throws if the old ones are not there any more. */
export function changeTexts(list: readonly EventCommand[], edits: readonly { found: Found; to: string }[]): EventCommand[] {
  let next = [...list];
  const now = new Map(textsIn(list).map((found) => [`${found.command}.${found.part}.${found.kind}`, found.text]));
  // From the end, so that a message taking more or fewer lines does not move the ones still to do.
  const order = [...edits].sort((a, b) => b.found.command - a.found.command || b.found.part - a.found.part);
  for (const { found, to } of order) {
    const { command, part, kind, text } = found;
    if (now.get(`${command}.${part}.${kind}`) !== text) throw new Error("the text has changed since it was read");
    const target = next[command];
    if (kind === "message") {
      next = replaceMultiLineBlock(next, command, wrap(to), 401);
    } else if (kind === "choice") {
      const choices = [...target.parameters[0] as unknown[]];
      choices[part] = to;
      next[command] = { ...target, parameters: [choices, ...target.parameters.slice(1)] };
      // The branch below repeats the choice's words.
      for (let i = command + 1; i < next.length && next[i].indent >= target.indent; i++) {
        if (next[i].indent !== target.indent) continue;
        if (next[i].code === 402 && next[i].parameters[0] === part) {
          next[i] = { ...next[i], parameters: [part, to, ...next[i].parameters.slice(2)] };
          break;
        }
        if (next[i].code !== 402 && next[i].code !== 403) break;
      }
    } else {
      const at = target.code === 111 ? 1 : 0;
      const source = String(target.parameters[at]);
      const { start, end } = literals(source)[part];
      const parameters = [...target.parameters];
      parameters[at] = source.slice(0, start) + escape(to) + source.slice(end);
      next[command] = { ...target, parameters };
    }
  }
  return next;
}

/** Fields of game data that players read. A trainer's name is left out: it is also how events call them. */
const DATA_FIELDS: Record<string, readonly string[]> = {
  abilities: ["Name", "Description"],
  items: ["Name", "NamePlural", "PortionName", "PortionNamePlural", "Description", "HeldDescription"],
  map_metadata: ["Name"],
  moves: ["Name", "Description"],
  pokemon: ["Name", "FormName", "Category", "Pokedex"],
  pokemon_forms: ["FormName", "Category", "Pokedex"],
  ribbons: ["Name", "Description"],
  trainer_types: ["Name"],
  trainers: ["LoseText"],
  types: ["Name"],
};
/** The game takes these to the end of the line. Others stop at a comma. */
const LONG_FIELDS = new Set(["Description", "HeldDescription", "Pokedex", "LoseText"]);

interface DataLine { line: number; section: string; field: string; text: string; ordinal: number }

function dataLines({ filename, text }: PbsFileText): DataLine[] {
  const fields = DATA_FIELDS[pbsBaseName(filename) ?? ""];
  if (!fields) return [];
  const lines: DataLine[] = [];
  const repeats = new Map<string, number>();
  for (const section of parsePbsText(text).sections) {
    const again = repeats.get(section.header) ?? 0;
    repeats.set(section.header, again + 1);
    // Essentials keeps the last of a field written twice.
    const last = new Map(section.fields.filter(({ key }) => fields.includes(key)).map((field) => [field.key, field]));
    for (const { key, value, line } of last.values()) if (value) lines.push({ line, section: section.header, field: key, text: value, ordinal: again });
  }
  return lines;
}

const dataId = (filename: string, { section, field, ordinal }: DataLine) => `${filename}/${section}/${field}${ordinal ? `#${ordinal + 1}` : ""}`;

export function changeData(file: PbsFileText, edits: ReadonlyMap<string, TextEdit>): string {
  const pieces = file.text.split(/(\r?\n)/);
  const lines = new Map(dataLines(file).map((line) => [dataId(file.filename, line), line]));
  edits.forEach(({ entry, to }, id) => {
    const found = lines.get(id);
    if (!found || found.text !== entry.text) throw new Error("the text has changed since it was read");
    const raw = pieces[found.line * 2];
    const comment = /\s*#.*$/.exec(raw)?.[0] ?? /\s*$/.exec(raw)![0];
    pieces[found.line * 2] = `${/^[^=]*=[ \t]*/.exec(raw)![0]}${to}${comment}`;
  });
  return pieces.join("");
}

const pad = (value: number) => String(value).padStart(3, "0");

/** Every entry in the game, in the order maps are listed. */
export function gatherTexts(scan: Pick<ProjectScan, "maps" | "commonEvents">, pbs: readonly PbsFileText[]): TextEntry[] {
  const entries: TextEntry[] = [];
  const add = (prefix: string, place: TextPlace, list: readonly EventCommand[]) => {
    for (const found of textsIn(list)) {
      const part = found.kind === "message" ? "" : found.kind === "choice" ? `.${found.part + 1}` : `s${found.part + 1}`;
      entries.push({ ...found, place, id: `${prefix}-${found.command + 1}${part}` });
    }
  };
  for (const map of scan.maps) for (const event of map.events) event.pages.forEach((page, index) =>
    add(`Map${pad(map.id)}-${event.id}-${index + 1}`, { type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: index }, page.list));
  for (const event of scan.commonEvents) add(`Common${pad(event.id)}`, { type: "common", id: event.id, name: event.name }, event.list);
  for (const file of pbs) for (const line of dataLines(file)) entries.push({
    id: dataId(file.filename, line), kind: "data", command: line.line, part: 0, text: line.text,
    place: { type: "pbs", filename: file.filename, section: line.section, field: line.field },
  });
  return entries;
}

/** Why some words cannot go where they are meant to, or null. */
export function cannotUse(entry: TextEntry, to: string): string | null {
  if (!to.trim()) return "It cannot be empty.";
  if (/[\r\n]/.test(to)) return "It has to stay on one line.";
  if (entry.place.type === "pbs") {
    if (to.includes("#")) return "Game data cannot hold a #.";
    if (!LONG_FIELDS.has(entry.place.field) && /[,"]/.test(to)) return "A name cannot hold a comma or quotation mark.";
  }
  return null;
}

// \PN, \v[1], \c[2], \| and the like, <b>, and the {1} of a script. A line break
// (\n) is left out: words may well need theirs elsewhere, and it runs into the
// next word, as in "Hello!\nHow are you?".
const CODES = /\\(?:n\[\d+\]|(?!n)[a-z]+\[[^\]]*\]|(?:pog|pg|pn|pm|wtnp|wt|wd|wm|wu|op|cl|cn|pt|sh|[bgr1])|[.|!^$<>])|<\/?[a-z][a-z0-9]*(?:=[^>]*)?>|\{\d+\}/gi;
export const codesIn = (text: string) => (text.match(CODES) ?? []).map((code) => code.toLowerCase());

/** Codes that were in the old words and are not in the new ones, and the other way round. */
export function codeChanges(from: string, to: string): { lost: string[]; gained: string[] } {
  const take = (codes: string[], away: string[]) => {
    const left = [...away];
    return codes.filter((code) => { const at = left.indexOf(code); if (at < 0) return true; left.splice(at, 1); return false; });
  };
  const before = codesIn(from), after = codesIn(to);
  return { lost: take(before, after), gained: take(after, before) };
}

/** An event with some of its words changed. */
export function changeEvent(event: RpgEvent, edits: readonly TextEdit[]): RpgEvent {
  return {
    ...event,
    pages: event.pages.map((page, index) => {
      const here = edits.filter(({ entry }) => entry.place.type === "event" && entry.place.page === index);
      return here.length ? { ...page, list: changeTexts(page.list, here.map(({ entry, to }) => ({ found: entry, to }))) } : page;
    }),
  };
}

/** Move edits onto a fresh list of entries. Those whose words are no longer to be found are counted as lost. */
export function carryEdits(edits: ReadonlyMap<string, string>, before: ReadonlyMap<string, TextEntry>, fresh: readonly TextEntry[]): { edits: Map<string, string>; lost: number } {
  const byId = new Map(fresh.map((entry) => [entry.id, entry]));
  const carried = new Map<string, string>();
  let lost = 0;
  edits.forEach((to, id) => {
    const was = before.get(id)!;
    const here = byId.get(id);
    const alike = here?.text === was.text ? [here] : fresh.filter(({ text, kind }) => text === was.text && kind === was.kind);
    if (alike.length === 1) carried.set(alike[0].id, to);
    else lost++;
  });
  return { edits: carried, lost };
}

export interface FindReplace { find: string; replace: string; matchCase: boolean; wholeWords: boolean }

export function replaceIn(text: string, { find, replace, matchCase, wholeWords }: FindReplace): string {
  if (!find) return text;
  const word = "[\\p{L}\\p{N}_]";
  const pattern = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(wholeWords ? `(?<!${word})${pattern}(?!${word})` : pattern, matchCase ? "gu" : "giu"), () => replace);
}
