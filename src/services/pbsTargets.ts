import { pbsBaseName } from "./pbsFiles";
import { normalizePbsHeader } from "./pbsText";

export type PbsSectionId =
  | "pokemon" | "moves" | "abilities" | "items" | "types"
  | "trainers" | "encounters" | "world" | "town" | "animations" | "settings" | "other";

export interface PbsRecord {
  section: PbsSectionId;
  /** Which list to select in, and the record's ID there. */
  editor?: string;
  id?: string;
}

/** Where the game data editor shows a section of a PBS file. */
export function findPbsRecord(filename: string, header: string): PbsRecord {
  const key = normalizePbsHeader(header);
  const first = key.split(",")[0];
  switch (pbsBaseName(filename)) {
    case "pokemon": case "pokemon_forms": case "pokemon_metrics":
      return { section: "pokemon", editor: "pbs-pokemon", id: first };
    case "moves": return { section: "moves", editor: "pbs-moves", id: first };
    case "abilities": return { section: "abilities", editor: "pbs-abilities", id: first };
    case "items": return { section: "items", editor: "pbs-items", id: first };
    case "types": return { section: "types", editor: "pbs-types", id: first };
    case "trainer_types": return { section: "trainers", editor: "pbs-trainer-types", id: first };
    case "trainers": return { section: "trainers", editor: "pbs-trainers", id: header };
    case "encounters": return { section: "encounters", editor: "pbs-encounters", id: key };
    case "map_metadata": return { section: "world", editor: "pbs-world", id: first };
    case "map_connections": return { section: "world" };
    case "town_map": return { section: "town", editor: "pbs-town", id: first };
    case "metadata": return { section: "settings" };
    default: return { section: "other", editor: "pbs-other", id: filename };
  }
}

const pending = new Map<string, string>();

/** Ask a list to open on a record the next time it loads. */
export function selectAfterLoad(record: PbsRecord): void {
  pending.clear();
  if (record.editor && record.id) pending.set(record.editor, record.id);
}

/** For lists that keep their own selection. */
export const peekPendingSelection = (editor: string): string | null => pending.get(editor) ?? null;

export function takePendingSelection(editor: string): string | undefined {
  const id = pending.get(editor);
  pending.delete(editor);
  return id;
}
