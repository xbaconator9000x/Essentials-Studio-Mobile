/**
 * Snippets: pieces of events a person saved to use again. Commands name maps,
 * switches and other events by number, so a snippet keeps where it was made and
 * says what to look at when it is used anywhere else.
 */
import type { EventCommand } from "../types";
import { getEditableCommandRange, prepareCommandBlockPaste } from "../components/EventEditor/parts/commandHelpers";

export interface Snippet {
  id: string;
  name: string;
  /** The project it was made in, and the map, if it came from one. */
  project: string;
  mapId: number | null;
  commands: EventCommand[];
}

const STORE = "essentials-studio:snippets";
const MARK = "essentials-studio-snippet";
const MOST_COMMANDS = 2000;

/** Whole commands, at a new depth. Empty if any of them is incomplete. */
export function placeCommands(commands: EventCommand[], indent: number): EventCommand[] {
  const placed: EventCommand[] = [];
  for (let at = 0; at < commands.length;) {
    const range = getEditableCommandRange(commands, at);
    if (!range || range.start !== at) return [];
    const block = prepareCommandBlockPaste(commands.slice(at, range.end + 1), indent);
    if (!block.length) return [];
    placed.push(...block);
    at = range.end + 1;
  }
  return placed;
}

/** Everything on a page, without its closing row. */
export const pageCommands = (list: EventCommand[]) => placeCommands(list[list.length - 1]?.code === 0 ? list.slice(0, -1) : list, 0);

const isCommand = (value: unknown): value is EventCommand => {
  const { code, indent, parameters } = (value ?? {}) as Partial<EventCommand>;
  return Number.isInteger(code) && code! >= 0 && code! < 1000 && Number.isInteger(indent) && indent! >= 0 && indent! < 100 && Array.isArray(parameters);
};

function asSnippet(value: unknown): Snippet | null {
  const { id, name, project, mapId, commands } = (value ?? {}) as Partial<Snippet>;
  if (typeof name !== "string" || !name.trim() || !Array.isArray(commands) || !commands.length || commands.length > MOST_COMMANDS || !commands.every(isCommand)) return null;
  const whole = placeCommands(commands, 0);
  return whole.length ? {
    id: typeof id === "string" ? id : crypto.randomUUID(), name: name.trim().slice(0, 80), project: typeof project === "string" ? project : "",
    mapId: Number.isInteger(mapId) ? mapId! : null, commands: whole,
  } : null;
}

export function readSnippets(): Snippet[] {
  try {
    const all: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(all) ? all.map(asSnippet).filter((one) => one !== null) : [];
  } catch {
    return [];
  }
}

/** False when the device has no room for them. */
export function writeSnippets(snippets: readonly Snippet[]): boolean {
  try {
    localStorage.setItem(STORE, JSON.stringify(snippets));
    return true;
  } catch {
    return false;
  }
}

/** Text to send to someone else. It says nothing about the project it is from. */
export const shareSnippet = ({ name, commands }: Snippet) => JSON.stringify({ kind: MARK, name, commands });

/** A snippet from someone's text, whatever they wrote around it. */
export function receiveSnippet(shared: string): Snippet {
  const from = shared.indexOf(`{"kind":"${MARK}"`), to = shared.lastIndexOf("}");
  let found: Snippet | null = null;
  try { found = from < 0 ? null : asSnippet(JSON.parse(shared.slice(from, to + 1))); } catch { /* Cut short. */ }
  if (!found) throw new Error(from < 0 ? "There is no snippet in that text." : "That snippet is incomplete. Copy all of it and try again.");
  return { ...found, id: crypto.randomUUID(), project: "", mapId: null };
}

/** The numbers a snippet leans on, in plain words. */
export function leansOn(commands: readonly EventCommand[]): { project: string[]; map: string[] } {
  const project = new Set<string>(), map = new Set<string>();
  const event = (id: unknown) => { if (Number(id) > 0) map.add(`event ${Number(id)}`); };
  const range = (what: string, from: unknown, to: unknown) => project.add(from === to ? `${what} ${from}` : `${what}s ${from} to ${to}`);
  for (const { code, parameters: p } of commands) {
    if (code === 121) range("switch", p[0], p[1]);
    if (code === 122) { range("variable", p[0], p[1]); if (p[3] === 1) project.add(`variable ${p[4]}`); }
    if (code === 111 && p[0] === 0) project.add(`switch ${p[1]}`);
    if (code === 111 && p[0] === 1) { project.add(`variable ${p[1]}`); if (p[2] === 1) project.add(`variable ${p[3]}`); }
    if (code === 111 && p[0] === 6) event(p[1]);
    if (code === 117) project.add(`common event ${p[0]}`);
    if (code === 201) project.add(p[0] === 0 ? `map ${p[1]}` : `variables ${p[1]}, ${p[2]} and ${p[3]}`);
    if (code === 202 || code === 207 || code === 209) event(p[0]);
    if (code === 101 || code === 401) for (const [, id] of String(p[0]).matchAll(/\\v\[(\d+)\]/gi)) project.add(`variable ${id}`);
    if ([355, 655].includes(code) || (code === 111 && p[0] === 12)) {
      const source = String(code === 111 ? p[1] : p[0]);
      for (const [, what, id] of source.matchAll(/\$game_(switches|variables)\[(\d+)\]/g)) project.add(`${what.slice(0, -1).replace("switche", "switch")} ${id}`);
      for (const [, id] of source.matchAll(/\bpb[GS]et\((\d+)/g)) project.add(`variable ${id}`);
      for (const [, id] of source.matchAll(/\bget_(?:event|character)\((\d+)\)/g)) event(id);
    }
  }
  return { project: [...project], map: [...map] };
}
