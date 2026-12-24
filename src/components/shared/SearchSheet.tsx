import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import "./SearchSheet.css";

export interface SearchSheetItem {
  id: number;
  name: string;
}

interface Props {
  title: string;
  items: readonly SearchSheetItem[];
  value: number;
  /** Digits shown before each name, such as 4 for [0012]. 0 hides the numbers. */
  digits?: number;
  /** Lets the person use text that is not in the list. */
  onCustom?: (text: string) => void;
  onPick: (id: number) => void;
  onClose: () => void;
}

const ROW_HEIGHT = 52;
const OVERSCAN = 6;

/** Full-screen list to pick a numbered thing by name or number. Projects can
 * have thousands of switches, so only the rows on screen are rendered. */
export function SearchSheet({ title, items, value, digits = 4, onCustom, onPick, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [scrollTop, setScrollTop] = useState(0);
  // Tall enough for any phone until the first scroll reports the real height.
  const [height, setHeight] = useState(1000);
  const listRef = useRef<HTMLDivElement>(null);
  useBackToClose(onClose);

  const matches = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return items;
    return items.filter(({ id, name }) => {
      const text = digits ? `${name.toLocaleLowerCase()} ${id} ${String(id).padStart(digits, "0")}` : name.toLocaleLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [items, query, digits]);

  // Open at the current choice, and go back to the top for each new search.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const current = query ? 0 : items.findIndex(({ id }) => id === value);
    list.scrollTop = Math.max(0, current * ROW_HEIGHT - list.clientHeight / 2 + ROW_HEIGHT / 2);
  }, [items, value, query]);

  const first = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(matches.length, Math.ceil((scrollTop + height) / ROW_HEIGHT) + OVERSCAN);

  const prompt = digits ? "Search by name or number" : "Search";

  return createPortal(
    <div className="search-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <input type="search" aria-label={prompt} placeholder={prompt}
        value={query} onChange={(event) => setQuery(event.target.value)} />
      <div ref={listRef} className="search-sheet-list" onScroll={(event) => {
        setScrollTop(event.currentTarget.scrollTop);
        setHeight(event.currentTarget.clientHeight);
      }}>
        {matches.length === 0 && <p role="status">Nothing matches “{query}”.</p>}
        {matches.length === 0 && onCustom && query.trim() && (
          <button type="button" className="search-sheet-custom" onClick={() => onCustom(query)}>Use “{query.trim()}” anyway</button>
        )}
        <div style={{ height: matches.length * ROW_HEIGHT, position: "relative" }}>
          {matches.slice(first, last).map(({ id, name }, i) => (
            <button key={id} type="button" aria-current={id === value || undefined}
              style={{ top: (first + i) * ROW_HEIGHT, height: ROW_HEIGHT }} onClick={() => onPick(id)}>
              {digits > 0 && <span className="search-sheet-id">{String(id).padStart(digits, "0")}</span>}
              <span className={name ? "search-sheet-name" : "search-sheet-name is-unnamed"}>{name || "Unnamed"}</span>
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
