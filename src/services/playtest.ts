/** Playing the real game from a test copy of the project (see src-tauri/src/commands/playtest.rs). */
import { Channel } from "@tauri-apps/api/core";
import type { ScriptEntry } from "../types";
import type { Target } from "./projectSearch";
import { isWebApp } from "./runtime";
import { invoke } from "./tauriApi";

export interface PlaytestSetup {
  /** Null opens the game as usual, at its title screen. */
  at: { mapId: number; x: number; y: number } | null;
  facing: 2 | 4 | 6 | 8;
  party: { species: string; level: number }[];
  items: { item: string; quantity: number }[];
  badges: number;
  switches: number[];
}
export interface PlaytestCopy { folder: string; bytes: number; engine: boolean }

/** What plays the game: a program with the project, the JoiPlay app, or nothing here, so it goes out as a ZIP. */
export type Player = "engine" | "joiplay" | "zip";
export const playerFor = (copy: PlaytestCopy | null): Player => isWebApp ? "zip"
  : /Android/i.test(navigator.userAgent) ? "joiplay" : copy && !copy.engine ? "zip" : "engine";

const startOf = ({ at, facing, party, items, badges, switches }: PlaytestSetup) => at && {
  ...at, facing, party: party.map(({ species, level }) => [species, level]), items: items.map(({ item, quantity }) => [item, quantity]), badges, switches,
};
export type PlaytestStart = ReturnType<typeof startOf>;
export const playtestStart = startOf;

export const playtestCopy = (projectPath: string) => invoke<PlaytestCopy>("playtest_copy", { projectPath });
export function preparePlaytest(projectPath: string, setup: PlaytestSetup, onProgress: (fraction: number) => void): Promise<string> {
  const progress = new Channel<{ done: number; total: number }>();
  progress.onmessage = ({ done, total }) => onProgress(total ? done / total : 1);
  return invoke<string>("prepare_playtest", { projectPath, start: startOf(setup), progress });
}
export const startPlaytest = (projectPath: string) => invoke<void>("start_playtest", { projectPath });
export const deletePlaytestCopy = (projectPath: string) => invoke<void>("delete_playtest_copy", { projectPath });

/** Something that went wrong in the game. */
export interface GameError {
  when: number;
  mapId: number;
  x: number;
  y: number;
  /** What Ruby or Essentials said, in one or two lines. */
  message: string;
  /** The event it happened in. */
  event: { id: number; mapId: number } | null;
  common: boolean;
  /** Where in the project's scripts, nearest first. */
  script: { name: string; line: number } | null;
  /** The script the event was running. */
  source: string;
  details: string;
}

/** Read what the helper wrote (see src-tauri/src/playtest/helper.rb), newest first. */
export function readGameErrors(text: string): GameError[] {
  const errors: GameError[] = [];
  for (const part of text.split(/^(?==== \d+ \d+ -?\d+ -?\d+ \S+$)/m)) {
    const head = /^=== (\d+) (\d+) (-?\d+) (-?\d+) (\S+)\n/.exec(part);
    if (!head) continue;
    const [, when, mapId, x, y, kind] = head;
    const [said = "", trace = ""] = part.slice(head[0].length).split(/^--- *$/m).map((piece) => piece.trim());
    const inEvent = /in event (\d+) \(coords [^)]*\), map (\d+)/i.exec(said);
    const cause = /^Exception: (\S+)\nMessage: ([\s\S]*?)(?=\n\n|\n\*\*\*|$)/m.exec(said);
    const source = /^\*\*\*Full script:\n([\s\S]*?)(?=\nBacktrace:|$)/m.exec(said)?.[1].trim() ?? "";
    // The first line from the game's own scripts, not from an event's or the helper's.
    const lines = `${/\nBacktrace:\n([\s\S]*)$/.exec(said)?.[1] ?? ""}\n${trace}`.split("\n");
    let script: GameError["script"] = null;
    for (const line of lines) {
      const place = /^(?:\d+:)?([^:[\]()<>]+):(\d+)(?::|$)/.exec(line.trim());
      if (!place) continue;
      script = { name: place[1].trim(), line: Number(place[2]) };
      break;
    }
    const message = cause ? cause[2].trim() : said.split("\n\n")[0];
    errors.push({
      when: Number(when) * 1000, mapId: Number(mapId), x: Number(x), y: Number(y),
      message: message || kind, event: inEvent && { id: Number(inEvent[1]), mapId: Number(inEvent[2]) },
      common: /in Common Event/i.test(said), script, source, details: [said, trace].filter(Boolean).join("\n\n"),
    });
  }
  return errors.reverse();
}

/** Where to go to fix it, if the project has the place. */
export function errorTarget(error: GameError, mapName: (id: number) => string | undefined, scripts: readonly ScriptEntry[]): Target | null {
  if (error.event && mapName(error.event.mapId) !== undefined) {
    return { type: "event", mapId: error.event.mapId, mapName: mapName(error.event.mapId)!, eventId: error.event.id, eventName: `Event ${error.event.id}`, page: 0 };
  }
  const script = error.script && scripts.find(({ title }) => title.trim() === error.script!.name);
  return script ? { type: "script", id: script.id, title: script.title, line: error.script!.line } : null;
}

const STORE = "essentials-studio:playtest";
const usual: PlaytestSetup = { at: null, facing: 2, party: [], items: [], badges: 0, switches: [] };

/** The choices made last time for this project. */
export function rememberedSetup(projectPath: string): PlaytestSetup {
  try {
    const kept = (JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, Partial<PlaytestSetup>>)[projectPath];
    return { ...usual, ...kept };
  } catch {
    return usual;
  }
}
export function rememberSetup(projectPath: string, setup: PlaytestSetup): void {
  try {
    const all = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Record<string, unknown>;
    localStorage.setItem(STORE, JSON.stringify({ ...all, [projectPath]: setup }));
  } catch { /* Only a convenience. */ }
}
