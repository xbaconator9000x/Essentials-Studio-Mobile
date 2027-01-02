import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { confirmEditor } from "../../services/editorDialog";
import type {
  RpgEvent,
  EventPage,
  EventCommand,
} from "../../types";
import {
  type CommandDef,
} from "../../services/eventCommands";
import { loadEvent, saveEvent, loadSystemData } from "../../services/tauriApi";
import { useUndoable } from "../../hooks/useUndoable";
import { saveEventSnapshot } from "../../services/eventSaveGuards";
import { syncMoveRouteRows } from "../../services/moveRoutes";
import { CommandEditingContext } from "./commandContext";
import { updateEventCommandParam } from "../../services/eventEditorMutation";
import { useEditorRegistration, useProjectSave } from "../../context/ProjectSaveContext";
import { isAirborne, withAirborne } from "../../services/eventName";
import { isAtLeast, projectVersion } from "../../services/projectVersion";
import { replaceMultiLineBlock } from "../../services/eventMultiLineEdit";
import { EventCommandPicker } from "./EventCommandPicker";
import { SaveSnippet } from "./RecipePicker";
import { placeCommands } from "../../services/snippets";
import type { PbsIndex } from "../../services/pbsIndex";
import { PageProperties } from "./parts/PageProperties";
import { CommandRow, MultiLineBlock, isTextEditableCommand } from "./parts/CommandRow";
import { hasParamEditor } from "./CommandParamEditor";
import {
  PARENT_CONT,
  addConditionalElseArm,
  removeEmptyConditionalElseArm,
  canMoveCommandBlock,
  cloneCommandBlock,
  cutCommandBlock,
  deleteEditableCommandBlock,
  getEditableCommandRange,
  getCommandInsertionIndex,
  getCommandInsertionIndent,
  createEventCommandInsertion,
  syncBranchArms,
  moveCommandBlock,
  prepareCommandBlockPaste,
  toVisualBlocks,
} from "./parts/commandHelpers";
import { duplicateEventPage, moveEventPage } from "./eventPageOperations";
import { findEventCommandMatches, nextEventCommandMatch } from "./eventCommandSearch";
import { getEventCommandClipboard, setEventCommandClipboard } from "./eventCommandClipboard";
import "./EventEditor.css";

interface Props {
  projectPath: string;
  mapId: number;
  eventId: number;
  /** Initial event name from EventInfo (shown before full data loads) */
  eventName: string;
  onClose: () => void;
  mapInfos?: Record<number, import("../../types").MapInfo>;
  pbsIndex?: PbsIndex;
  mapEvents?: readonly { id: number; name: string }[];
  /** Page and command to open on. */
  focus?: { page: number; command?: number };
}

export function EventEditor({
  projectPath,
  mapId,
  eventId,
  eventName,
  onClose,
  mapInfos,
  pbsIndex,
  mapEvents,
  focus,
}: Props) {
  const { value: event, set: setEvent, setWithoutHistory, resetHistory, undo, redo, canUndo, canRedo } = useUndoable<RpgEvent>(null);
  const { saveAll: saveProjectAll, unregister: unregisterSavedEvent } = useProjectSave();
  const [activePage, setActivePage] = useState(0);
  const [pageActionsOpen, setPageActionsOpen] = useState(false);
  const eventOverlayRef = useRef<HTMLDivElement>(null);
  // Android WebView may shrink only the visual viewport rather than the layout
  // viewport. Keep the entire editor and its footer above the actual keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    const overlay = eventOverlayRef.current;
    if (!viewport || !overlay || !Number.isFinite(viewport.height)) return;
    let expandedHeight = window.innerHeight;
    const sync = () => {
      if (window.innerWidth <= 900 && Math.abs(viewport.scale - 1) < 0.01) {
        const covered = Math.max(window.innerHeight, expandedHeight) - viewport.height;
        const keyboardVisible = covered > 100;
        if (!keyboardVisible) expandedHeight = window.innerHeight;
        if (keyboardVisible && viewport.height > 0) {
          overlay.dataset.keyboardOpen = "true";
          overlay.style.setProperty("--event-visible-height", `${Math.floor(viewport.height)}px`);
          overlay.style.setProperty("--event-visible-top", `${Math.max(0, viewport.offsetTop)}px`);
          return;
        }
      }
      delete overlay.dataset.keyboardOpen;
      overlay.style.removeProperty("--event-visible-height");
      overlay.style.removeProperty("--event-visible-top");
    };
    const reset = () => { expandedHeight = window.innerHeight; sync(); };
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    window.addEventListener("orientationchange", reset);
    sync();
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      window.removeEventListener("orientationchange", reset);
    };
  }, []);
  const [selectedCommand, setSelectedCommand] = useState(-1);
  const [commandSearch, setCommandSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const toggleSearch = () => {
    setCommandSearch("");
    setSearchOpen(!searchOpen);
    // The field is hidden until the next render on a phone.
    if (!searchOpen) setTimeout(() => searchInputRef.current?.focus(), 0);
  };
  const commandListRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef(focus);
  // Reveal a search match without hiding unrelated RMXP commands or changing their indices.
  useEffect(() => {
    if (!commandSearch.trim() || selectedCommand < 0) return;
    commandListRef.current?.querySelector(".event-command-row.selected")
      ?.scrollIntoView?.({ block: "nearest" });
  }, [commandSearch, selectedCommand]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [keeping, setKeeping] = useState<EventCommand[] | null>(null);
  const [keptNote, setKeptNote] = useState("");
  const [editingCommand, setEditingCommand] = useState<number | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"commands" | "properties">("commands");
  const [propertiesCollapsed, setPropertiesCollapsed] = useState(
    () => typeof window !== "undefined" && window.innerWidth <= 700
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingAll, setSavingAll] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const savingAllRef = useRef(false);
  const revisionRef = useRef(0);
  const activeInlineDraftCommitRef = useRef<(() => void) | null>(null);
  const inlineDraftActiveRef = useRef(false);
  const dirtyBeforeInlineDraftRef = useRef(false);
  const pageActionPendingRef = useRef(false);
  const pageRemovalPendingRef = useRef(false);
  const persistRef = useRef<(closeOnSuccess: boolean, propagateErrors?: boolean) => Promise<void>>(
    async () => {},
  );
  const registerActiveInlineDraftCommit = useCallback((commit: (() => void) | null) => {
    activeInlineDraftCommitRef.current = commit;
  }, []);
  const commitActiveInlineDraft = useCallback(async () => {
    const commit = activeInlineDraftCommitRef.current;
    if (!commit) return;
    commit();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }, []);
  const commitDraftBeforeAction = useCallback((action: () => void) => {
    if (pageActionPendingRef.current || pageRemovalPendingRef.current) return;
    if (!activeInlineDraftCommitRef.current) {
      action();
      return;
    }
    pageActionPendingRef.current = true;
    void commitActiveInlineDraft()
      .then(action)
      .catch((cause) => setSaveError(`Could not commit the active edit: ${String(cause)}`))
      .finally(() => { pageActionPendingRef.current = false; });
  }, [commitActiveInlineDraft]);
  const switchEventPage = useCallback((pageIndex: number) => {
    commitDraftBeforeAction(() => {
      const current = eventRef.current;
      if (!current || pageIndex < 0 || pageIndex >= current.pages.length) return;
      setActivePage(pageIndex);
      setPageActionsOpen(false);
      setSelectedCommand(-1);
      setEditingCommand(null);
    });
  }, [commitDraftBeforeAction]);
  // Committing dialogue typed further up the page can add or remove lines, so
  // find where the tapped command ended up before acting on it.
  const runAtCommand = useCallback((index: number, action: (index: number) => void) => {
    const countCommands = () => eventRef.current?.pages[activePage]?.list.length ?? 0;
    const before = countCommands();
    commitDraftBeforeAction(() => action(
      editingCommand !== null && editingCommand < index ? index + countCommands() - before : index,
    ));
  }, [activePage, commitDraftBeforeAction, editingCommand]);
  const startCommandEdit = useCallback((index: number) => {
    runAtCommand(index, (current) => {
      setSelectedCommand(current);
      setEditingCommand(current);
    });
  }, [runAtCommand]);
  const openCommandPicker = useCallback(() => {
    commitDraftBeforeAction(() => setShowPicker(true));
  }, [commitDraftBeforeAction]);
  const addCommandAt = useCallback((index: number) => {
    runAtCommand(index, (current) => {
      setSelectedCommand(current);
      setEditingCommand(null);
      setShowPicker(true);
    });
  }, [runAtCommand]);
  const handleInlineDraftChange = useCallback(() => {
    if (!inlineDraftActiveRef.current) {
      dirtyBeforeInlineDraftRef.current = dirty;
      inlineDraftActiveRef.current = true;
    }
    setDirty(true);
    setSaveNotice(null);
    setSaveError(null);
  }, [dirty]);
  const handleInlineDraftCommit = useCallback(() => {
    inlineDraftActiveRef.current = false;
  }, []);
  const handleInlineDraftCancel = useCallback(() => {
    if (!inlineDraftActiveRef.current) return;
    inlineDraftActiveRef.current = false;
    setDirty(dirtyBeforeInlineDraftRef.current);
  }, []);
  // A render can lag behind a just-queued React edit. Never save an older
  // event object under the revision of that not-yet-rendered edit.
  const renderRevision = revisionRef.current;
  const eventRef = useRef(event);
  eventRef.current = event;
  const [clipboard, setClipboard] = useState<EventCommand[]>(() => getEventCommandClipboard(projectPath));
  const [switchNames, setSwitchNames] = useState<string[]>([]);
  const [modern, setModern] = useState(false);
  useEffect(() => {
    let current = true;
    void projectVersion(projectPath).then((version) => { if (current) setModern(isAtLeast(version, "22")); });
    return () => { current = false; };
  }, [projectPath]);
  const [variableNames, setVariableNames] = useState<string[]>([]);

  // Load switch/variable names from System.rxdata
  useEffect(() => {
    let cancelled = false;
    loadSystemData(projectPath).then((sys) => {
      if (!cancelled) {
        setSwitchNames(sys.switches ?? []);
        setVariableNames(sys.variables ?? []);
      }
    }).catch(() => { /* ignore - names just won't show */ });
    return () => { cancelled = true; };
  }, [projectPath]);

  // Load full event data
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await loadEvent(projectPath, mapId, eventId);
        if (!cancelled) {
          setWithoutHistory(data);
          resetHistory();
          const start = focusRef.current;
          setActivePage(start && start.page < data.pages.length ? start.page : 0);
          setPageActionsOpen(false);
          setSelectedCommand(start?.command ?? -1);
          setEditingCommand(null);
          setCommandSearch("");
          setShowPicker(false);
          setClipboard(getEventCommandClipboard(projectPath));
          revisionRef.current = 0;
          setDirty(false);
          setSaveNotice(null);
          setSaveError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(String(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [projectPath, mapId, eventId, setWithoutHistory, resetHistory]);

  // Undoing page creation or redoing deletion can shrink the page array.
  // Reconcile the navigation cursor with that snapshot before any subsequent
  // property/command edit can target a nonexistent page.
  useEffect(() => {
    if (!event || !event.pages.length || activePage < event.pages.length) return;
    setActivePage(event.pages.length - 1);
    setSelectedCommand(-1);
    setEditingCommand(null);
    setPageActionsOpen(false);
  }, [event, activePage]);
  const page: EventPage | null =
    event && event.pages[activePage] ? event.pages[activePage] : null;

  // Arriving from a search result, bring its command into view once.
  useEffect(() => {
    if (!event || loading || focusRef.current?.command === undefined) return;
    focusRef.current = undefined;
    commandListRef.current?.querySelector(".event-command-row.selected")?.scrollIntoView?.({ block: "center" });
  }, [event, loading]);

  // Match visual blocks, retaining the original RMXP command indices.
  // End markers, Else and When belong to their block: nothing to act on alone.
  const selectedRange = page ? getEditableCommandRange(page.list, selectedCommand) : null;
  const selectedCode = page?.list[selectedCommand]?.code ?? 0;
  const canEditSelected = isTextEditableCommand(selectedCode) || hasParamEditor(selectedCode);
  const commandMatches = page && commandSearch.trim()
    ? findEventCommandMatches(page.list, commandSearch, mapInfos, switchNames, variableNames)
    : [];
  const navigateCommandMatch = (direction: -1 | 1) => {
    if (!commandMatches.length) return;
    const next = nextEventCommandMatch(commandMatches, selectedCommand, direction);
    commitDraftBeforeAction(() => {
      setEditingCommand(null);
      setSelectedCommand(next);
    });
  };

  // --- Editing functions ---

  const updatePage = useCallback(
    (updater: (page: EventPage) => EventPage) => {
      if (!event || !event.pages[activePage]) return;
      revisionRef.current += 1;
      setSaveNotice(null);
      setSaveError(null);
      setEvent((prev) => {
        if (!prev) return prev;
        if (!prev.pages[activePage]) return prev;
        const pages = [...prev.pages];
        pages[activePage] = updater(pages[activePage]);
        return { ...prev, pages };
      });
      setDirty(true);
    },
    [event, activePage, setEvent]
  );

  const copySelectedCommand = useCallback(() => {
    if (!page || selectedCommand < 0) return;
    const block = cloneCommandBlock(page.list, selectedCommand);
    if (block.length > 0) {
      setEventCommandClipboard(projectPath, block);
      setClipboard(getEventCommandClipboard(projectPath));
    }
  }, [page, selectedCommand, projectPath]);

  const cutSelectedCommand = useCallback(() => {
    if (!page) return;
    const cut = cutCommandBlock(page.list, selectedCommand);
    if (!cut) return;
    // Verify clipboard storage before modifying the source event.
    setEventCommandClipboard(projectPath, cut.clipboard);
    const copied = getEventCommandClipboard(projectPath);
    if (copied.length !== cut.clipboard.length) return;
    setClipboard(copied);
    updatePage((p) => ({ ...p, list: cut.list }));
    setEditingCommand(null);
    setSelectedCommand(cut.selectedIndex);
  }, [page, selectedCommand, projectPath, updatePage]);

  const pasteCommand = useCallback(() => {
    if (!page) return;
    const projectClipboard = getEventCommandClipboard(projectPath);
    if (!projectClipboard.length) return;
    const insertAt = getCommandInsertionIndex(page.list, selectedCommand);
    if (insertAt < 0) return;
    const destinationIndent = getCommandInsertionIndent(page.list, selectedCommand);
    const pasted = prepareCommandBlockPaste(projectClipboard, destinationIndent);
    if (!pasted.length) return;
    updatePage((p) => {
      const list = [...p.list];
      list.splice(insertAt, 0, ...pasted);
      return { ...p, list };
    });
    setSelectedCommand(insertAt);
  }, [page, selectedCommand, projectPath, updatePage]);

  const duplicateSelectedCommand = useCallback(() => {
    if (!page || selectedCommand < 0) return;
    const block = cloneCommandBlock(page.list, selectedCommand);
    if (block.length === 0) return;
    const range = getEditableCommandRange(page.list, selectedCommand);
    if (!range) return;
    // A structural opener owns its complete subtree. Using range.end here
    // selects its 412/413 closing marker, which is intentionally non-editable
    // and makes Duplicate silently fail for otherwise valid branches/loops.
    const insertAt = getCommandInsertionIndex(page.list, range.start);
    if (insertAt < 0 || insertAt <= range.end) return;
    updatePage((p) => {
      const list = [...p.list];
      list.splice(insertAt, 0, ...block);
      return { ...p, list };
    });
    setSelectedCommand(insertAt);
  }, [page, selectedCommand, updatePage]);

  const moveSelectedCommand = useCallback((direction: "up" | "down") => {
    if (!page || selectedCommand < 0) return;
    const moved = moveCommandBlock(page.list, selectedCommand, direction);
    if (!moved) return;
    updatePage((p) => ({ ...p, list: moved.list }));
    setSelectedCommand(moved.selectedIndex);
  }, [page, selectedCommand, updatePage]);

  const handleAddElseArm = useCallback(() => {
    if (!page || selectedCommand < 0) return;
    const result = addConditionalElseArm(page.list, selectedCommand);
    if (!result) return;
    updatePage((p) => ({ ...p, list: result.list }));
    setSelectedCommand(result.selectedIndex);
    setEditingCommand(null);
  }, [page, selectedCommand, updatePage]);

  const handleRemoveEmptyElseArm = useCallback(() => {
    if (!page || selectedCommand < 0) return;
    const result = removeEmptyConditionalElseArm(page.list, selectedCommand);
    if (!result) return;
    updatePage((p) => ({ ...p, list: result.list }));
    setSelectedCommand(result.selectedIndex);
    setEditingCommand(null);
  }, [page, selectedCommand, updatePage]);

  const handleInsertCommand = useCallback(
    (def: CommandDef) => {
      if (!page) return;
      const newCommands = createEventCommandInsertion(
        def.code, getCommandInsertionIndent(page.list, selectedCommand), def.defaultParams,
      );
      if (!newCommands.length) return;

      // Insert after the entire block (past any continuations)
      const insertAt = getCommandInsertionIndex(page.list, selectedCommand);
      if (insertAt < 0) return;
      updatePage((p) => {
        const list = [...p.list];
        list.splice(insertAt, 0, ...newCommands);
        return { ...p, list };
      });
      setSelectedCommand(insertAt);
      setShowPicker(false);
      // A new command nearly always needs filling in, so open it straight away.
      setEditingCommand(isTextEditableCommand(def.code) || hasParamEditor(def.code) ? insertAt : null);
    },
    [page, selectedCommand, updatePage]
  );

  /** Puts in a recipe or snippet, and the page some recipes come with. */
  const insertPiece = useCallback((commands: EventCommand[], extraPage?: EventPage) => {
    if (!page) return;
    const insertAt = getCommandInsertionIndex(page.list, selectedCommand);
    const placed = placeCommands(commands, getCommandInsertionIndent(page.list, selectedCommand));
    if (insertAt < 0 || !placed.length) return;
    setEvent((prev) => prev && {
      ...prev,
      pages: [
        ...prev.pages.map((one, index) => index === activePage
          ? { ...one, list: [...one.list.slice(0, insertAt), ...placed, ...one.list.slice(insertAt)] } : one),
        ...(extraPage ? [extraPage] : []),
      ],
    });
    setDirty(true);
    setSelectedCommand(insertAt);
    setEditingCommand(null);
    setShowPicker(false);
  }, [page, selectedCommand, activePage, setEvent]);

  const handleDeleteCommand = useCallback(
    (index: number) => {
      if (!page) return;
      const result = deleteEditableCommandBlock(page.list, index);
      if (!result) return;
      updatePage((p) => ({ ...p, list: result.list }));
      setSelectedCommand(result.selectedIndex);
    },
    [page, updatePage]
  );

  const handleUpdateCommandParam = useCallback(
    (index: number, paramIndex: number, value: unknown) => {
      updatePage((p) => {
        const next = updateEventCommandParam(p, index, paramIndex, value);
        return { ...next, list: syncMoveRouteRows(syncBranchArms(next.list, index), index) };
      });
    },
    [updatePage]
  );

  // A native save is an acknowledgement of one immutable event revision,
  // not of later page/command edits made while the write is pending.
  const persist = useCallback(async (closeOnSuccess: boolean, propagateErrors = false) => {
    if (savingRef.current) {
      console.info("[event-save] rejected: write already in progress", { eventId, mapId });
      if (propagateErrors) throw new Error("Event save already in progress");
      return;
    }
    if (!event) {
      console.info("[event-save] rejected: event data not loaded", { eventId, mapId, dirty });
      if (propagateErrors && dirty) throw new Error("Event data is not loaded");
      return;
    }
    if (revisionRef.current !== renderRevision) {
      console.info("[event-save] rejected: render revision pending", {
        eventId, mapId, revision: revisionRef.current, renderRevision,
      });
      setDirty(true);
      setSaveError("An event edit is still updating. Save again once it appears.");
      if (propagateErrors) throw new Error("Event edit is still updating; save cancelled");
      return;
    }
    if (!dirty) {
      console.info("[event-save] no dirty edits", { eventId, mapId, closeOnSuccess });
      if (closeOnSuccess) {
        console.info("[event-save] requesting close without write", { eventId, mapId });
        onClose();
      }
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    console.info("[event-save] native write started", {
      eventId, mapId, revision: renderRevision, closeOnSuccess,
    });
    try {
      const current = await saveEventSnapshot(
        event, renderRevision, () => revisionRef.current,
        (snapshot) => saveEvent(projectPath, mapId, snapshot),
      );
      if (current) {
        console.info("[event-save] native write completed", { eventId, mapId, revision: renderRevision });
        setDirty(false);
        if (closeOnSuccess) {
          console.info("[event-save] requesting close after write", { eventId, mapId });
          // Remove the completed editor synchronously before a rapid Save All/export.
          unregisterSavedEvent(`event-${projectPath}-${mapId}-${eventId}`);
          onClose();
        }
      } else {
        console.info("[event-save] write completed but newer edits remain", { eventId, mapId });
        setDirty(true);
        setSaveError("Newer event edits remain unsaved. Save again before closing.");
        if (propagateErrors) throw new Error("Newer event edits remain unsaved");
      }
    } catch (err) {
      console.error("[event-save] native write failed", {
        eventId, mapId, errorType: err instanceof Error ? err.name : typeof err,
      });
      setDirty(true);
      setSaveError(`Save failed: ${String(err)}`);
      if (propagateErrors) throw err;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [event, dirty, renderRevision, projectPath, mapId, eventId, onClose, unregisterSavedEvent]);
  persistRef.current = persist;

  // Include open event dialogs in Save All, project switching and ZIP export.
  // Unlike a button save, a global save must propagate failures to its caller.
  const saveForProject = useCallback(async () => {
    await commitActiveInlineDraft();
    await persistRef.current(false, true);
  }, [commitActiveInlineDraft]);
  const handleSaveAll = useCallback(async () => {
    if (savingAllRef.current) return;
    savingAllRef.current = true;
    setSavingAll(true);
    setSaveNotice(null);
    setSaveError(null);
    try {
      await commitActiveInlineDraft();
      await saveProjectAll();
      setSaveNotice("All changes saved.");
    } catch (cause) {
      setSaveError(`Save All failed: ${String(cause)}`);
    } finally {
      savingAllRef.current = false;
      setSavingAll(false);
    }
  }, [commitActiveInlineDraft, saveProjectAll]);
  const discardForProject = useCallback(() => {
    if (!savingRef.current) onClose();
  }, [onClose]);
  useEditorRegistration(`event-${projectPath}-${mapId}-${eventId}`, saveForProject, discardForProject, dirty);

  const handleOk = useCallback(async () => {
    console.info("[event-save] OK activated", { eventId, mapId });
    await commitActiveInlineDraft();
    await persistRef.current(true);
  }, [commitActiveInlineDraft, eventId, mapId]);
  const handleSave = useCallback(async () => {
    await commitActiveInlineDraft();
    await persistRef.current(false);
  }, [commitActiveInlineDraft]);
  const handleAddEventPage = useCallback(() => {
    commitDraftBeforeAction(() => {
      const current = eventRef.current;
      if (!current) return;
      const newPage: EventPage = {
        condition: { switch1_valid: false, switch2_valid: false, variable_valid: false, self_switch_valid: false, switch1_id: 1, switch2_id: 1, variable_id: 1, variable_value: 0, self_switch_ch: "A" },
        graphic: { tile_id: 0, character_name: "", character_hue: 0, direction: 2, pattern: 0, opacity: 255, blend_type: 0 },
        move_type: 0, move_speed: 3, move_frequency: 3,
        move_route: { repeat: true, skippable: false, list: [{ code: 0, parameters: [] }] },
        walk_anime: true, step_anime: false, direction_fix: false, through: false, always_on_top: false,
        trigger: 0,
        list: [{ code: 0, indent: 0, parameters: [] }],
      };
      setEvent((previous) => previous
        ? { ...previous, pages: [...previous.pages, newPage] }
        : previous);
      setActivePage(current.pages.length);
      setSelectedCommand(-1);
      revisionRef.current += 1;
      setSaveNotice(null);
      setSaveError(null);
      setDirty(true);
    });
  }, [commitDraftBeforeAction, setEvent]);
  const handleRemoveEventPage = useCallback(() => {
    if (pageActionPendingRef.current || pageRemovalPendingRef.current || savingRef.current) return;
    commitDraftBeforeAction(() => {
      const current = eventRef.current;
      if (!current || current.pages.length <= 1 || !current.pages[activePage]) return;
      const revision = revisionRef.current;
      const target = current.pages[activePage];
      pageRemovalPendingRef.current = true;
      void confirmEditor(`Remove event page ${activePage + 1} and its commands? You can undo this change.`)
        .then(confirmed => {
          // A confirmation from a prior event or revision is never permission
          // to remove a page from a different snapshot.
          const latest = eventRef.current;
          if (!confirmed || revision !== revisionRef.current || latest?.pages[activePage] !== target || savingRef.current) return;
          setEvent(previous => {
            if (!previous || previous.pages.length <= 1 || previous.pages[activePage] !== target) return previous;
            return { ...previous, pages: previous.pages.filter((_, index) => index !== activePage) };
          });
          setActivePage(Math.min(activePage, latest.pages.length - 2));
          setSelectedCommand(-1);
          setEditingCommand(null);
          revisionRef.current += 1;
          setSaveNotice(null);
          setSaveError(null);
          setDirty(true);
        })
        .catch(cause => setSaveError(`Could not confirm page removal: ${String(cause)}`))
        .finally(() => { pageRemovalPendingRef.current = false; });
    });
  }, [activePage, commitDraftBeforeAction, setEvent]);

  const handleDuplicateEventPage = useCallback(() => {
    commitDraftBeforeAction(() => {
      const current = eventRef.current;
      if (!current || !current.pages[activePage]) return;
      setEvent((previous) => previous
        ? { ...previous, pages: duplicateEventPage(previous.pages, activePage) } : previous);
      setActivePage(activePage + 1);
      setSelectedCommand(-1);
      setEditingCommand(null);
      revisionRef.current += 1;
      setSaveNotice(null);
      setSaveError(null);
      setDirty(true);
    });
  }, [activePage, commitDraftBeforeAction, setEvent]);

  const handleMoveEventPage = useCallback((direction: -1 | 1) => {
    commitDraftBeforeAction(() => {
      const current = eventRef.current;
      const destination = activePage + direction;
      if (!current || destination < 0 || destination >= current.pages.length) return;
      setEvent((previous) => previous
        ? { ...previous, pages: moveEventPage(previous.pages, activePage, direction) } : previous);
      setActivePage(destination);
      setSelectedCommand(-1);
      setEditingCommand(null);
      revisionRef.current += 1;
      setSaveNotice(null);
      setSaveError(null);
      setDirty(true);
    });
  }, [activePage, commitDraftBeforeAction, setEvent]);

  // Do not discard/close while the native event write is still pending.
  const handleCancel = useCallback(async () => {
    if (savingRef.current) return;
    if (revisionRef.current !== renderRevision) {
      setDirty(true);
      setSaveError("An event edit is still updating. Try closing again.");
      return;
    }
    const cancelRevision = revisionRef.current;
    if ((dirty || inlineDraftActiveRef.current) &&
        !(await confirmEditor("Discard changes to this event?"))) return;
    if (savingRef.current || revisionRef.current !== cancelRevision) return;
    onClose();
  }, [dirty, onClose, renderRevision]);

  // Close on Escape, Delete key
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && savingRef.current) {
        e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        if (showPicker) {
          setShowPicker(false);
        } else if (editingCommand !== null) {
          setEditingCommand(null);
        } else {
          handleCancel();
        }
        return;
      }
      const target = e.target;
      if (showPicker) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleSave();
        return;
      }
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest("input, textarea, select, [contenteditable='true']") !== null)
      ) return;
      if (e.key === "Delete" && selectedCommand >= 0 && event && !showPicker && editingCommand === null) {
        handleDeleteCommand(selectedCommand);
      }
      if (e.key === "Insert" && !showPicker && editingCommand === null) {
        openCommandPicker();
      }
      // Copy command
      if ((e.ctrlKey || e.metaKey) && e.key === "c" && selectedCommand >= 0 && page && editingCommand === null) {
        copySelectedCommand();
      }
      // Paste command
      if ((e.ctrlKey || e.metaKey) && e.key === "v" && clipboard && clipboard.length > 0 && page && editingCommand === null) {
        e.preventDefault();
        pasteCommand();
      }
      // Duplicate command (Ctrl+D)
      if ((e.ctrlKey || e.metaKey) && e.key === "d" && selectedCommand >= 0 && page && editingCommand === null) {
        e.preventDefault();
        duplicateSelectedCommand();
      }
      // Undo (Ctrl+Z)
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey && editingCommand === null) {
        e.preventDefault();
        revisionRef.current += 1;
        setSaveNotice(null);
        setSaveError(null);
        undo();
        setDirty(true);
      }
      // Redo (Ctrl+Y or Ctrl+Shift+Z)
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey)) && editingCommand === null) {
        e.preventDefault();
        revisionRef.current += 1;
        setSaveNotice(null);
        setSaveError(null);
        redo();
        setDirty(true);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleCancel, showPicker, editingCommand, selectedCommand, event, page, clipboard, handleDeleteCommand, handleSave, copySelectedCommand, pasteCommand, duplicateSelectedCommand, openCommandPicker, undo, redo]);

  const commandEditing = useMemo(
    () => ({ projectPath, mapId, mapInfos, mapEvents, switchNames, variableNames }),
    [projectPath, mapId, mapInfos, mapEvents, switchNames, variableNames],
  );

  // Click outside to close (respects dirty guard via handleCancel)
  const handleOverlayClick = useCallback(
    (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).classList.contains("event-editor-overlay")) {
        handleCancel();
      }
    },
    [handleCancel]
  );

  return (
    <CommandEditingContext.Provider value={commandEditing}>
    <div ref={eventOverlayRef} className="event-editor-overlay" onClick={handleOverlayClick}>
      <div className="event-editor">
        {/* Header */}
        <div className="event-editor-header">
          <div className="event-editor-heading">
            <h3>
              Event [{String(eventId).padStart(3, "0")}] {event?.name ?? eventName}
              {dirty && <span style={{ color: "var(--color-yellow)", marginLeft: 8 }}>*</span>}
            </h3>
            <span className="event-editor-header-info">
              Map [{String(mapId).padStart(3, "0")}] · Position ({event?.x ?? "?"},{" "}
              {event?.y ?? "?"})
            </span>
          </div>
          <div className="event-editor-header-actions">
            <button
              className="event-editor-btn event-editor-history-btn"
              onClick={() => { revisionRef.current += 1; setSaveNotice(null); setSaveError(null); undo(); setDirty(true); }}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo event edit"
            >
              ↩
            </button>
            <button
              className="event-editor-btn event-editor-history-btn"
              onClick={() => { revisionRef.current += 1; setSaveNotice(null); setSaveError(null); redo(); setDirty(true); }}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              aria-label="Redo event edit"
            >
              ↪
            </button>
          <button className="event-editor-close" onClick={handleCancel} disabled={saving}>
            ×
          </button>
          </div>
        </div>

        {saveError && <div role="alert" style={{ color: "var(--color-red)", padding: "6px 12px" }}>{saveError}</div>}
        {saveNotice && <div role="status" aria-label="Event save result" style={{ color: "#27864a", padding: "6px 12px" }}>{saveNotice}</div>}

        <div className="event-editor-nav">
        {/* Page tabs */}
        {event && (
          <div className="event-editor-pages">
            <div className="event-page-mobile-nav" role="group" aria-label="Quick event page navigation">
              <button type="button" className="event-page-tab" aria-label="Previous event page"
                disabled={activePage <= 0} onClick={() => switchEventPage(activePage - 1)}>‹</button>
              <select aria-label="Select event page" value={activePage}
                onChange={e => switchEventPage(Number(e.currentTarget.value))}>
                {event.pages.map((candidate, index) => {
                  const condition = candidate.condition;
                  const count = Number(condition.switch1_valid) + Number(condition.switch2_valid) +
                    Number(condition.variable_valid) + Number(condition.self_switch_valid);
                  return <option key={index} value={index}>Page {index + 1}/{event.pages.length}
                    {count ? ` · ${count} condition${count === 1 ? "" : "s"}` : ""}</option>;
                })}
              </select>
              <button type="button" className="event-page-tab" aria-label="Next event page"
                disabled={activePage >= event.pages.length - 1} onClick={() => switchEventPage(activePage + 1)}>›</button>
              <button type="button" className="event-page-tab" aria-label="Page actions" title="Page actions"
                aria-expanded={pageActionsOpen} onClick={() => setPageActionsOpen(value => !value)}><span className="event-page-actions-label">Pages</span></button>
            </div>
            <div className="event-page-desktop-tabs">
            {event.pages.map((_p, i) => (
              <button
                key={i}
                className={`event-page-tab ${activePage === i ? "active" : ""}`}
                type="button"
                aria-label={`Event page ${i + 1}`}
                aria-pressed={activePage === i}
                onClick={() => void switchEventPage(i)}
              >
                Page {i + 1}
              </button>
            ))}
            </div>
            <div className={`event-page-actions${pageActionsOpen ? " is-open" : ""}`}>
            <button
              className="event-page-tab event-page-tab-add"
              type="button"
              onClick={handleAddEventPage}
              aria-label="Add event page"
              title="Add a new page"
            >
              + Page
            </button>
            <button className="event-page-tab" type="button"
              onClick={handleDuplicateEventPage}
              aria-label="Duplicate current event page"
              title="Duplicate all commands, conditions and movement settings">Duplicate</button>
            <button className="event-page-tab" type="button"
              onClick={() => handleMoveEventPage(-1)} disabled={activePage === 0}
              aria-label="Move event page earlier" title="Lower page priority">←</button>
            <button className="event-page-tab" type="button"
              onClick={() => handleMoveEventPage(1)} disabled={activePage >= event.pages.length - 1}
              aria-label="Move event page later" title="Raise page priority">→</button>
            {event.pages.length > 1 && (
              <button
                className="event-page-tab event-page-tab-remove"
                type="button"
                onClick={handleRemoveEventPage}
                aria-label="Remove event page"
                title="Remove current page"
              >
                −
              </button>
            )}
            </div>
          </div>
        )}

        <div className="event-editor-mobile-tabs" role="group" aria-label="Event editing workspace">
          <button type="button" className={mobilePanel === "commands" ? "active" : ""}
            aria-pressed={mobilePanel === "commands"} onClick={() => setMobilePanel("commands")}>Commands</button>
          <button type="button" aria-label="Page properties" className={mobilePanel === "properties" ? "active" : ""}
            aria-pressed={mobilePanel === "properties"} onClick={() => {
              commitDraftBeforeAction(() => {
                setMobilePanel("properties");
                setPropertiesCollapsed(false);
              });
            }}>Properties</button>
        </div>
        {mobilePanel === "commands" && (
          <button type="button" className="event-search-toggle" aria-label={searchOpen ? "Close command search" : "Search commands"}
            aria-expanded={searchOpen} onClick={toggleSearch}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
          </button>
        )}
        </div>
        {/* Body */}
        <div className={`event-editor-body event-editor-body--${mobilePanel}`}>
          {loading ? (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-overlay0)" }}>
              Loading event data...
            </div>
          ) : error ? (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-red)" }}>
              {error}
            </div>
          ) : page ? (
            <>
              {/* Left: Page properties */}
              <div className={`event-page-properties${propertiesCollapsed ? " is-collapsed" : ""}`}>
                <button
                  type="button"
                  className="event-page-properties-toggle"
                  aria-expanded={!propertiesCollapsed}
                  aria-controls="event-page-properties-content"
                  onClick={() => setPropertiesCollapsed((collapsed) => !collapsed)}
                >
                  {propertiesCollapsed ? "Show event properties" : "Hide event properties"}
                </button>
                <div id="event-page-properties-content" className="event-page-properties-content" hidden={propertiesCollapsed}>
                  <PageProperties page={page} onUpdatePage={updatePage} key={`${projectPath}:${mapId}:${eventId}:${activePage}`} projectPath={projectPath} switchNames={switchNames} variableNames={variableNames} airborne={modern && event ? isAirborne(event.name) : undefined}
                    onAirborne={(on) => { setEvent((prev) => prev && { ...prev, name: withAirborne(prev.name, on) }); setDirty(true); }} />
                </div>
              </div>

              {/* Right: Command list */}
              <div className="event-command-panel">
                <div className="event-command-panel-header">
                  <span className="event-command-panel-title">
                    Event Commands ({page.list.length})
                  </span>
                  <div className="event-command-actions">
                    <button
                      className="event-editor-btn event-command-action event-command-insert"
                      onClick={openCommandPicker}
                      title="Insert a new command (Ins)"
                    >
                      + Insert
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={() => startCommandEdit(selectedCommand)}
                      disabled={!canEditSelected}
                      title="Edit selected command"
                    >
                      Edit
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={() => moveSelectedCommand("up")}
                      disabled={!canMoveCommandBlock(page.list, selectedCommand, "up")}
                      aria-label="Move selected command up"
                    >
                      ↑
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={() => moveSelectedCommand("down")}
                      disabled={!canMoveCommandBlock(page.list, selectedCommand, "down")}
                      aria-label="Move selected command down"
                    >
                      ↓
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={duplicateSelectedCommand}
                      disabled={!selectedRange}
                      aria-label="Duplicate selected command block"
                    >
                      Duplicate
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={copySelectedCommand}
                      disabled={!selectedRange}
                      aria-label="Copy selected command block"
                    >
                      Copy
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={() => setKeeping(cloneCommandBlock(page.list, selectedCommand))}
                      disabled={!selectedRange}
                    >
                      Save for later
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={cutSelectedCommand}
                      disabled={!selectedRange}
                      aria-label="Cut selected command block"
                    >
                      Cut
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={pasteCommand}
                      disabled={!clipboard?.length}
                      aria-label="Paste command block"
                    >
                      Paste
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={handleAddElseArm}
                      disabled={selectedCommand < 0 || page.list[selectedCommand]?.code !== 111 || !addConditionalElseArm(page.list, selectedCommand)}
                      aria-label="Add Else branch to selected conditional"
                      title="Add Else branch to selected conditional"
                    >
                      + Else
                    </button>
                    <button
                      className="event-editor-btn event-command-action"
                      onClick={handleRemoveEmptyElseArm}
                      disabled={selectedCommand < 0 || page.list[selectedCommand]?.code !== 111 || !removeEmptyConditionalElseArm(page.list, selectedCommand)}
                      aria-label="Remove empty Else branch from selected conditional"
                      title="Remove empty Else branch (nonempty branches are protected)"
                    >
                      − Else
                    </button>
                    <button
                      className="event-editor-btn event-command-action event-command-delete"
                      onClick={() => {
                        if (selectedCommand >= 0) handleDeleteCommand(selectedCommand);
                      }}
                      disabled={!selectedRange}
                      title="Delete selected command (Del)"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className={`event-command-search${searchOpen ? " is-open" : ""}`} role="search" aria-label="Find event commands">
                  <input ref={searchInputRef} type="search" aria-label="Find command text" placeholder="Find command or dialogue…"
                    value={commandSearch} onChange={(e) => setCommandSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return;
                      if (e.key === "Enter") {
                        e.preventDefault();
                        navigateCommandMatch(e.shiftKey ? -1 : 1);
                      } else if (e.key === "Escape" && commandSearch) {
                        e.preventDefault();
                        setCommandSearch("");
                      }
                    }} />
                  <span role="status" aria-live="polite" className="event-command-search-count">
                    {commandSearch.trim()
                      ? commandMatches.length
                        ? `${commandMatches.indexOf(selectedCommand) + 1 || "–"} of ${commandMatches.length} matches`
                        : "No matches"
                      : "Search this page"}
                  </span>
                  <button type="button" className="event-editor-btn"
                    disabled={!commandMatches.length} aria-label="Find previous command"
                    onClick={() => navigateCommandMatch(-1)}>Previous</button>
                  <button type="button" className="event-editor-btn"
                    disabled={!commandMatches.length} aria-label="Find next command"
                    onClick={() => navigateCommandMatch(1)}>Next</button>
                </div>
                {keptNote && <p className="event-command-note" role="status">{keptNote}<button type="button" aria-label="Dismiss" onClick={() => setKeptNote("")}>×</button></p>}
                <div className="event-command-list" ref={commandListRef}>
                  {toVisualBlocks(page.list).map((block) => {
                    if (block.kind === "multi") {
                      return (
                        <MultiLineBlock
                          key={block.rawIndex}
                          block={block}
                          selected={selectedCommand === block.rawIndex}
                          editing={editingCommand === block.rawIndex}
                          onSelect={() => setSelectedCommand(block.rawIndex)}
                          onStartEdit={() => startCommandEdit(block.rawIndex)}
                          onUpdateLines={(lines) => {
                            const contCode = PARENT_CONT[block.cmd.code]!;
                            updatePage((p) => {
                              const list = replaceMultiLineBlock(p.list, block.rawIndex, lines, contCode);
                              return { ...p, list };
                            });
                            setDirty(true);
                          }}
                          onStopEditing={() => setEditingCommand(null)}
                          onRegisterDraftCommit={registerActiveInlineDraftCommit}
                          onDraftChange={handleInlineDraftChange}
                          onDraftCommit={handleInlineDraftCommit}
                          onDraftCancel={handleInlineDraftCancel}
                          pbsIndex={pbsIndex}
                        />
                      );
                    }
                    const { rawIndex: i, cmd } = block;
                    return (
                      <CommandRow
                        key={i}
                        command={cmd}
                        index={i}
                        selected={selectedCommand === i}
                        editing={editingCommand === i}
                        onClick={() => setSelectedCommand(i)}
                        onDoubleClick={() => { if (cmd.code !== 0) startCommandEdit(i); }}
                        onParamChange={(paramIdx, value) => handleUpdateCommandParam(i, paramIdx, value)}
                        onAddCommand={() => addCommandAt(i)}
                        onStopEditing={() => setEditingCommand(null)}
                        onRegisterDraftCommit={registerActiveInlineDraftCommit}
                        onDraftChange={handleInlineDraftChange}
                        onDraftCommit={handleInlineDraftCommit}
                        onDraftCancel={handleInlineDraftCancel}
                        mapInfos={mapInfos}
                        switchNames={switchNames}
                        variableNames={variableNames}
                      />
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-overlay0)" }}>
              No pages defined
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="event-editor-footer">
          <span className="event-editor-keyboard-hints" style={{ fontSize: 10, color: "var(--color-overlay0)" }}>
            Select + Edit · Del/Ins · Ctrl+Z undo · Ctrl+Y redo · Ctrl+S save
          </span>
          <div className="event-editor-footer-actions">
            <button
              className="event-editor-btn event-editor-btn-primary"
              onClick={handleOk}
              disabled={saving}
            >
              {saving ? "Saving..." : "Save & close"}
            </button>
            <button
              className="event-editor-btn"
              aria-label="Save All from event editor"
              onClick={() => void handleSaveAll()}
              disabled={saving || savingAll}
            >
              {savingAll ? "Saving..." : "Save All"}
            </button>
            <button className="event-editor-btn event-editor-cancel" onClick={handleCancel} disabled={saving}>
              Cancel
            </button>
          </div>
        </div>
      </div>

      {/* Command Picker Dialog */}
      {showPicker && (
        <EventCommandPicker
          onSelect={handleInsertCommand}
          onClose={() => setShowPicker(false)}
          piece={page && event ? { onAdd: insertPiece, list: page.list, pages: event.pages } : undefined}
        />
      )}
      {keeping && <SaveSnippet commands={keeping} onDone={(message) => { setKeeping(null); setKeptNote(message); }} />}
    </div>
    </CommandEditingContext.Provider>
  );
}
