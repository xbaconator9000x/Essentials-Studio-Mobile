import { useCallback, useEffect, useRef, useState } from "react";
import { combineSections, readPbsFiles } from "../../services/pbsFiles";
import { listAssetFiles, loadAllScriptSources } from "../../services/tauriApi";
import { usesOldScripts, type MakerProject } from "../../services/eventMaker/makers";

export type RecordBase = "items" | "pokemon" | "trainers" | "moves";
export interface MakerRecord { id: string; name: string }

const tidy = (id: string) => id.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

async function loadRecords(projectPath: string, base: RecordBase): Promise<MakerRecord[]> {
  const files = await readPbsFiles(projectPath, base === "trainers" ? ["trainers", "trainer_types"] : [base]);
  const [sections, types = []] = files.map((texts) => combineSections(texts).sections);
  const field = (section: (typeof sections)[number], key: string) => section.fields.find((entry) => entry.key === key)?.value;
  if (base !== "trainers") return sections.map((section) => ({ id: section.header, name: field(section, "Name") || tidy(section.header) }));
  const typeNames = new Map(types.map((section) => [section.header, field(section, "Name")]));
  return sections.map(({ header }) => {
    const [type, name, version] = header.split(",").map((part) => part.trim());
    return { id: header, name: `${typeNames.get(type) || tidy(type)} ${name ?? ""}${Number(version) > 0 ? ` (team ${version})` : ""}` };
  });
}

/** What the project has to make events with. Lists of records load when first asked for. */
export function useMakerProject(projectPath: string) {
  const [project, setProject] = useState<MakerProject | null>(null);
  const [records, setRecords] = useState<Partial<Record<RecordBase, MakerRecord[]>>>({});
  const [looks, setLooks] = useState(0);
  const asked = useRef(new Set<RecordBase>());

  useEffect(() => {
    let current = true;
    const list = (kind: string) => listAssetFiles(projectPath, kind).catch(() => [] as string[]);
    void Promise.all([
      list("character"), list("se"),
      loadAllScriptSources(projectPath).then((all) => usesOldScripts(all.map(({ source }) => source)), () => false),
    ]).then(([characters, sounds, oldScripts]) => {
      if (current) setProject({ characters: [...new Set(characters)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), sounds, oldScripts });
    });
    return () => { current = false; };
  }, [projectPath, looks]);

  /** Look again after something was added. */
  const lookAgain = useCallback((base: RecordBase) => {
    setLooks((count) => count + 1);
    return loadRecords(projectPath, base).then((found) => setRecords((before) => ({ ...before, [base]: found })), () => {});
  }, [projectPath]);
  const need = useCallback((base: RecordBase) => {
    if (asked.current.has(base)) return;
    asked.current.add(base);
    // Without its file, a record can still be typed in by its ID.
    loadRecords(projectPath, base).catch(() => []).then((found) => setRecords((before) => ({ ...before, [base]: found })));
  }, [projectPath]);

  return { project, records, need, lookAgain };
}
