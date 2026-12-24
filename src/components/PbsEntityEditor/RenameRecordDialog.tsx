import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import type { PbsFileText } from "../../services/pbsFiles";
import { planRename } from "../../services/pbsReferences";
import type { RecordKind } from "../../services/pbsReferences";
import { loadAllPbs } from "../../services/projectCheck";
import { scanProject } from "../../services/projectScan";
import { describeTarget, searchId } from "../../services/projectSearch";
import type { SearchResult } from "../../services/projectSearch";
import { renameRecord } from "../../services/renameRecord";
import { renameRecordAssets } from "../../services/tauriApi";
import "./RenameRecordDialog.css";

interface Props {
  projectPath: string;
  mapNames: Map<number, string>;
  kind: RecordKind;
  id: string;
  onDone: (newId: string) => void;
  onClose: () => void;
}

const SHOWN = 30;
const count = (number: number, one: string, many = `${one}s`) => `${number} ${number === 1 ? one : many}`;

export function RenameRecordDialog({ projectPath, mapNames, kind, id, onDone, onClose }: Props) {
  const [to, setTo] = useState(id);
  const [files, setFiles] = useState<PbsFileText[] | null>(null);
  const [assets, setAssets] = useState<string[]>([]);
  const [code, setCode] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useBackToClose(() => { if (!busy) onClose(); });

  useEffect(() => {
    let current = true;
    const fail = (cause: unknown) => { if (current) setError(String(cause)); };
    loadAllPbs(projectPath).then((result) => { if (current) setFiles(result); }, fail);
    // Any other valid name lists the same files.
    renameRecordAssets(projectPath, kind, id, `${id}_`, false).then((result) => { if (current) setAssets(result); }, fail);
    const infos = Object.fromEntries([...mapNames].map(([mapId, name]) => [mapId, { name }]));
    scanProject(projectPath, infos).then((scan) => { if (current) setCode(searchId(scan, id)); }, fail);
    return () => { current = false; };
  }, [projectPath, mapNames, kind, id]);

  const plan = useMemo(() => {
    if (!files) return null;
    try {
      return { ok: true as const, ...planRename(files, kind, id, to) };
    } catch (cause) {
      return { ok: false as const, reason: cause instanceof Error ? cause.message : String(cause) };
    }
  }, [files, kind, id, to]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await renameRecord(projectPath, kind, id, to);
      onDone(to);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="rename-record-overlay">
      <form className="rename-record" role="dialog" aria-modal="true" aria-label={`Rename ${id}`}
        onSubmit={(event) => { event.preventDefault(); if (plan?.ok && !busy) void submit(); }}>
        <h2>Rename {id}</h2>
        <label>
          New internal ID
          <input autoFocus value={to} autoCapitalize="characters" autoCorrect="off" spellCheck={false} disabled={busy}
            onChange={(event) => setTo(event.target.value.trim())} />
        </label>
        <div className="rename-record-info">
          {plan && !plan.ok && to !== id && <p role="alert" className="rename-record-problem">{plan.reason}</p>}
          {plan?.ok && (
            <p>
              Changes {count(plan.mentions.length, "mention")} in {count(plan.writes.length, "game data file")}
              {assets.length > 0 && <>, and renames {count(assets.length, "sprite or sound file")}</>}.
            </p>
          )}
          {code === null && !error && <p role="status">Looking for it in events and scripts…</p>}
          {code && code.length > 0 && (
            <>
              <p>These events and scripts also use {id}. They won&apos;t be changed, so update them yourself:</p>
              <ul>
                {code.slice(0, SHOWN).map((result, index) => (
                  <li key={index}><strong>{describeTarget(result.target)}</strong> {result.snippet}</li>
                ))}
                {code.length > SHOWN && <li>and {code.length - SHOWN} more. Search for {id} to see them all.</li>}
              </ul>
            </>
          )}
          {code?.length === 0 && <p>No events or scripts use it.</p>}
          {error && <p role="alert" className="rename-record-problem">{error}</p>}
        </div>
        <div className="rename-record-actions">
          <button type="button" className="pbs-btn" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="pbs-btn pbs-btn-primary" disabled={!plan?.ok || busy}>{busy ? "Renaming…" : "Rename"}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
