/**
 * Shared left-side list panel for database tabs.
 * Shows a scrollable list of [id] Name entries with selection.
 */
import { useState } from "react";

interface Props {
  items: ({ id: number; name: string } | null)[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onAdd?: () => void;
  onDelete?: () => void;
  label?: string;
}

export function DatabaseListPanel({
  items,
  selectedId,
  onSelect,
  onAdd,
  onDelete,
  label = "entries",
}: Props) {
  const [query, setQuery] = useState("");
  const text = query.trim().toLocaleLowerCase();
  const matches = (id: number, name: string) => !text
    || name.toLocaleLowerCase().includes(text) || String(id).padStart(3, "0").includes(text);
  const realCount = items.filter((x, i) => i > 0 && x != null).length;

  return (
    <div className="db-list-panel">
      <div className="db-list-toolbar">
        {onAdd && <button className="db-list-add" onClick={onAdd}>+ New</button>}
        {onDelete && (
          <button onClick={onDelete} disabled={selectedId == null}>
            Delete
          </button>
        )}
        <span style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: "var(--color-overlay0)", alignSelf: "center" }}>
          {realCount} {label}
        </span>
      </div>
      <input type="search" className="db-list-search" aria-label={`Search ${label}`}
        placeholder="Search by name or number" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="db-list-scroll" role="listbox" aria-label={label}>
        {items.map((item, i) => {
          if (i === 0 || item == null || !matches(i, (item as { name: string }).name ?? "")) return null;
          return (
            <div
              key={i}
              role="option"
              tabIndex={0}
              aria-selected={selectedId === i}
              className={`db-list-item${selectedId === i ? " selected" : ""}`}
              onClick={() => onSelect(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(i); }
              }}
            >
              <span className="db-list-id">
                {String(i).padStart(3, "0")}
              </span>
              <span className="db-list-name">
                {(item as { name: string }).name || "(unnamed)"}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
