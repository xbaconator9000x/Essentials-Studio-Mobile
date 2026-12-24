import type { EventCommand, EventCondition } from "../types";
import type { PbsFileText } from "./pbsFiles";
import { eachCommandList, textRuns } from "./projectScan";
import type { Place, ProjectScan } from "./projectScan";

export type SearchKind = "text" | "switch" | "variable" | "common" | "map";

/** Somewhere to jump to from a result. */
export type Target = Place | { type: "pbs"; filename: string; section: string };

export interface SearchResult {
  target: Target;
  /** What was found there, in a few words. */
  what: string;
  snippet?: string;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** The part of a long text around the match. */
function excerpt(text: string, at: number, length: number): string {
  const start = Math.max(0, at - 40);
  const end = Math.min(text.length, at + length + 80);
  return oneLine(`${start ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`);
}

export function searchText(scan: ProjectScan, pbs: readonly PbsFileText[], query: string): SearchResult[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [];
  const results: SearchResult[] = [];
  const find = (text: string) => text.toLocaleLowerCase().indexOf(needle);

  for (const map of scan.maps) {
    for (const event of map.events) {
      if (find(event.name) < 0) continue;
      results.push({
        target: { type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: 0 },
        what: "Event name",
      });
    }
  }
  const labels = { dialogue: "Dialogue", script: "Script", comment: "Comment" };
  eachCommandList(scan, (list, at) => {
    for (const run of textRuns(list)) {
      // Dialogue is split over lines to fit the box, so a phrase can span two.
      const text = run.kind === "dialogue" ? oneLine(run.text) : run.text;
      const index = find(text);
      if (index >= 0) results.push({ target: at(run.command), what: labels[run.kind], snippet: excerpt(text, index, needle.length) });
    }
  });
  for (const script of scan.scripts) {
    script.source.split("\n").forEach((line, index) => {
      if (find(line) >= 0) {
        results.push({ target: { type: "script", id: script.id, title: script.title, line: index + 1 }, what: `Line ${index + 1}`, snippet: oneLine(line) });
      }
    });
  }
  for (const { filename, text } of pbs) {
    let section = "";
    for (const line of text.split(/\r?\n/)) {
      const header = /^\s*\[(.*?)\]/.exec(line);
      if (header) section = header[1].trim();
      if (/^\s*#/.test(line) || find(line) < 0) continue;
      results.push({ target: { type: "pbs", filename, section }, what: filename, snippet: excerpt(line, find(line), needle.length) });
    }
  }
  return results;
}

/** How one command uses a switch, variable, common event or map, if it does. */
function commandUse(kind: SearchKind, id: number, { code, parameters: p }: EventCommand): string | null {
  const within = Number(p[0]) <= id && id <= Number(p[1]);
  if (kind === "switch") {
    if (code === 111 && p[0] === 0 && p[1] === id) return "Checked by a condition";
    if (code === 121 && within) return p[2] === 0 ? "Turned on" : "Turned off";
  } else if (kind === "variable") {
    if (code === 111 && p[0] === 1 && (p[1] === id || (p[2] === 1 && p[3] === id))) return "Checked by a condition";
    if (code === 122 && within) return "Changed";
    if (code === 122 && p[3] === 1 && p[4] === id) return "Copied to another variable";
    if (code === 103 && p[0] === id) return "Set by number input";
    if (code === 105 && p[0] === id) return "Set by button input";
    if (code === 201 && p[0] === 1 && p.slice(1, 4).includes(id)) return "Used as a transfer destination";
    if (code === 202 && p[1] === 1 && p.slice(2, 5).includes(id)) return "Used as an event position";
    if ((code === 231 || code === 232) && p[3] === 1 && p.slice(4, 6).includes(id)) return "Used as a picture position";
  } else if (kind === "common") {
    if (code === 117 && p[0] === id) return "Called";
  } else if (kind === "map") {
    if (code === 201 && p[0] === 0 && p[1] === id) return `Transfers to ${p[2]}, ${p[3]}`;
  }
  return null;
}

function pageUse(kind: SearchKind, id: number, c: EventCondition): string | null {
  if (kind === "switch" && ((c.switch1_valid && c.switch1_id === id) || (c.switch2_valid && c.switch2_id === id))) {
    return "Page condition";
  }
  return kind === "variable" && c.variable_valid && c.variable_id === id ? "Page condition" : null;
}

const CODE_USE: Partial<Record<SearchKind, (id: number) => RegExp>> = {
  switch: (id) => new RegExp(`\\$game_switches\\[\\s*${id}\\s*\\]`),
  variable: (id) => new RegExp(`\\$game_variables\\[\\s*${id}\\s*\\]|\\bpb[GS]et\\(\\s*${id}\\s*[,)]`),
  common: (id) => new RegExp(`\\bpbCommonEvent\\(\\s*${id}\\s*\\)`),
};

/** Every place that reads or changes a numbered thing. */
export function searchUses(scan: ProjectScan, kind: Exclude<SearchKind, "text">, id: number): SearchResult[] {
  const results: SearchResult[] = [];
  const inCode = CODE_USE[kind]?.(id);
  for (const map of scan.maps) {
    for (const event of map.events) {
      event.pages.forEach((page, index) => {
        const what = pageUse(kind, id, page.condition);
        if (what) {
          results.push({
            target: { type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: index },
            what,
          });
        }
      });
    }
  }
  if (kind === "switch") {
    for (const event of scan.commonEvents) {
      if (event.trigger > 0 && event.switch_id === id) {
        results.push({ target: { type: "common", id: event.id, name: event.name }, what: "Starts this common event" });
      }
    }
  }
  eachCommandList(scan, (list, at) => {
    list.forEach((command, index) => {
      const what = commandUse(kind, id, command);
      if (what) results.push({ target: at(index), what });
    });
    for (const run of textRuns(list)) {
      if (kind === "variable" && run.kind === "dialogue" && new RegExp(`\\\\v\\[${id}\\]`, "i").test(run.text)) {
        results.push({ target: at(run.command), what: "Shown in dialogue", snippet: excerpt(run.text, 0, 0) });
      }
      const match = run.kind === "script" ? inCode?.exec(run.text) : null;
      if (match) results.push({ target: at(run.command), what: "Script", snippet: excerpt(run.text, match.index, match[0].length) });
    }
  });
  if (inCode) {
    for (const script of scan.scripts) {
      script.source.split("\n").forEach((line, index) => {
        if (inCode.test(line)) {
          results.push({ target: { type: "script", id: script.id, title: script.title, line: index + 1 }, what: `Line ${index + 1}`, snippet: oneLine(line) });
        }
      });
    }
  }
  return results;
}

/** Code and event script that names a record, such as `:PIKACHU`. PBS files are not included. */
export function searchId(scan: ProjectScan, id: string): SearchResult[] {
  const named = new RegExp(`[:"']${id}(?!\\w)`);
  const results: SearchResult[] = [];
  eachCommandList(scan, (list, at) => {
    for (const run of textRuns(list)) {
      const match = run.kind === "dialogue" ? null : named.exec(run.text);
      if (match) results.push({ target: at(run.command), what: run.kind === "comment" ? "Comment" : "Script", snippet: excerpt(run.text, match.index, id.length) });
    }
  });
  for (const script of scan.scripts) {
    script.source.split("\n").forEach((line, index) => {
      if (named.test(line)) {
        results.push({ target: { type: "script", id: script.id, title: script.title, line: index + 1 }, what: `Line ${index + 1}`, snippet: oneLine(line) });
      }
    });
  }
  return results;
}

/** A place's name for a results list. */
export function describeTarget(target: Target): string {
  switch (target.type) {
    case "event": {
      const page = target.page ? `, page ${target.page + 1}` : "";
      return `${target.mapName} (map ${target.mapId}) › ${target.eventName || `Event ${target.eventId}`}${page}`;
    }
    case "common": return `Common event ${target.id}: ${target.name || "unnamed"}`;
    case "script": return `Script: ${target.title || "untitled"}`;
    case "pbs": return target.section ? `[${target.section}]` : target.filename;
  }
}
