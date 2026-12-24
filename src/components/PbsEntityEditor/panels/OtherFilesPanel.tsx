import { useCallback } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { findPbsRecord } from "../../../services/pbsTargets";
import { listPbsFiles, readRawPbsFile, writeRawPbsFile } from "../../../services/tauriApi";
import { CodeEditorPanel } from "../../ScriptEditor/CodeEditorPanel";
import { usePbsEntityContext } from "../PbsEntityContext";
import { EntityListPanel } from "../shared/EntityListPanel";

interface TextFile { filename: string; text: string }
const getId = (file: TextFile) => file.filename;

/** Text editing for PBS files that have no form, such as the town map. */
export function OtherFilesPanel() {
  const { projectPath } = usePbsEntityContext();
  const load = useCallback(async () => {
    const names = (await listPbsFiles(projectPath)).filter((name) => findPbsRecord(name, "").section === "other");
    const files = await Promise.all(names.map((filename) =>
      readRawPbsFile(projectPath, filename).then((text) => ({ filename, text }), () => null)));
    return files.filter((file) => file !== null);
  }, [projectPath]);
  const save = useCallback(async (files: TextFile[]) => {
    for (const { filename, text } of files) {
      const old = await readRawPbsFile(projectPath, filename);
      // The text box works with plain line breaks. Put Windows ones back.
      const next = old.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text;
      if (next !== old) await writeRawPbsFile(projectPath, filename, next);
    }
  }, [projectPath]);
  const { items, selectedId, selected, loading, error, select, update } = useEntityEditor("pbs-other", getId, load, save);

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel items={items} selectedId={selectedId} getId={getId} loading={loading}
        getLabel={(file) => file.filename.replace(/\.txt$/, "").replace(/_/g, " ")} onSelect={select} />
      <div className="pbs-text-file">
        {error && <div role="alert" style={{ color: "var(--color-red)", fontSize: 13, padding: 12 }}>{error}</div>}
        {selected && (
          <>
            <div className="pbs-text-file-name">{selected.filename}</div>
            <CodeEditorPanel key={selected.filename} loading={false} source={selected.text}
              onSourceChange={(text) => update(selected.filename, { text })} />
          </>
        )}
        {!selected && !loading && <div style={{ padding: 16 }}>No other files in this project.</div>}
      </div>
    </div>
  );
}
