import { useCallback, useRef, useState } from "react";
import type { ScriptEntry } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { BottomSheet } from "../shared/BottomSheet";

interface Props {
  scripts: ScriptEntry[];
  selectedId: number | null;
  dirtyIds: Set<number>;
  onSelect: (id: number) => void;
  /** Resolves to the new script, so that it can be named straight away. */
  onCreate: (afterId: number) => Promise<number | null>;
  onDelete: (id: number) => void;
  onRename: (id: number, newTitle: string) => void;
  onSearchOpen: () => void;
}

export function ScriptListPanel({
  scripts,
  selectedId,
  dirtyIds,
  onSelect,
  onCreate,
  onDelete,
  onRename,
  onSearchOpen,
}: Props) {
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    scriptId: number;
  } | null>(null);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [query, setQuery] = useState("");
  const text = query.trim().toLocaleLowerCase();
  const visibleScripts = text ? scripts.filter((script) => script.title.toLocaleLowerCase().includes(text)) : scripts;
  const renameRef = useRef<HTMLInputElement>(null);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent, scriptId: number) => {
      e.preventDefault();
      setContextMenu({ x: e.clientX, y: e.clientY, scriptId });
    },
    []
  );

  const closeContextMenu = useCallback(() => setContextMenu(null), []);
  const phone = usePhoneLayout();
  useBackToClose(closeContextMenu, contextMenu !== null && !phone);

  const handleStartRename = useCallback(
    (id: number) => {
      const script = scripts.find((s) => s.id === id);
      if (script) {
        setRenamingId(id);
        setRenameValue(script.title);
        setContextMenu(null);
        setTimeout(() => renameRef.current?.select(), 0);
      }
    },
    [scripts]
  );

  const handleFinishRename = useCallback(() => {
    const current = scripts.find((script) => script.id === renamingId)?.title;
    if (renamingId !== null && renameValue.trim() && renameValue.trim() !== current) {
      onRename(renamingId, renameValue.trim());
    }
    setRenamingId(null);
  }, [renamingId, renameValue, onRename, scripts]);

  const createAfter = async (afterId: number) => {
    const id = await onCreate(afterId);
    if (id === null) return;
    setQuery("");
    setRenamingId(id);
    setRenameValue("New Script");
    setTimeout(() => {
      renameRef.current?.scrollIntoView?.({ block: "center" });
      renameRef.current?.select();
    }, 0);
  };

  const actions = (id: number) => (
    <>
      <button onClick={() => handleStartRename(id)}>Rename</button>
      <button onClick={() => { void createAfter(id); closeContextMenu(); }}>Insert Below</button>
      <hr />
      <button className="danger" onClick={() => { onDelete(id); closeContextMenu(); }}>Delete</button>
    </>
  );

  // Main starts the game and never returns, so a script after it would not run.
  const main = scripts.length - 1;
  const lastScriptId = scripts[main > 0 && scripts[main].title === "Main" ? main - 1 : main]?.id ?? 0;

  return (
    <div className="script-list-panel" onClick={closeContextMenu}>
      <div className="script-list-header">
        <span>Scripts</span>
        <div style={{ display: "flex", gap: 4 }}>
          <button
            className="script-list-add-btn"
            title="Find in all scripts (Ctrl+Shift+F)"
            aria-label="Find text in all scripts"
            onClick={onSearchOpen}
          >
            ⌕
          </button>
          <button
            className="script-list-add-btn"
            title="New script"
            aria-label="New script"
            onClick={() => void createAfter(selectedId ?? lastScriptId)}
          >
            +
          </button>
        </div>
      </div>
      <input type="search" className="script-list-search" aria-label="Search script names"
        placeholder="Search script names" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="script-list-items">
        {visibleScripts.map((script) => (
          <div
            key={script.id}
            className={`script-list-item${script.id === selectedId ? " selected" : ""}`}
            onClick={() => onSelect(script.id)}
            onContextMenu={(e) => handleContextMenu(e, script.id)}
            onDoubleClick={() => handleStartRename(script.id)}
          >
            {renamingId === script.id ? (
              <input
                ref={renameRef}
                className="script-rename-input"
                aria-label="Script name"
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                onBlur={handleFinishRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleFinishRename();
                  if (e.key === "Escape") setRenamingId(null);
                }}
                autoFocus
              />
            ) : (
              <>
                {dirtyIds.has(script.id) && (
                  <span className="script-dirty-dot" title="Unsaved changes" />
                )}
                <span className="script-list-title">{script.title || "(untitled)"}</span>
                <button type="button" className="script-list-more" aria-label={`Actions for ${script.title || "untitled script"}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    const box = event.currentTarget.getBoundingClientRect();
                    setContextMenu({
                      x: Math.max(8, box.right - 180), y: Math.min(box.bottom, window.innerHeight - 170), scriptId: script.id,
                    });
                  }}>⋮</button>
              </>
            )}
          </div>
        ))}
      </div>

      {contextMenu && (phone
        ? <BottomSheet title={scripts.find((script) => script.id === contextMenu.scriptId)?.title || "Script"} onClose={closeContextMenu}>
            <div className="script-sheet-actions">{actions(contextMenu.scriptId)}</div>
          </BottomSheet>
        : <div className="script-context-menu" style={{ left: contextMenu.x, top: contextMenu.y }}>{actions(contextMenu.scriptId)}</div>
      )}
    </div>
  );
}
