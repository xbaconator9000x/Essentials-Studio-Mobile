import type { EventCommand, RpgEvent, ScriptData } from "../types";
import type { RpgCommonEvent } from "../types/rpgTypes";
import { boundedAsyncMap } from "./boundedAsyncMap";
import { loadAllScriptSources, loadDatabase, loadMapEvents } from "./tauriApi";

export interface ScannedMap {
  id: number;
  name: string;
  width: number;
  height: number;
  bgm?: string;
  bgs?: string;
  events: RpgEvent[];
}

/** Everything in the project that holds commands or code, read from disk. */
export interface ProjectScan {
  maps: ScannedMap[];
  commonEvents: RpgCommonEvent[];
  scripts: ScriptData[];
  /** Parts that could not be read. */
  problems: { mapId?: number; message: string }[];
}

export async function scanProject(
  projectPath: string, mapInfos: Record<number, { name: string }>,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<ProjectScan> {
  const ids = Object.keys(mapInfos).map(Number).sort((a, b) => a - b);
  const problems: ProjectScan["problems"] = [];
  let done = 0;
  const maps = await boundedAsyncMap(ids, 3, async (id): Promise<ScannedMap | null> => {
    const name = mapInfos[id].name;
    try {
      return { id, name, ...await loadMapEvents(projectPath, id) };
    } catch (error) {
      problems.push({ mapId: id, message: `Map ${id} (${name}) could not be read: ${String(error)}` });
      return null;
    } finally {
      onProgress(++done, ids.length);
    }
  });
  const read = async <T,>(what: string, load: () => Promise<T[]>): Promise<T[]> => {
    try {
      return await load();
    } catch (error) {
      problems.push({ message: `${what} could not be read: ${String(error)}` });
      return [];
    }
  };
  const commonEvents = await read("Common events", async () => {
    const list = await loadDatabase(projectPath, "CommonEvents.rxdata");
    return (list as (RpgCommonEvent | null)[]).filter((event): event is RpgCommonEvent => !!event);
  });
  const scripts = await read("Scripts", () => loadAllScriptSources(projectPath));
  return { maps: maps.filter((map) => map !== null), commonEvents, scripts, problems };
}

export type Place =
  | { type: "event"; mapId: number; mapName: string; eventId: number; eventName: string; page: number; command?: number }
  | { type: "common"; id: number; name: string; command?: number }
  | { type: "script"; id: number; title: string; line: number };

type ListVisitor = (list: readonly EventCommand[], at: (command?: number) => Place) => void;

/** Visit every command list on maps and in common events. */
export function eachCommandList(scan: ProjectScan, visit: ListVisitor): void {
  for (const map of scan.maps) {
    for (const event of map.events) {
      event.pages.forEach((page, index) => visit(page.list, (command) => ({
        type: "event", mapId: map.id, mapName: map.name, eventId: event.id, eventName: event.name, page: index, command,
      })));
    }
  }
  for (const event of scan.commonEvents) {
    visit(event.list, (command) => ({ type: "common", id: event.id, name: event.name, command }));
  }
}

export interface TextRun {
  text: string;
  /** Index of the command that begins this run. */
  command: number;
  kind: "dialogue" | "script" | "comment";
}

const RUNS: Record<number, { next: number; kind: TextRun["kind"] }> = {
  101: { next: 401, kind: "dialogue" }, 108: { next: 408, kind: "comment" }, 355: { next: 655, kind: "script" },
};

/** Text in a command list, with split lines joined back together. */
export function textRuns(list: readonly EventCommand[]): TextRun[] {
  const runs: TextRun[] = [];
  const add = (kind: TextRun["kind"], command: number, text: unknown) => {
    if (typeof text === "string" && text.trim()) runs.push({ kind, command, text });
  };
  for (let i = 0; i < list.length; i++) {
    const { code, parameters } = list[i];
    const run = RUNS[code];
    if (run) {
      const lines = [parameters[0]];
      const start = i;
      while (list[i + 1]?.code === run.next) lines.push(list[++i].parameters[0]);
      add(run.kind, start, lines.map((line) => String(line ?? "")).join("\n").trim());
    } else if (code === 102 && Array.isArray(parameters[0])) {
      add("dialogue", i, parameters[0].join(" / "));
    } else if (code === 111 && parameters[0] === 12) {
      add("script", i, parameters[1]);
    } else if (code === 209) {
      const steps = (parameters[1] as { list?: EventCommand[] } | undefined)?.list ?? [];
      for (const step of steps) if (step.code === 45) add("script", i, step.parameters[0]);
    }
  }
  return runs;
}
