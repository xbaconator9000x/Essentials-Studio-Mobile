import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../../hooks/useBackToClose";
import "../../shared/SearchSheet.css";

interface Props {
  what: string;
  plural: string;
  /** Position 0 is unused, as RPG Maker XP counts from 1. */
  names: string[];
  onRename: (index: number, name: string) => void;
  onCount: (count: number) => void;
}

const ROW = 56;

/** The project's switches or variables, opened full screen to search and rename. */
export function NameList(props: Props) {
  const [open, setOpen] = useState(false);
  const count = Math.max(0, props.names.length - 1);
  const named = props.names.filter((name, i) => i > 0 && name.trim()).length;
  return (
    <>
      <button type="button" className="db-names-button" onClick={() => setOpen(true)}>
        <span>{props.plural}</span><small>{named} named of {count}</small><span aria-hidden="true">›</span>
      </button>
      {open && <NameSheet {...props} count={count} onClose={() => setOpen(false)} />}
    </>
  );
}

function NameSheet({ what, plural, names, count, onRename, onCount, onClose }: Props & { count: number; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ top: 0, height: 900 });
  // Typed separately, so that clearing the box to type a new number deletes nothing.
  const [total, setTotal] = useState(String(count));
  useBackToClose(onClose);

  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean).join(" ");
  // Matched only when the search changes, or a row would vanish while it is being renamed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => Array.from({ length: count }, (_, i) => i + 1)
    .filter((id) => !words || `${String(id).padStart(4, "0")} ${names[id] ?? ""}`.toLocaleLowerCase().includes(words)), [words, count]);
  const first = Math.max(0, Math.floor(view.top / ROW) - 4);
  const last = Math.min(rows.length, Math.ceil((view.top + view.height) / ROW) + 4);
  const wanted = Math.min(5000, Math.max(1, Math.floor(Number(total)) || count));

  return createPortal(
    <div className="search-sheet name-sheet" role="dialog" aria-modal="true" aria-label={plural}>
      <header>
        <h2>{plural}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <input type="search" aria-label="Search" placeholder="Search by name or number" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      <div className="search-sheet-list" onScroll={(event) => setView({ top: event.currentTarget.scrollTop, height: event.currentTarget.clientHeight || 900 })}>
        {rows.length === 0 && <p role="status">Nothing matches “{query}”.</p>}
        <div style={{ height: rows.length * ROW, position: "relative" }}>
          {rows.slice(first, last).map((id, index) => (
            <label key={id} className="name-sheet-row" style={{ top: (first + index) * ROW, height: ROW }}>
              <span>{String(id).padStart(4, "0")}</span>
              <input type="text" aria-label={`${what} ${id}`} placeholder="Not named" value={names[id] ?? ""}
                onChange={(event) => onRename(id, event.target.value)} />
            </label>
          ))}
        </div>
      </div>
      <form className="name-sheet-total" onSubmit={(event) => { event.preventDefault(); onCount(wanted); setTotal(String(wanted)); }}>
        <label>How many<input type="number" min={1} max={5000} value={total} onChange={(event) => setTotal(event.target.value)} /></label>
        <button type="submit" disabled={wanted === count}>{wanted < count ? `Delete the last ${count - wanted}` : "Change"}</button>
      </form>
    </div>,
    document.body,
  );
}
