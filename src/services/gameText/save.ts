import type { RpgCommonEvent } from "../../types/rpgTypes";
import { assertPbsReadsBack, parsePbsText } from "../pbsText";
import { keepSavePoint } from "../savePoints";
import { invoke, loadDatabase, loadMapEvents, readRawPbsFile, saveDatabase, writeRawPbsFile } from "../tauriApi";
import { changeData, changeEvent, changeTexts, type TextEdit } from "./texts";

export interface SaveResult {
  saved: string[];
  /** What could not be saved, and why. Its edits are kept. */
  failed: { where: string; why: string }[];
}

/**
 * Write edits, one map or file at a time. Each is read again first, and either
 * takes all of its edits or none.
 */
export async function saveTexts(projectPath: string, edits: readonly TextEdit[], onProgress: (done: number, total: number) => void = () => {}): Promise<SaveResult> {
  const groups = new Map<string, TextEdit[]>();
  for (const edit of edits) {
    const { place } = edit.entry;
    const key = place.type === "event" ? `map ${place.mapId}` : place.type === "pbs" ? `file ${place.filename}` : "common";
    groups.set(key, [...groups.get(key) ?? [], edit]);
  }
  await keepSavePoint(projectPath);
  const result: SaveResult = { saved: [], failed: [] };
  let done = 0;
  for (const mine of groups.values()) {
    const { place } = mine[0].entry;
    try {
      if (place.type === "event") {
        const { events } = await loadMapEvents(projectPath, place.mapId);
        const byEvent = new Map<number, TextEdit[]>();
        for (const edit of mine) if (edit.entry.place.type === "event") {
          const { eventId } = edit.entry.place;
          byEvent.set(eventId, [...byEvent.get(eventId) ?? [], edit]);
        }
        const changed = [...byEvent].map(([id, its]) => {
          const event = events.find((one) => one.id === id);
          if (!event) throw new Error("an event was deleted");
          return changeEvent(event, its);
        });
        await invoke("save_events", { projectPath, mapId: place.mapId, events: changed });
      } else if (place.type === "common") {
        const all = await loadDatabase(projectPath, "CommonEvents.rxdata") as (RpgCommonEvent | null)[];
        const next = all.map((event) => {
          const its = event ? mine.filter(({ entry }) => entry.place.type === "common" && entry.place.id === event.id) : [];
          return event && its.length ? { ...event, list: changeTexts(event.list, its.map(({ entry, to }) => ({ found: entry, to }))) } : event;
        });
        await saveDatabase(projectPath, "CommonEvents.rxdata", next as Parameters<typeof saveDatabase<"CommonEvents.rxdata">>[2]);
      } else {
        const { filename } = place;
        const text = await readRawPbsFile(projectPath, filename);
        const next = changeData({ filename, text }, new Map(mine.map((edit) => [edit.entry.id, edit])));
        // Reading it back has to give the new words exactly, with every record still there.
        const wanted = new Map(mine.map(({ entry, to }) => [entry.command, to]));
        assertPbsReadsBack(filename, parsePbsText(text).sections.map(({ header, fields }) =>
          ({ header, fields: fields.map(({ key, value, line }) => ({ key, value: wanted.get(line) ?? value })) })),
        parsePbsText(next).sections.map(({ header, fields }) => ({ header, fields: fields.map(({ key, value }) => ({ key, value })) })));
        await writeRawPbsFile(projectPath, filename, next);
      }
      result.saved.push(...mine.map(({ entry }) => entry.id));
    } catch (cause) {
      const where = place.type === "event" ? place.mapName : place.type === "pbs" ? place.filename : "Common events";
      result.failed.push({ where, why: cause instanceof Error ? cause.message : String(cause) });
    }
    onProgress(done += mine.length, edits.length);
  }
  return result;
}
