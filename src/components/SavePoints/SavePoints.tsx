import { useCallback, useEffect, useState } from "react";
import type { MapInfo } from "../../types";
import { confirmEditor } from "../../services/editorDialog";
import { formatBytes } from "../../services/formatBytes";
import {
  compareSavePoint, createSavePoint, deleteSavePoint, listSavePoints, nameFiles, shortList, type SavePoint, type SavePointChanges,
} from "../../services/savePoints";
import { BottomSheet } from "../shared/BottomSheet";
import "./SavePoints.css";

interface Props {
  projectPath: string;
  mapInfos: Record<number, MapInfo>;
  unsaved: boolean;
  /** Writes unsaved edits first. False when they could not all be saved. */
  onSave: () => Promise<boolean>;
  /** Takes the project back to a save point and opens it again. */
  onGoBack: (point: SavePoint) => Promise<void>;
  onClose: () => void;
}

const when = (made: number) => new Date(made).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const nameOf = (point: SavePoint) => point.name || (point.automatic ? "Automatic" : "Save point");

/** Copies of the project's data to go back to when something goes wrong. */
export function SavePoints({ projectPath, mapInfos, unsaved, onSave, onGoBack, onClose }: Props) {
  const [points, setPoints] = useState<SavePoint[] | null>(null);
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [changes, setChanges] = useState<SavePointChanges | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = useCallback(() => listSavePoints(projectPath).then(setPoints, (cause) => { setPoints([]); setProblem(String(cause)); }), [projectPath]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!open) return;
    let current = true;
    compareSavePoint(projectPath, open).then((found) => { if (current) setChanges(found); },
      (cause) => { if (current) setProblem(String(cause)); });
    return () => { current = false; };
  }, [projectPath, open]);

  const work = async (doing: string, job: () => Promise<void>) => {
    setBusy(doing);
    setProblem(null);
    try { await job(); } catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(null); }
  };
  const saved = async () => { if (unsaved && !await onSave()) throw new Error("Some edits could not be saved, so nothing else was done."); };
  const make = () => work("make", async () => {
    await saved();
    await createSavePoint(projectPath, name);
    setName("");
    await refresh();
  });
  const goBack = (point: SavePoint) => work("back", async () => {
    if (!await confirmEditor(`Go back to “${nameOf(point)}” from ${when(point.made)}?\n\nThe project as it is now becomes a save point first, so you can return to it.`)) return;
    await saved();
    await onGoBack(point);
  });
  const remove = (point: SavePoint) => work("delete", async () => {
    if (!await confirmEditor(`Delete the save point “${nameOf(point)}” from ${when(point.made)}?`)) return;
    await deleteSavePoint(projectPath, point.id);
    setOpen(null);
    await refresh();
  });

  const same = changes && !changes.changed.length && !changes.added.length && !changes.removed.length;
  return (
    <BottomSheet title="Save points" onClose={() => { if (!busy) onClose(); }}>
      <p className="save-points-about">A save point keeps your maps, events, game data, scripts and plugins as they are now. Pictures and sounds are not included. One is made by itself when you open a project you have changed.</p>
      <form className="save-points-make" onSubmit={(event) => { event.preventDefault(); void make(); }}>
        <input aria-label="Name" placeholder="Name, such as Before gym 3" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={busy !== null}>{busy === "make" ? "Saving…" : "Make one"}</button>
      </form>
      {problem && <p className="save-points-problem" role="alert">{problem}</p>}
      {!points && <p role="status">Looking for save points…</p>}
      {points?.length === 0 && <p>No save points yet.</p>}
      <ul className="save-points-list">
        {points?.map((point) => (
          <li key={point.id}>
            <button type="button" className="save-points-row" aria-expanded={open === point.id} disabled={busy !== null}
              onClick={() => { setChanges(null); setProblem(null); setOpen(open === point.id ? null : point.id); }}>
              <span><strong>{nameOf(point)}</strong><small>{when(point.made)} · {formatBytes(point.bytes)}</small></span>
              <span aria-hidden="true">{open === point.id ? "▴" : "▾"}</span>
            </button>
            {open === point.id && (
              <div className="save-points-open">
                {!changes && !problem && <p role="status">Comparing…</p>}
                {same && <p>{unsaved ? "Only your unsaved edits are different from this." : "The project is the same as this now."}</p>}
                {changes && !same && (
                  <dl>
                    {changes.changed.length > 0 && <><dt>Changes back</dt><dd>{shortList(nameFiles(changes.changed, mapInfos))}</dd></>}
                    {changes.removed.length > 0 && <><dt>Returns</dt><dd>{shortList(nameFiles(changes.removed, mapInfos))}</dd></>}
                    {changes.added.length > 0 && <><dt>Takes away</dt><dd>{shortList(nameFiles(changes.added, mapInfos))}</dd></>}
                  </dl>
                )}
                <div>
                  <button type="button" disabled={busy !== null || !changes || (same === true && !unsaved)} onClick={() => void goBack(point)}>{busy === "back" ? "Going back…" : "Go back to this"}</button>
                  <button type="button" className="is-delete" disabled={busy !== null} onClick={() => void remove(point)}>Delete</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </BottomSheet>
  );
}
