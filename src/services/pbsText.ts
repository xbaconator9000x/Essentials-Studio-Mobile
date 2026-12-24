import type { PbsField, PbsSection } from "../types/pbsTypes";

/**
 * Reads and edits section-style PBS text the way the Essentials compiler sees it.
 *
 * Saving compares what a file held when read with what the editor holds now, and
 * touches only the lines behind the differences. Comments, spacing, line endings,
 * custom fields and defaults that were never written all stay as they were.
 */

interface TextField extends PbsField {
  line: number;
}

interface TextSection {
  header: string;
  line: number;
  fields: TextField[];
}

export interface PbsText {
  lines: string[];
  newline: string;
  sections: TextSection[];
}

export interface PbsMergeRules {
  /** Fields whose name differs between versions: current name to older names. */
  aliases?: Record<string, string[]>;
  /** A list field that some versions write as one line per item. */
  splitField?: { joined: string; single: string; split: (value: string) => string[] };
  /** Field that begins a repeated sub-record, such as `Pokemon` in trainers.txt. */
  groupKey?: string;
}

export interface PbsMergeResult {
  text: string;
  renamed: Map<string, string>;
  removed: string[];
}

const SEPARATOR = "#-------------------------------";
const isSeparator = (line: string) => /^#-{3,}\s*$/.test(line);
const stripComment = (line: string) => line.replace(/\s*#.*$/, "");

export function parsePbsText(text: string): PbsText {
  const lines = text.split(/\r?\n/);
  const sections: TextSection[] = [];
  lines.forEach((raw, line) => {
    const content = stripComment(line === 0 ? raw.replace(/^\ufeff/, "") : raw).trim();
    if (!content) return;
    const header = /^\[\s*(.*?)\s*\]$/.exec(content);
    if (header) {
      sections.push({ header: header[1], line, fields: [] });
      return;
    }
    const field = /^(\w+)\s*=\s*(.*)$/.exec(content);
    if (field && sections.length) {
      sections[sections.length - 1].fields.push({ key: field[1], value: field[2], line });
    }
  });
  return { lines, newline: text.includes("\r\n") ? "\r\n" : "\n", sections };
}

/** Older Essentials stored these files as numbered rows or numbered sections. */
export function assertCurrentPbsLayout(filename: string, text: string, parsed: PbsText): void {
  const hasContent = parsed.lines.some((line) => stripComment(line.replace(/^\ufeff/, "")).trim());
  const oldRows = hasContent && parsed.sections.length === 0;
  const oldSections = /^\s*(InternalName|Player[A-H])\s*=/m.test(text);
  if (oldRows || oldSections) {
    throw new Error(
      `${filename} uses the layout from Essentials v19 or older. This editor supports v20 and newer, so the file was left alone.`,
    );
  }
}

/** `[005]`, `[5]` and `[5,0]` all name the same record. */
export function normalizePbsHeader(header: string): string {
  const parts = header.split(",").map((part) => {
    const value = part.trim();
    return /^\d+$/.test(value) ? String(parseInt(value, 10)) : value;
  });
  if (parts.length > 1 && parts[parts.length - 1] === "0") parts.pop();
  return parts.join(",");
}

function pairOccurrences<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T> {
  const seen = new Map<string, number>();
  const result = new Map<string, T>();
  for (const item of items) {
    const key = keyOf(item);
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    result.set(count ? `${key}\u0000${count}` : key, item);
  }
  return result;
}

const sameFields = (a: readonly PbsField[], b: readonly PbsField[]) =>
  a.length === b.length && a.every((field, i) => field.key === b[i].key && field.value === b[i].value);

function valuesByKey(fields: readonly PbsField[]): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const { key, value } of fields) {
    const values = result.get(key);
    if (values) values.push(value);
    else result.set(key, [value]);
  }
  return result;
}

/** True when a record that vanished and one that appeared look like one renamed record. */
function looksRenamed(before: PbsSection, after: PbsSection): boolean {
  const old = valuesByKey(before.fields);
  const same = after.fields.filter(({ key, value }) => old.get(key)?.includes(value)).length;
  return same > 0 && same * 2 >= Math.max(before.fields.length, after.fields.length);
}

function splitGroups<T extends PbsField>(fields: readonly T[], groupKey?: string): T[][] {
  const groups: T[][] = [[]];
  for (const field of fields) {
    if (groupKey && field.key === groupKey) groups.push([]);
    groups[groups.length - 1].push(field);
  }
  return groups;
}

export function mergePbsText(
  text: string,
  before: readonly PbsSection[],
  after: readonly PbsSection[],
  rules: PbsMergeRules = {},
): PbsMergeResult {
  const parsed = parsePbsText(text);
  const { lines, newline } = parsed;
  const keyOf = (section: { header: string }) => normalizePbsHeader(section.header);
  const source = pairOccurrences(parsed.sections, keyOf);
  const oldByKey = pairOccurrences(before, keyOf);
  const newByKey = pairOccurrences(after, keyOf);

  const replaced = new Map<number, string>();
  const deleted = new Set<number>();
  const inserted = new Map<number, string[]>();
  const insertAfter = (line: number, added: string[]) =>
    inserted.set(line, [...(inserted.get(line) ?? []), ...added]);
  const replaceValue = (line: number, value: string) => {
    const raw = replaced.get(line) ?? lines[line];
    const comment = /\s*#.*$/.exec(raw)?.[0] ?? /\s*$/.exec(raw)?.[0] ?? "";
    replaced.set(line, `${/^[^=]*=[ \t]*/.exec(raw)![0]}${value}${comment}`);
  };

  const single = rules.splitField?.single;
  const fileUsesSingle = !!single
    && parsed.sections.some((section) => section.fields.some((field) => field.key === single));
  const splitting = (present: readonly PbsField[]) => {
    if (!rules.splitField) return false;
    if (present.some((field) => field.key === rules.splitField!.joined)) return false;
    return fileUsesSingle;
  };
  /** Turn an editor field into the lines this file would use for it. */
  const toLines = (field: PbsField, present: readonly PbsField[]): PbsField[] => {
    if (field.key !== rules.splitField?.joined || !splitting(present)) return [field];
    return rules.splitField.split(field.value).map((value) => ({ key: rules.splitField!.single, value }));
  };

  const editFields = (
    present: readonly TextField[], old: readonly PbsField[], now: readonly PbsField[],
    anchor: number, indent: string,
  ) => {
    const oldValues = valuesByKey(old);
    const newValues = valuesByKey(now);
    const last = present.length ? present[present.length - 1].line : anchor;
    for (const key of new Set([...oldValues.keys(), ...newValues.keys()])) {
      const was = oldValues.get(key) ?? [];
      const is = newValues.get(key) ?? [];
      if (was.length === is.length && was.every((value, i) => value === is[i])) continue;

      const values = is.flatMap((value) => toLines({ key, value }, present));
      const splits = key === rules.splitField?.joined && splitting(present);
      const names = splits ? [single!] : [key, ...(rules.aliases?.[key] ?? [])];
      const name = names.find((candidate) => present.some((field) => field.key === candidate));
      const existing = present.filter((field) => field.key === name);
      if (!splits && values.length === 1 && existing.length) {
        // Essentials keeps the last copy when a field is written twice.
        replaceValue(existing[existing.length - 1].line, values[0].value);
        continue;
      }
      existing.forEach((field, i) => {
        if (i < values.length) replaceValue(field.line, values[i].value);
        else deleted.add(field.line);
      });
      const extra = values.slice(existing.length).map((field) => `${indent}${name ?? field.key} = ${field.value}`);
      if (extra.length) insertAfter(existing.length ? existing[existing.length - 1].line : last, extra);
    }
  };

  const groupIndent = (() => {
    if (!rules.groupKey) return "";
    for (const section of parsed.sections) {
      const nested = splitGroups(section.fields, rules.groupKey).slice(1).find((group) => group.length > 1);
      if (nested) return /^\s*/.exec(lines[nested[1].line])![0];
    }
    return "    ";
  })();
  const writeGroup = (group: readonly PbsField[]) =>
    group.map((field, i) => `${i ? groupIndent : ""}${field.key} = ${field.value}`);

  const editSection = (section: TextSection, old: PbsSection, now: PbsSection) => {
    if (sameFields(old.fields, now.fields)) return;
    const present = splitGroups(section.fields, rules.groupKey);
    const was = splitGroups(old.fields, rules.groupKey);
    const is = splitGroups(now.fields, rules.groupKey);
    if (present.length !== was.length) {
      throw new Error(`[${section.header}] could not be matched with the file on disk`);
    }
    editFields(present[0], was[0], is[0], section.line, "");
    const lastLine = (index: number) => {
      for (let i = index; i >= 0; i--) {
        if (present[i].length) return present[i][present[i].length - 1].line;
      }
      return section.line;
    };
    // Untouched sub-records at either end keep their lines; only the middle moves.
    let start = 1;
    while (start < was.length && start < is.length && sameFields(was[start], is[start])) start++;
    let tail = 0;
    while (tail < was.length - start && tail < is.length - start
      && sameFields(was[was.length - 1 - tail], is[is.length - 1 - tail])) tail++;
    const wasEnd = was.length - tail;
    const isEnd = is.length - tail;
    for (let i = start; i < Math.max(wasEnd, isEnd); i++) {
      if (i < wasEnd && i < isEnd) {
        editFields(present[i], was[i], is[i], section.line, groupIndent);
      } else if (i < wasEnd) {
        present[i].forEach((field) => deleted.add(field.line));
      } else {
        insertAfter(lastLine(wasEnd - 1), writeGroup(is[i]));
      }
    }
  };

  const removeSection = (section: TextSection) => {
    const end = section.fields.length ? section.fields[section.fields.length - 1].line : section.line;
    for (let line = section.line; line <= end; line++) deleted.add(line);
    if (end + 1 < lines.length && isSeparator(lines[end + 1])) deleted.add(end + 1);
  };

  const renamed = new Map<string, string>();
  const removed: string[] = [];
  const added = new Set([...newByKey.keys()].filter((key) => !oldByKey.has(key)));
  const gone = new Set([...oldByKey.keys()].filter((key) => !newByKey.has(key)));
  if (added.size && gone.size) {
    // The editor keeps list order, so a renamed record follows the same neighbour.
    const neighbours = (keys: Iterable<string>, fresh: Set<string>) => {
      const result: [key: string, neighbour: string][] = [];
      let neighbour = "";
      for (const key of keys) {
        if (fresh.has(key)) result.push([key, neighbour]);
        else neighbour = key;
      }
      return result;
    };
    const candidates = neighbours(oldByKey.keys(), gone);
    for (const [key, neighbour] of neighbours(newByKey.keys(), added)) {
      const match = candidates.find(([old, place]) => place === neighbour && !renamed.has(old)
        && looksRenamed(oldByKey.get(old)!, newByKey.get(key)!));
      if (match) renamed.set(match[0], key);
    }
  }

  for (const [key, old] of oldByKey) {
    const section = source.get(key);
    const target = newByKey.get(renamed.get(key) ?? key);
    if (!section) {
      if (target && sameFields(old.fields, target.fields)) continue;
      throw new Error(`[${old.header}] is no longer in the file on disk`);
    }
    if (!target) {
      removeSection(section);
      removed.push(key);
      continue;
    }
    if (renamed.has(key)) {
      replaced.set(section.line, lines[section.line].replace(/\[.*?\]/, () => `[${target.header}]`));
    }
    editSection(section, old, target);
  }

  const appended: string[] = [];
  const renamedTo = new Set(renamed.values());
  for (const key of added) {
    if (renamedTo.has(key)) continue;
    const section = newByKey.get(key)!;
    const groups = splitGroups(section.fields.flatMap((field) => toLines(field, [])), rules.groupKey);
    appended.push(SEPARATOR, `[${section.header}]`,
      ...groups[0].map((field) => `${field.key} = ${field.value}`),
      ...groups.slice(1).flatMap(writeGroup));
  }

  const out: string[] = [];
  lines.forEach((line, i) => {
    if (!deleted.has(i)) out.push(replaced.get(i) ?? line);
    out.push(...(inserted.get(i) ?? []));
  });
  if (appended.length) {
    while (out.length && !out[out.length - 1].trim()) out.pop();
    if (out.length && isSeparator(out[out.length - 1])) appended.shift();
    out.push(...appended, "");
  }
  // A file that is not edited must come back byte for byte, mixed endings included.
  const changed = replaced.size || deleted.size || inserted.size || appended.length;
  return { text: changed ? out.join(newline) : text, renamed, removed };
}

/** Fail before writing if the merged text would not read back as what was entered. */
export function assertPbsReadsBack(
  filename: string, expected: readonly PbsSection[], actual: readonly PbsSection[],
): void {
  const keyOf = (section: PbsSection) => normalizePbsHeader(section.header);
  const found = pairOccurrences(actual, keyOf);
  if (found.size !== expected.length) {
    throw new Error(`${filename} was not saved: the edited list could not be read back`);
  }
  for (const [key, section] of pairOccurrences(expected, keyOf)) {
    const hash = section.fields.find((field) => field.value.includes("#"));
    if (hash) {
      throw new Error(`${filename} was not saved: ${hash.key} in [${section.header}] contains #, and Essentials ignores everything after it`);
    }
    const other = found.get(key);
    if (!other) throw new Error(`${filename} was not saved: [${section.header}] is not a valid ID`);
    if (sameFields(section.fields, other.fields)) continue;
    const bad = section.fields.find((field, i) =>
      other.fields[i]?.key !== field.key || other.fields[i]?.value !== field.value)
      ?? other.fields[section.fields.length];
    throw new Error(`${filename} was not saved: [${section.header}] has a ${bad?.key ?? "field"} value that Essentials could not read`);
  }
}
