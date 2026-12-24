/**
 * Reusable left-panel list for all entity editors.
 * Shows a searchable list with add/delete controls.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { usePhoneLayout } from "../../../hooks/usePhoneLayout";
import { confirmEditor } from "../../../services/editorDialog";

interface Props<T> {
  items: T[];
  selectedId: string | null;
  getId: (item: T) => string;
  getLabel: (item: T) => string;
  /** Optional render function for item prefix (e.g. sprite icon) */
  renderPrefix?: (item: T) => React.ReactNode;
  onSelect: (id: string) => void;
  /** Leave out for lists that can't grow or shrink here. */
  onAdd?: () => void;
  onDelete?: (id: string) => void;
  loading?: boolean;
  dirty?: boolean;
  addLabel?: string;
  /** Shown above the add button, such as a choice of what to add. */
  addControl?: React.ReactNode;
}

/** Name of the extra file a record came from, if it isn't in the main one. */
const sourceOf = (item: unknown) => (item as { sourceFile?: string }).sourceFile;

export function EntityListPanel<T>({
  items, selectedId, getId, getLabel, renderPrefix,
  onSelect, onAdd, onDelete, loading, addLabel = "+ Add", addControl,
}: Props<T>) {
  const [search, setSearch] = useState("");
  const phone = usePhoneLayout();
  const listRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, height: 1000 });
  // A game has around a thousand species, each with an animated icon, so only
  // the rows on screen are drawn. That needs rows of one known height.
  const rowHeight = phone ? 50 : renderPrefix ? 42 : 27;

  const filtered = search
    ? items.filter((item) => getLabel(item).toLowerCase().includes(search.toLowerCase()))
    : items;

  const first = Math.max(0, Math.floor(view.top / rowHeight) - 6);
  const last = Math.min(filtered.length, Math.ceil((view.top + view.height) / rowHeight) + 6);
  const selectedIndex = filtered.findIndex((item) => getId(item) === selectedId);

  // Phones hide the list while a record is open. Bring the record into view
  // whenever the list appears again or the selection moves out of sight.
  const showSelected = useRef(() => {});
  useLayoutEffect(() => {
    showSelected.current = () => {
      const list = listRef.current;
      if (!list || !list.clientHeight || selectedIndex < 0) return;
      const top = selectedIndex * rowHeight;
      if (top < list.scrollTop || top + rowHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = Math.max(0, top - list.clientHeight / 2);
      }
    };
  });
  useLayoutEffect(() => showSelected.current(), [selectedId]);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    let shown = list.clientHeight > 0;
    const observer = new ResizeObserver(() => {
      setView({ top: list.scrollTop, height: list.clientHeight || 1000 });
      if (list.clientHeight > 0 && !shown) showSelected.current();
      shown = list.clientHeight > 0;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="pbs-entity-list" style={{
      width: 220, flexShrink: 0,
      display: "flex", flexDirection: "column",
      borderRight: "1px solid var(--color-surface0)",
      background: "var(--color-mantle)",
    }}>
      {/* Search */}
      <div style={{ padding: "6px 8px", borderBottom: "1px solid var(--color-surface0)" }}>
        <input
          value={search}
          aria-label="Search records"
          onChange={(e) => { setSearch(e.target.value); if (listRef.current) listRef.current.scrollTop = 0; }}
          placeholder="Search..."
          style={{
            width: "100%", padding: "3px 6px", fontSize: 11,
            border: "1px solid var(--color-surface0)", borderRadius: 3,
            background: "var(--color-card)", color: "var(--color-text)", boxSizing: "border-box",
          }}
        />
      </div>

      {/* List */}
      <div ref={listRef} style={{ flex: 1, overflowY: "auto" }}
        onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight || 1000 })}>
        {loading && (
          <div style={{ padding: 12, fontSize: 11, color: "var(--color-overlay0)" }}>Loading...</div>
        )}
        {!loading && filtered.length === 0 && (
          <div style={{ padding: 12, fontSize: 11, color: "var(--color-overlay0)" }}>
            {search ? "No matches." : "Empty."}
          </div>
        )}
        <div role="listbox" style={{ height: filtered.length * rowHeight, position: "relative" }}>
        {filtered.slice(first, last).map((item, i) => {
          const id = getId(item);
          const isSelected = id === selectedId;
          return (
            <div
              key={id}
              role="option"
              tabIndex={0}
              aria-selected={isSelected}
              onClick={() => onSelect(id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(id); }
              }}
              style={{
                position: "absolute", top: (first + i) * rowHeight, left: 0, right: 0, height: rowHeight,
                boxSizing: "border-box", overflow: "hidden",
                display: "flex", alignItems: "center", gap: 6,
                padding: "0 8px", cursor: "pointer",
                background: isSelected ? "var(--color-blue)" : "transparent",
                color: isSelected ? "#fff" : "var(--color-text)",
                fontSize: 11,
              }}
            >
              {renderPrefix && (
                <span style={{ flexShrink: 0 }}>{renderPrefix(item)}</span>
              )}
              <span style={{
                flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {getLabel(item)}
              </span>
              {sourceOf(item) && <span className="pbs-entity-source" title={sourceOf(item)}>{sourceOf(item)!.replace(/^[a-z]+_|\.txt$/g, "")}</span>}
              {onDelete && (<button
                className="pbs-entity-delete"
                aria-label={`Delete ${getLabel(item)}`}
                onClick={async (e) => {
                  e.stopPropagation();
                  if (await confirmEditor(`Delete ${getLabel(item)}?`)) onDelete(id);
                }}
                style={{
                  background: "none", border: "none", cursor: "pointer",
                  color: isSelected ? "rgba(255,255,255,0.6)" : "var(--color-surface2)",
                  fontSize: 13, padding: "0 2px", lineHeight: 1, flexShrink: 0,
                }}
              >
                ×
              </button>)}
            </div>
          );
        })}
        </div>
      </div>

      {/* Add button */}
      {onAdd && (<div className="pbs-entity-add-row" style={{ padding: "6px 8px", borderTop: "1px solid var(--color-surface0)", display: "flex", flexDirection: "column", gap: 6 }}>
        {addControl}
        <button
          className="pbs-entity-add"
          onClick={onAdd}
          style={{
            width: "100%", padding: "4px 0", fontSize: 11,
            background: "var(--color-blue)", color: "#fff", border: "none",
            borderRadius: 3, cursor: "pointer",
          }}
        >
          {addLabel}
        </button>
      </div>)}
    </div>
  );
}
