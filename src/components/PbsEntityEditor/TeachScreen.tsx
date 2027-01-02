import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { readLearners, teachMove, type Learner } from "../../services/learners";
import { Options } from "../EventMaker/fields";
import { usePbsEntityContext } from "./PbsEntityContext";
import "../EventMaker/EventMaker.css";
import "./TeachScreen.css";

const nice = (id: string) => id.charAt(0) + id.slice(1).toLowerCase();

/** One move, and every Pokémon that can learn it from a TM or a tutor. */
export function TeachScreen({ move, onDone, onClose }: { move: string; onDone: () => void; onClose: () => void }) {
  const { projectPath } = usePbsEntityContext();
  const [learners, setLearners] = useState<Learner[] | null>(null);
  const [changes, setChanges] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"all" | "learn">("all");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    readLearners(projectPath, move).then((found) => { if (current) setLearners(found); }, (cause) => { if (current) setProblem(String(cause)); });
    return () => { current = false; };
  }, [projectPath, move]);

  const learns = (one: Learner) => changes.get(one.key) ?? one.knows;
  const shown = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return (learners ?? []).filter((one) => {
      const text = `${one.name} ${one.key} ${one.types.join(" ")}`.toLocaleLowerCase();
      // Unticking one should not make it vanish from under your thumb.
      return (show === "all" || one.knows || changes.get(one.key)) && words.every((word) => text.includes(word));
    });
  }, [learners, query, show, changes]);
  const total = (learners ?? []).filter(learns).length;
  const allShown = shown.length > 0 && shown.every(learns);

  const set = (some: readonly Learner[], on: boolean) => setChanges((before) => {
    const next = new Map(before);
    for (const { key, knows } of some) if (knows === on) next.delete(key); else next.set(key, on);
    return next;
  });
  const close = async () => {
    if (busy || (changes.size && !await confirmEditor("Leave without saving who can learn it?"))) return;
    onClose();
  };
  useBackToClose(() => void close(), true);
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try { await teachMove(projectPath, move, changes); onDone(); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); setBusy(false); }
  };

  return createPortal(
    <div className="event-maker-backdrop">
      <div className="event-maker teach" role="dialog" aria-modal="true" aria-label="Who can learn it">
        <header>
          <button type="button" aria-label="Close" disabled={busy} onClick={() => void close()}>×</button>
          <div><h2>Who can learn it</h2><small>{move}, from a TM or a move tutor. {learners ? `${total} can learn it.` : ""}</small></div>
        </header>
        <div className="teach-tools">
          <input type="search" aria-label="Search by name or type" placeholder="Search by name or type" value={query} onChange={(event) => setQuery(event.target.value)} />
          <Options label="Show" value={show} options={[["all", "Everyone"], ["learn", "Who can learn it"]]} onChange={setShow} />
          {query.trim() && shown.length > 0 && (
            <button type="button" className="event-maker-add" onClick={() => set(shown, !allShown)}>{allShown ? "Untick" : "Tick"} {shown.length === 1 ? "this one" : `all ${shown.length} of these`}</button>
          )}
        </div>
        <div className="teach-list">
          {!learners && !problem && <p role="status">Reading the Pokémon…</p>}
          {learners && !shown.length && <p role="status">{query.trim() ? `Nothing matches “${query}”.` : "Nobody can learn it yet."}</p>}
          {shown.map((one) => (
            <label key={one.key}>
              <span><strong>{one.name}</strong><small>{one.types.map(nice).join(", ")}</small></span>
              <input type="checkbox" checked={learns(one)} onChange={(event) => set([one], event.target.checked)} />
            </label>
          ))}
        </div>
        <footer>
          {problem && <p role="alert" className="is-problem">{problem}</p>}
          <button type="button" className="is-main" disabled={busy || !changes.size} onClick={() => void save()}>{busy ? "Saving…" : changes.size ? `Save ${changes.size} ${changes.size === 1 ? "change" : "changes"}` : "Nothing changed"}</button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
