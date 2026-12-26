import { readCsv, writeCsv } from "./csv";
import { cannotUse, codeChanges, type TextEntry } from "./texts";

const HEADINGS = ["ID", "Where", "Original", "Translation"];

export function describePlace({ place, kind }: TextEntry): string {
  const what = kind === "choice" ? ", choice" : "";
  switch (place.type) {
    case "event": return `${place.mapName}: ${place.eventName || `event ${place.eventId}`}${what}`;
    case "common": return `Common event: ${place.name || place.id}${what}`;
    case "pbs": return `${place.filename}: ${place.section}, ${place.field}`;
  }
}

export function writeTranslation(entries: readonly TextEntry[], pending: ReadonlyMap<string, string>): string {
  return writeCsv([HEADINGS, ...entries.map((entry) => [entry.id, describePlace(entry), entry.text, pending.get(entry.id) ?? ""])]);
}

export interface TranslationResult {
  /** New words by entry ID. */
  edits: Map<string, string>;
  blank: number;
  same: number;
  /** Rows whose original is not in the game, or is in it more than once and not where the row says. */
  unknown: string[];
  /** Rows that would break something, and why. */
  refused: { id: string; why: string }[];
  /** Accepted, but codes such as \PN are different. */
  codes: { id: string; lost: string[]; gained: string[] }[];
}

/** Match a finished spreadsheet with the game as it is now. */
export function readTranslation(text: string, entries: readonly TextEntry[]): TranslationResult {
  const [headings = [], ...rows] = readCsv(text);
  const column = (name: string) => headings.findIndex((heading) => heading.trim().toLowerCase() === name);
  const id = column("id"), original = column("original"), translation = column("translation");
  if (translation < 0 || (id < 0 && original < 0)) {
    throw new Error("The first row needs the headings ID, Original and Translation, as in the file you exported.");
  }
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const byText = new Map<string, TextEntry[]>();
  for (const entry of entries) byText.set(entry.text, [...byText.get(entry.text) ?? [], entry]);
  const result: TranslationResult = { edits: new Map(), blank: 0, same: 0, unknown: [], refused: [], codes: [] };
  for (const row of rows) {
    // Spreadsheets and chat tools like to add line breaks inside a cell.
    const to = (row[translation] ?? "").replace(/\s*[\r\n]+\s*/g, " ").trim();
    const from = original < 0 ? undefined : row[original] ?? "";
    if (!to) { result.blank++; continue; }
    const named = id < 0 ? undefined : byId.get((row[id] ?? "").trim());
    const alike = from === undefined ? [] : byText.get(from) ?? [];
    // The words decide. The ID says which, when several are the same, and an event may have moved since.
    const entry = named && (from === undefined || named.text === from) ? named : alike.length === 1 ? alike[0] : undefined;
    if (!entry) { result.unknown.push(from || row[id] || "?"); continue; }
    if (entry.text === to) { result.same++; continue; }
    const why = cannotUse(entry, to);
    if (why) { result.refused.push({ id: entry.id, why }); continue; }
    const { lost, gained } = codeChanges(entry.text, to);
    if (lost.length || gained.length) result.codes.push({ id: entry.id, lost, gained });
    result.edits.set(entry.id, to);
  }
  return result;
}
