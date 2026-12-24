import type { EncounterEntry, EncounterTable } from "../types/pbsEntityTypes";
import type { PbsFileText } from "./pbsFiles";

/**
 * encounters.txt has its own layout: a map header, encounter types with an
 * optional chance per step, then species rows. As with other PBS files, saving
 * rewrites only the tables that changed.
 */

interface TableLines { line: number; slots: number[] }
interface EntryLines { line: number; end: number; tables: TableLines[] }

export function parseEncounters(text: string): { entries: EncounterEntry[]; positions: EntryLines[] } {
  const entries: EncounterEntry[] = [];
  const positions: EntryLines[] = [];
  text.split(/\r?\n/).forEach((raw, line) => {
    const content = raw.replace(/^\ufeff/, "").replace(/\s*#.*$/, "").trim();
    if (!content) return;
    const header = /^\[\s*(\d+)\s*(?:,\s*(\d+)\s*)?\]$/.exec(content);
    if (header) {
      const mapId = parseInt(header[1], 10);
      const mapVersion = header[2] ? parseInt(header[2], 10) || undefined : undefined;
      entries.push({ mapId, mapVersion, mapName: `Map ${mapId}`, tables: [] });
      positions.push({ line, end: line, tables: [] });
      return;
    }
    const entry = entries[entries.length - 1];
    const position = positions[positions.length - 1];
    if (!entry) return;
    const parts = content.split(",").map((part) => part.trim());
    const table = entry.tables[entry.tables.length - 1];
    if (/^\d+$/.test(parts[0])) {
      if (!table || parts.length < 3) return;
      const minLevel = parseInt(parts[2], 10);
      table.slots.push({
        probability: parseInt(parts[0], 10), species: parts[1], minLevel,
        maxLevel: parts[3] ? parseInt(parts[3], 10) : minLevel,
      });
      position.tables[position.tables.length - 1].slots.push(line);
    } else {
      entry.tables.push({ type: parts[0], density: parts[1] ? parseInt(parts[1], 10) : undefined, slots: [] });
      position.tables.push({ line, slots: [] });
    }
    position.end = line;
  });
  return { entries, positions };
}

export const encounterKey = (entry: { mapId: number; mapVersion?: number }) =>
  entry.mapVersion ? `${entry.mapId},${entry.mapVersion}` : String(entry.mapId);

const typeLine = (table: EncounterTable) =>
  table.density ? `${table.type},${table.density}` : table.type;

const slotLines = (table: EncounterTable) => table.slots.map((slot) =>
  `    ${slot.probability},${slot.species},${slot.minLevel}${slot.maxLevel === slot.minLevel ? "" : `,${slot.maxLevel}`}`);

function check(entry: EncounterEntry): void {
  const where = `Map ${entry.mapId}`;
  for (const table of entry.tables) {
    if (!table.slots.length) throw new Error(`${where}: ${table.type} has no Pokémon. Add one or remove the table.`);
    for (const slot of table.slots) {
      if (!/^\w+$/.test(slot.species)) throw new Error(`${where}: choose a Pokémon for every ${table.type} row.`);
      if (slot.minLevel > slot.maxLevel) {
        throw new Error(`${where}: ${slot.species} in ${table.type} has a lowest level above its highest.`);
      }
    }
  }
}

/** Maps from every encounter file. A later file's list replaces an earlier one. */
export function combineEncounters(files: readonly PbsFileText[]): EncounterEntry[] {
  const result = new Map<string, EncounterEntry>();
  files.forEach(({ filename, text }, index) => {
    for (const entry of parseEncounters(text).entries) {
      const key = encounterKey(entry);
      result.delete(key);
      result.set(key, { ...entry, sourceFile: index ? filename : undefined });
    }
  });
  return [...result.values()];
}

export function mergeEncounterFiles(files: readonly PbsFileText[], edited: readonly EncounterEntry[]) {
  const shownFrom = new Map(combineEncounters(files).map((entry) => [encounterKey(entry), entry.sourceFile]));
  const kept = new Set(edited.map(encounterKey));
  if (kept.size !== edited.length) throw new Error("Two encounter lists use the same map and version");
  return files.map(({ filename, text }, index) => {
    const source = index ? filename : undefined;
    // A replaced list is left alone unless the map's encounters were deleted.
    const isReplaced = (key: string) => shownFrom.has(key) && shownFrom.get(key) !== source && kept.has(key);
    const merged = mergeEncounters(text, edited.filter((entry) => entry.sourceFile === source), isReplaced);
    return { filename, text: merged, changed: merged !== text };
  });
}

function mergeEncounters(
  text: string, edited: readonly EncounterEntry[], leaveAlone: (key: string) => boolean,
): string {
  const { entries: before, positions } = parseEncounters(text);
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const replaced = new Map<number, string>();
  const deleted = new Set<number>();
  const inserted = new Map<number, string[]>();
  const insertAfter = (line: number, added: string[]) =>
    inserted.set(line, [...(inserted.get(line) ?? []), ...added]);

  const editedByKey = new Map(edited.map((entry) => [encounterKey(entry), entry]));
  const known = new Set<string>();

  before.forEach((old, index) => {
    const key = encounterKey(old);
    if (leaveAlone(key)) return;
    known.add(key);
    const position = positions[index];
    const entry = editedByKey.get(key);
    if (!entry) {
      for (let line = position.line; line <= position.end; line++) deleted.add(line);
      if (/^#-{3,}/.test(lines[position.end + 1] ?? "")) deleted.add(position.end + 1);
      return;
    }
    if (JSON.stringify(old.tables) === JSON.stringify(entry.tables)) return;
    check(entry);
    old.tables.forEach((oldTable, t) => {
      const at = position.tables[t];
      const table = entry.tables.find((candidate) => candidate.type === oldTable.type);
      if (!table) {
        [at.line, ...at.slots].forEach((line) => deleted.add(line));
        return;
      }
      if ((oldTable.density || undefined) !== (table.density || undefined)) {
        const comment = /\s*#.*$/.exec(lines[at.line])?.[0] ?? "";
        replaced.set(at.line, typeLine(table) + comment);
      }
      const rows = slotLines(table);
      const oldRows = slotLines(oldTable);
      at.slots.forEach((line, i) => {
        if (i >= rows.length) deleted.add(line);
        else if (rows[i] !== oldRows[i]) replaced.set(line, rows[i]);
      });
      if (rows.length > at.slots.length) insertAfter(at.slots[at.slots.length - 1] ?? at.line, rows.slice(at.slots.length));
    });
    const added = entry.tables.filter((table) => !old.tables.some((other) => other.type === table.type));
    if (added.length) insertAfter(position.end, added.flatMap((table) => [typeLine(table), ...slotLines(table)]));
  });

  const appended: string[] = [];
  for (const entry of edited) {
    if (known.has(encounterKey(entry)) || !entry.tables.length) continue;
    check(entry);
    const id = String(entry.mapId).padStart(3, "0");
    appended.push("#-------------------------------",
      `[${id}${entry.mapVersion ? `,${entry.mapVersion}` : ""}] # ${entry.mapName}`,
      ...entry.tables.flatMap((table) => [typeLine(table), ...slotLines(table)]));
  }
  if (!replaced.size && !deleted.size && !inserted.size && !appended.length) return text;

  const out: string[] = [];
  lines.forEach((line, i) => {
    if (!deleted.has(i)) out.push(replaced.get(i) ?? line);
    out.push(...(inserted.get(i) ?? []));
  });
  if (appended.length) {
    while (out.length && !out[out.length - 1].trim()) out.pop();
    if (/^#-{3,}\s*$/.test(out[out.length - 1] ?? "")) appended.shift();
    out.push(...appended, "");
  }
  return out.join(newline);
}
