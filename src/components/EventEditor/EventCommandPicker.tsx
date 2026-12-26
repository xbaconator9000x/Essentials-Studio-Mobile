import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  getPickerCommandsByCategory,
  COMMAND_CATEGORIES,
  type CommandDef,
} from "../../services/eventCommands";
import { getSuggestedCommands, isUnsupported, rememberCommand, searchCommands } from "../../services/recentCommands";
import { getCommandIcon } from "./parts/commandHelpers";
import { RecipePicker, SnippetPicker, type PieceTarget } from "./RecipePicker";

interface Props {
  onSelect: (command: CommandDef) => void;
  onClose: () => void;
  /** Where recipes and saved snippets would go. Without it, only single commands are offered. */
  piece?: PieceTarget;
}

/**
 * Dialog for selecting a new event command to insert.
 * Opens with recent and common commands, then every command by category.
 */
export function EventCommandPicker({ onSelect, onClose, piece }: Props) {
  const [tab, setTab] = useState<"commands" | "recipes" | "yours">("commands");
  const [filling, setFilling] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(
    typeof document !== "undefined" && document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );

  const commandsByCategory = getPickerCommandsByCategory();
  const suggested = useMemo(() => getSuggestedCommands(), []);
  const searching = search.trim() !== "";
  const pool = selectedCategory
    ? commandsByCategory.get(selectedCategory) ?? [] : [...commandsByCategory.values()].flat();
  const usable = (commands: readonly CommandDef[]) => commands.filter((command) => !isUnsupported(command));
  const sections: { title: string | null; commands: CommandDef[] }[] = searching
    ? [{ title: null, commands: searchCommands(search, pool) }]
    : [
        ...(selectedCategory ? [{ title: null, commands: usable(pool) }] : [
          { title: "Often used", commands: suggested },
          ...COMMAND_CATEGORIES.map((category) => ({
            title: category, commands: usable(commandsByCategory.get(category) ?? []),
          })),
        ]),
        { title: "Does nothing in Essentials", commands: pool.filter(isUnsupported) },
      ];
  const visibleSections = sections.filter(({ commands }) => commands.length > 0);
  // On a phone the keyboard would cover the commands that are usually wanted.
  const [touch] = useState(
    () => typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches,
  );

  useEffect(() => {
    if (touch) dialogRef.current?.focus();
  }, [touch]);

  useEffect(() => {
    const elementToRestore = returnFocusRef.current;
    return () => {
      if (elementToRestore?.isConnected) elementToRestore.focus();
    };
  }, []);

  const handleDialogKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab") return;

    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)',
    );
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeIndex = Array.from(focusable).indexOf(document.activeElement as HTMLElement);
    if (event.shiftKey && activeIndex <= 0) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className="command-picker-overlay" onClick={(e) => {
      if ((e.target as HTMLElement).classList.contains("command-picker-overlay")) {
        onClose();
      }
    }}>
      <div
        className="command-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby="command-picker-title"
        ref={dialogRef}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
      >
        <div className="command-picker-header">
          <h3 id="command-picker-title">{piece ? "Insert" : "Insert Command"}</h3>
          <button
            type="button"
            className="event-editor-close"
            aria-label="Close command picker"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        {piece && !filling && (
          <div className="command-picker-tabs" role="group" aria-label="What to insert">
            {([["commands", "Commands"], ["recipes", "Recipes"], ["yours", "Yours"]] as const).map(([id, name]) => (
              <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{name}</button>
            ))}
          </div>
        )}
        {piece && tab === "recipes" && <RecipePicker {...piece} onFilling={setFilling} />}
        {piece && tab === "yours" && <SnippetPicker {...piece} onFilling={setFilling} />}

        {tab === "commands" && <>
        {/* Search */}
        <div className="command-picker-search">
          <input
            type="text"
            aria-label="Search event commands"
            placeholder="Search commands..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            autoFocus={!touch}
          />
        </div>

        <div className="command-picker-body">
          {/* Category tabs */}
          <div className="command-picker-categories">
            <button
              type="button"
              className={`command-picker-cat ${selectedCategory === null ? "active" : ""}`}
              aria-pressed={selectedCategory === null}
              onClick={() => setSelectedCategory(null)}
            >
              All
            </button>
            {COMMAND_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                className={`command-picker-cat ${selectedCategory === cat ? "active" : ""}`}
                aria-pressed={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Command list */}
          <div className="command-picker-list" aria-label="Available event commands">
            {visibleSections.length === 0 && (
              <div className="command-picker-empty" role="status">
                No commands match this search.
              </div>
            )}
            {visibleSections.map(({ title, commands }) => (
              <div key={title ?? "results"}>
                {title && <div className="command-picker-cat-header">{title}</div>}
                {commands.map((command) => (
                  <button key={command.name} type="button" className="command-picker-item"
                    onClick={() => { rememberCommand(command); onSelect(command); }}>
                    <span className="command-picker-item-code" aria-hidden="true">{getCommandIcon(command.code)}</span>
                    <span className="command-picker-item-name">{command.name}</span>
                    <span className="command-picker-item-desc">
                      {isUnsupported(command) && searching ? "Does nothing in Essentials. " : ""}{command.description}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        </>}
      </div>
    </div>
  );
}
