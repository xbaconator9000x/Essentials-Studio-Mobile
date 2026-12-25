import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { SaveBar } from "../shared/SaveBar";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useCallback, useEffect, useRef, useState } from "react";
import { confirmEditor } from "../../services/editorDialog";
import type { ScriptEntry } from "../../types";
import { collectDirtyScriptPayload } from "./scriptSavePayload";
import {
  loadScriptList,
  loadScriptSource,
  saveAllScripts,
  createScript,
  deleteScript,
} from "../../services/tauriApi";
import { useEditorRegistration } from "../../context/ProjectSaveContext";
import { ScriptListPanel } from "./ScriptListPanel";
import { CodeEditorPanel, type JumpTarget } from "./CodeEditorPanel";
import { GlobalSearchPanel, type SearchResult } from "./GlobalSearchPanel";
import "./ScriptEditor.css";

interface Props {
  projectPath: string;
  /** Script and line to open on. */
  initial?: { id: number; line: number };
  onClose?: () => void;
}

export function ScriptEditor({ projectPath, initial, onClose }: Props) {
  const [scripts, setScripts] = useState<ScriptEntry[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [currentSource, setCurrentSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingSource, setLoadingSource] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Something that failed while editing. The edits have to stay on screen.
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const phone = usePhoneLayout();
  const [scriptListOpen, setScriptListOpen] = useState(phone && !initial);
  useBackToClose(() => setScriptListOpen(true), phone && !scriptListOpen);

  // Cache: scriptId → source (both loaded originals and edits)
  const cacheRef = useRef<Map<number, string>>(new Map());
  // Track which scripts have been modified
  const [dirtyIds, setDirtyIds] = useState<Set<number>>(new Set());
  // Track original sources for dirty detection
  const originalsRef = useRef<Map<number, string>>(new Map());
  /** Titles as saved, to put back when renames are discarded. */
  const titlesRef = useRef<Map<number, string>>(new Map());

  // ── Global search state ────────────────────────────────────────
  const [searchActive, setSearchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const searchIdRef = useRef(0); // incremented to cancel in-flight searches

  // Jump target for CodeEditorPanel after search navigation
  const [jumpTo, setJumpTo] = useState<JumpTarget | null>(null);
  const jumpKeyRef = useRef(0);

  // Load script list on mount
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    loadScriptList(projectPath)
      .then((list) => {
        if (!cancelled) {
          setScripts(list);
          titlesRef.current = new Map(list.map((script) => [script.id, script.title]));
          setLoading(false);
          cacheRef.current.clear();
          originalsRef.current.clear();
          setDirtyIds(new Set());
          setSelectedId(null);
          setCurrentSource(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(String(err));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectPath]);

  // Select a script: load from cache or backend
  const handleSelect = useCallback(
    async (id: number) => {
      // Save current editor state to cache before switching
      if (selectedId !== null && currentSource !== null) {
        cacheRef.current.set(selectedId, currentSource);
      }

      setSelectedId(id);

      // Check cache first
      const cached = cacheRef.current.get(id);
      if (cached !== undefined) {
        setCurrentSource(cached);
        return;
      }

      // Load from backend
      setLoadingSource(true);
      try {
        const source = await loadScriptSource(projectPath, id);
        cacheRef.current.set(id, source);
        originalsRef.current.set(id, source);
        setCurrentSource(source);
      } catch (err) {
        setCurrentSource(`# Error loading script: ${err}`);
      } finally {
        setLoadingSource(false);
      }
    },
    [projectPath, selectedId, currentSource]
  );

  // Handle source changes from the editor
  const handleSourceChange = useCallback(
    (newSource: string) => {
      setCurrentSource(newSource);
      if (selectedId !== null) {
        cacheRef.current.set(selectedId, newSource);
        // Check if actually dirty
        const original = originalsRef.current.get(selectedId);
        setDirtyIds((prev) => {
          const next = new Set(prev);
          if (original !== undefined && newSource === original) {
            next.delete(selectedId);
          } else {
            next.add(selectedId);
          }
          return next;
        });
      }
    },
    [selectedId]
  );

  // Save all dirty scripts. Returns true on success (or nothing to save), false on failure.
  const handleSave = useCallback(async (): Promise<boolean> => {
    // Update cache with latest editor content
    if (selectedId !== null && currentSource !== null) {
      cacheRef.current.set(selectedId, currentSource);
    }

    if (dirtyIds.size === 0) return true;

    setSaving(true);
    setNotice(null);
    try {
      // Send only dirty scripts, not hundreds of untouched sources.
      // Native Save All preserves omissions; explicit deleteScript deletes.
      const changedScripts = await collectDirtyScriptPayload(
        scripts, dirtyIds, cacheRef.current,
        (id) => loadScriptSource(projectPath, id),
      );
      await saveAllScripts(projectPath, changedScripts);

      // Clear dirty state only after native save succeeds.
      for (const script of changedScripts) {
        originalsRef.current.set(script.id, script.source);
        titlesRef.current.set(script.id, script.title);
      }
      setDirtyIds(new Set());
      return true;
    } catch (err) {
      setNotice(`Not saved: ${err}`);
      return false;
    } finally {
      setSaving(false);
    }
  }, [projectPath, scripts, selectedId, currentSource, dirtyIds]);

  // Cancel all unsaved changes — restore dirty scripts from originals
  const handleCancel = useCallback(() => {
    for (const id of dirtyIds) {
      const original = originalsRef.current.get(id);
      if (original !== undefined) {
        cacheRef.current.set(id, original);
        // If this is the currently viewed script, update the editor
        if (id === selectedId) {
          setCurrentSource(original);
        }
      }
    }
    setScripts((prev) => prev.map((script) => ({ ...script, title: titlesRef.current.get(script.id) ?? script.title })));
    setDirtyIds(new Set());
  }, [dirtyIds, selectedId]);

  const isDirty = dirtyIds.size > 0;
  const requestClose = async () => {
    if (isDirty && !(await confirmEditor("You have unsaved script changes. Discard them and close?"))) return;
    handleCancel();
    onClose?.();
  };
  // Registered save must reject on failure so the global saveAll surfaces it;
  // handleSave itself returns a boolean for the OK button's close decision.
  useEditorRegistration(
    "scripts",
    useCallback(async () => { if (!(await handleSave())) throw new Error("Script save failed"); }, [handleSave]),
    handleCancel,
    isDirty
  );

  /** Take a fresh list from the project, keeping renames that are not saved yet. */
  const takeList = useCallback((list: ScriptEntry[]) => {
    titlesRef.current = new Map(list.map((script) => [script.id, script.title]));
    setScripts((prev) => {
      const shown = new Map(prev.map((script) => [script.id, script.title]));
      return list.map((script) => dirtyIds.has(script.id) ? { ...script, title: shown.get(script.id) ?? script.title } : script);
    });
  }, [dirtyIds]);

  // Create a new script
  const handleCreate = useCallback(
    async (afterId: number): Promise<number | null> => {
      try {
        const updated = await createScript(projectPath, "New Script", afterId);
        takeList(updated);
        return updated.find((script) => !scripts.some((old) => old.id === script.id))?.id ?? null;
      } catch (err) {
        setNotice(`Could not add the script: ${err}`);
        return null;
      }
    },
    [projectPath, scripts, takeList]
  );

  // Delete a script
  const handleDelete = useCallback(
    async (id: number) => {
      const script = scripts.find((s) => s.id === id);
      const title = script?.title ?? `#${id}`;
      if (!(await confirmEditor(`Delete script "${title}"?`))) return;
      try {
        const updated = await deleteScript(projectPath, id);
        takeList(updated);
        cacheRef.current.delete(id);
        originalsRef.current.delete(id);
        setDirtyIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        if (selectedId === id) {
          setSelectedId(null);
          setCurrentSource(null);
        }
      } catch (err) {
        setNotice(`Could not delete the script: ${err}`);
      }
    },
    [projectPath, scripts, selectedId, takeList]
  );

  // Rename a script (local only — saved with next save_all)
  const handleRename = useCallback(
    (id: number, newTitle: string) => {
      setScripts((prev) =>
        prev.map((s) => (s.id === id ? { ...s, title: newTitle } : s))
      );
      // Mark dirty so it gets saved
      setDirtyIds((prev) => new Set(prev).add(id));
    },
    []
  );

  // ── Global search logic ────────────────────────────────────────

  /** Search all script sources for query (case-insensitive). Cancellable. */
  const runSearch = useCallback(async (query: string) => {
    const id = ++searchIdRef.current;
    setSearching(true);

    const results: SearchResult[] = [];
    const lowerQuery = query.toLowerCase();

    for (const script of scripts) {
      if (searchIdRef.current !== id) return; // cancelled by newer search

      let source = cacheRef.current.get(script.id);
      if (source === undefined) {
        try {
          source = await loadScriptSource(projectPath, script.id);
          if (searchIdRef.current !== id) return;
          cacheRef.current.set(script.id, source);
          originalsRef.current.set(script.id, source);
        } catch {
          continue;
        }
      }

      const lines = source.split("\n");
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const line = lines[lineIdx];
        const lower = line.toLowerCase();
        let idx = 0;
        while ((idx = lower.indexOf(lowerQuery, idx)) !== -1) {
          results.push({
            scriptId: script.id,
            scriptTitle: script.title,
            line: lineIdx + 1,
            ch: idx,
            lineContent: line,
            matchLength: lowerQuery.length,
          });
          idx += lowerQuery.length;
          if (results.length >= 1000) break;
        }
        if (results.length >= 1000) break;
      }
      if (results.length >= 1000) break;
    }

    if (searchIdRef.current === id) {
      setSearchResults(results);
      setSearching(false);
    }
  }, [projectPath, scripts]);

  /** Debounce: run search 300 ms after the user stops typing. */
  useEffect(() => {
    if (!searchActive) return;
    if (!searchQuery.trim()) {
      ++searchIdRef.current; // cancel any in-flight search
      setSearchResults([]);
      setSearching(false);
      return;
    }
    const timer = setTimeout(() => runSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery, searchActive, runSearch]);

  /** Navigate to a search result: select the script then jump to the line. */
  const handleNavigate = useCallback(async (
    scriptId: number,
    line: number,
    ch: number,
    matchLength: number,
  ) => {
    setSearchActive(false);
    await handleSelect(scriptId);
    setJumpTo({ line, ch, length: matchLength, key: ++jumpKeyRef.current });
  }, [handleSelect]);

  const initialRef = useRef(initial);
  useEffect(() => {
    const wanted = initialRef.current;
    if (!wanted || !scripts.some((script) => script.id === wanted.id)) return;
    initialRef.current = undefined;
    void handleNavigate(wanted.id, wanted.line, 0, 0);
  }, [scripts, handleNavigate]);

  // ── Keyboard shortcuts ─────────────────────────────────────────

  // Keyboard shortcut: Ctrl+S
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleSave]);

  // Ctrl+Shift+F: open global search
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setSearchActive(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  if (loading) {
    return (
      <div className="script-editor">
        <div className="script-editor-message">Loading scripts...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="script-editor">
        <div className="script-editor-message error">{error}</div>
      </div>
    );
  }

  return (
    <div className={`script-editor-wrapper${scriptListOpen ? " scripts-open" : ""}`}>
      <div className="script-editor"
        onClickCapture={(event) => {
          const target = event.target as HTMLElement;
          if (scriptListOpen && target.closest(".script-list-item") && !target.closest("button, input")) {
            setScriptListOpen(false);
          }
        }}
        onKeyDownCapture={(event) => {
          if (scriptListOpen && (event.key === "Enter" || event.key === " ") &&
              (event.target as HTMLElement).closest(".script-list-item") &&
              !(event.target as HTMLElement).closest("input")) setScriptListOpen(false);
        }}>
        <div className="script-mobile-header">
          <span className="script-mobile-current">
            {selectedId === null ? "Choose a Ruby script" : (scripts.find(item => item.id === selectedId)?.title ?? "Ruby script")}
          </span>
          <button type="button" aria-label={scriptListOpen ? "Close Ruby script picker" : "Browse Ruby scripts"}
            aria-expanded={scriptListOpen}
            onClick={() => setScriptListOpen(open => !open)}>
            {scriptListOpen ? "Close list" : "Scripts"}
          </button>
          <button type="button" className="phone-close" aria-label="Close script editor" onClick={() => void requestClose()}>×</button>
        </div>
        {searchActive ? (
          <GlobalSearchPanel
            query={searchQuery}
            results={searchResults}
            searching={searching}
            onQueryChange={setSearchQuery}
            onClose={() => setSearchActive(false)}
            onNavigate={handleNavigate}
          />
        ) : (
          <ScriptListPanel
            scripts={scripts}
            selectedId={selectedId}
            dirtyIds={dirtyIds}
            onSelect={handleSelect}
            onCreate={handleCreate}
            onDelete={handleDelete}
            onRename={handleRename}
            onSearchOpen={() => setSearchActive(true)}
          />
        )}
        <CodeEditorPanel
          source={currentSource}
          loading={loadingSource}
          onSourceChange={handleSourceChange}
          jumpTo={jumpTo}
        />
        {saving && <div className="script-saving-indicator">Saving...</div>}
      </div>
      {notice && <div className="db-save-error" role="alert">{notice}</div>}
<SaveBar dirty={isDirty} saving={saving} onSave={handleSave} onDiscard={handleCancel}
        onCancel={() => void requestClose()} onClose={onClose}
        className="db-bottom-bar" saveClass="db-save-btn" cancelClass="db-cancel-btn" />
    </div>
  );
}
