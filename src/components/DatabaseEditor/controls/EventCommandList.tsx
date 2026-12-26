/**
 * Commands of a common event or troop page. Uses the same rows, parameter
 * editors and block rules as the map event editor, so a choice, conditional
 * or message behaves identically in both.
 */
import { useMemo, useRef, useState } from "react";
import type { EventCommand } from "../../../types";
import type { CommandDef } from "../../../services/eventCommands";
import { applyCommandParamEdit } from "../../../services/eventCommandShapes";
import { replaceMultiLineBlock } from "../../../services/eventMultiLineEdit";
import { syncMoveRouteRows } from "../../../services/moveRoutes";
import { hasParamEditor } from "../../EventEditor/CommandParamEditor";
import { CommandEditingContext } from "../../EventEditor/commandContext";
import { EventCommandPicker } from "../../EventEditor/EventCommandPicker";
import { SaveSnippet } from "../../EventEditor/RecipePicker";
import { placeCommands } from "../../../services/snippets";
import { CommandRow, MultiLineBlock, isTextEditableCommand } from "../../EventEditor/parts/CommandRow";
import {
  PARENT_CONT, canMoveCommandBlock, cloneCommandBlock, createEventCommandInsertion,
  deleteEditableCommandBlock, getCommandInsertionIndent, getCommandInsertionIndex,
  getEditableCommandRange, moveCommandBlock, prepareCommandBlockPaste, syncBranchArms, toVisualBlocks,
} from "../../EventEditor/parts/commandHelpers";
import { useDatabaseNames } from "../DatabaseContext";
import "../../EventEditor/EventEditor.css";

interface Props {
  projectPath: string;
  commands: EventCommand[];
  onChange: (commands: EventCommand[]) => void;
  /** Max height before scroll */
  maxHeight?: number;
}

export function EventCommandList({ projectPath, commands, onChange, maxHeight = 400 }: Props) {
  const names = useDatabaseNames();
  const [selected, setSelected] = useState(-1);
  const [editing, setEditing] = useState<number | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [keeping, setKeeping] = useState<EventCommand[] | null>(null);
  const [keptNote, setKeptNote] = useState("");
  const [clipboard, setClipboard] = useState<EventCommand[]>([]);
  const commitDraftRef = useRef<(() => void) | null>(null);
  const context = useMemo(() => ({
    projectPath, mapId: null, switchNames: names.switches, variableNames: names.variables,
  }), [projectPath, names.switches, names.variables]);

  const range = getEditableCommandRange(commands, selected);
  const code = commands[selected]?.code ?? 0;
  const canEdit = isTextEditableCommand(code) || hasParamEditor(code);

  const insert = (added: EventCommand[], at: number) => {
    if (!added.length || at < 0) return;
    onChange([...commands.slice(0, at), ...added, ...commands.slice(at)]);
    setSelected(at);
    setEditing(null);
  };
  const insertCommand = (def: CommandDef) => {
    setShowPicker(false);
    insert(
      createEventCommandInsertion(def.code, getCommandInsertionIndent(commands, selected), def.defaultParams),
      getCommandInsertionIndex(commands, selected),
    );
    if (isTextEditableCommand(def.code) || hasParamEditor(def.code)) {
      setEditing(getCommandInsertionIndex(commands, selected));
    }
  };
  const remove = () => {
    const result = deleteEditableCommandBlock(commands, selected);
    if (!result) return;
    onChange(result.list);
    setSelected(result.selectedIndex);
    setEditing(null);
  };
  const duplicate = () => {
    if (range) insert(cloneCommandBlock(commands, selected), getCommandInsertionIndex(commands, range.start));
  };
  const paste = () => insert(
    prepareCommandBlockPaste(clipboard, getCommandInsertionIndent(commands, selected)),
    getCommandInsertionIndex(commands, selected),
  );
  const move = (direction: "up" | "down") => {
    const result = moveCommandBlock(commands, selected, direction);
    if (!result) return;
    onChange(result.list);
    setSelected(result.selectedIndex);
    setEditing(null);
  };
  const updateParam = (index: number, param: number, value: unknown) => {
    const list = commands.map((command, i) => i === index
      ? { ...command, parameters: applyCommandParamEdit(command.code, command.parameters, param, value) }
      : command);
    onChange(syncMoveRouteRows(syncBranchArms(list, index), index));
  };
  const select = (index: number) => {
    setSelected(index);
    if (editing !== index) setEditing(null);
  };
  const draftProps = {
    onStopEditing: () => setEditing(null),
    onRegisterDraftCommit: (commit: (() => void) | null) => { commitDraftRef.current = commit; },
    onDraftChange: () => {},
    onDraftCommit: () => {},
    onDraftCancel: () => {},
  };

  const actions: { label: string; name?: string; run: () => void; enabled: boolean }[] = [
    { label: "Edit", run: () => setEditing(selected), enabled: canEdit && editing === null },
    { label: "↑", name: "Move selected command up", run: () => move("up"), enabled: canMoveCommandBlock(commands, selected, "up") },
    { label: "↓", name: "Move selected command down", run: () => move("down"), enabled: canMoveCommandBlock(commands, selected, "down") },
    { label: "Duplicate", run: duplicate, enabled: range !== null },
    { label: "Copy", run: () => setClipboard(cloneCommandBlock(commands, selected)), enabled: range !== null },
    { label: "Save for later", run: () => setKeeping(cloneCommandBlock(commands, selected)), enabled: range !== null },
    { label: "Paste", run: paste, enabled: clipboard.length > 0 },
    { label: "Delete", run: remove, enabled: range !== null },
  ];

  return (
    <CommandEditingContext.Provider value={context}>
      <div className="event-command-embed" onBlur={(event) => {
        // Typed text counts as soon as you leave it, except to press its Cancel.
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.querySelector(".editing")?.contains(next)) return;
        if (event.target instanceof HTMLElement && event.target.closest(".editing")) commitDraftRef.current?.();
      }} onKeyDown={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest("input, textarea, select")) return;
        const ctrl = event.ctrlKey || event.metaKey;
        const action = event.key === "Delete" ? remove
          : event.key === "Insert" ? () => setShowPicker(true)
            : ctrl && event.key === "c" && range ? () => setClipboard(cloneCommandBlock(commands, selected))
              : ctrl && event.key === "v" ? paste
                : ctrl && event.key === "d" ? duplicate : null;
        if (!action) return;
        event.preventDefault();
        action();
      }}>
        {keptNote && <p className="event-command-note" role="status">{keptNote}<button type="button" aria-label="Dismiss" onClick={() => setKeptNote("")}>×</button></p>}
        <div className="event-command-list" tabIndex={0} aria-label="Event commands" style={{ maxHeight }}>
          {toVisualBlocks(commands).map((block) => {
            const index = block.rawIndex;
            const shared = { selected: selected === index, editing: editing === index, ...draftProps };
            return block.kind === "multi" ? (
              <MultiLineBlock key={index} block={block} {...shared}
                onSelect={() => select(index)}
                onStartEdit={() => { select(index); setEditing(index); }}
                onUpdateLines={(lines) => onChange(
                  replaceMultiLineBlock(commands, index, lines, PARENT_CONT[block.cmd.code]!),
                )} />
            ) : (
              <CommandRow key={index} index={index} command={block.cmd} {...shared}
                onClick={() => select(index)}
                onDoubleClick={() => { if (block.cmd.code !== 0) setEditing(index); }}
                onAddCommand={() => { select(index); setShowPicker(true); }}
                onParamChange={(param, value) => updateParam(index, param, value)}
                switchNames={names.switches} variableNames={names.variables} />
            );
          })}
        </div>
        <div className="event-command-actions event-command-embed-actions">
          <button type="button" className="event-editor-btn event-command-action event-command-insert"
            onClick={() => setShowPicker(true)}>+ Insert</button>
          {actions.map(({ label, name, run, enabled }) => (
            <button key={label} type="button" className="event-editor-btn event-command-action"
              aria-label={name} disabled={!enabled} onClick={run}>{label}</button>
          ))}
        </div>
        {showPicker && <EventCommandPicker onSelect={insertCommand} onClose={() => setShowPicker(false)}
          piece={{ list: commands, onAdd: (added) => {
            setShowPicker(false);
            insert(placeCommands(added, getCommandInsertionIndent(commands, selected)), getCommandInsertionIndex(commands, selected));
          } }} />}
        {keeping && <SaveSnippet commands={keeping} onDone={(message) => { setKeeping(null); setKeptNote(message); }} />}
      </div>
    </CommandEditingContext.Provider>
  );
}
