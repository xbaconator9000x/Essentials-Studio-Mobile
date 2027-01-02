import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { EventCommand } from "../../../types";
import { getCommandDef, summarizeCommand } from "../../../services/eventCommands";
import { CommandParamEditor, hasParamEditor } from "../CommandParamEditor";
import { ScriptInserts } from "../CommandParamEditor/editors/script";
import { TextInserts } from "./TextInserts";
import type { PbsIndex } from "../../../services/pbsIndex";
import { getTextLines } from "../../../services/eventTextLines";
import { getCommandIcon, type VisualBlock } from "./commandHelpers";

export function CommandRow({
  command,
  selected,
  editing,
  onClick,
  onDoubleClick,
  onParamChange,
  onAddCommand,
  onStopEditing,
  onRegisterDraftCommit,
  onDraftChange,
  onDraftCommit,
  onDraftCancel,
  mapInfos,
  switchNames,
  variableNames,
}: {
  command: EventCommand;
  index: number;
  selected: boolean;
  editing: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onParamChange: (paramIndex: number, value: unknown) => void;
  /** Offered on the empty line that ends every branch and the page. */
  onAddCommand?: () => void;
  onStopEditing: () => void;
  onRegisterDraftCommit: (commit: (() => void) | null) => void;
  onDraftChange: () => void;
  onDraftCommit: () => void;
  onDraftCancel: () => void;
  mapInfos?: Record<number, import("../../../types").MapInfo>;
  switchNames?: string[];
  variableNames?: string[];
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const def = getCommandDef(command.code);
  const summary = summarizeCommand(command.code, command.parameters, mapInfos, switchNames, variableNames);
  const finishEditing = useCallback(() => {
    onParamChange(0, inputRef.current?.value ?? String(command.parameters[0] ?? ""));
    onDraftCommit();
    onStopEditing();
  }, [command.parameters, onDraftCommit, onParamChange, onStopEditing]);
  useEffect(() => {
    if (!editing || !isTextEditableCommand(command.code)) return;
    const input = inputRef.current;
    if (!input) return;
    const revealEditor = () => input.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    input.focus({ preventScroll: true });
    revealEditor();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", revealEditor);
    viewport?.addEventListener("scroll", revealEditor);
    return () => {
      viewport?.removeEventListener("resize", revealEditor);
      viewport?.removeEventListener("scroll", revealEditor);
    };
  }, [editing, command.code]);
  useEffect(() => {
    if (!editing || !isTextEditableCommand(command.code)) return;
    onRegisterDraftCommit(finishEditing);
    return () => onRegisterDraftCommit(null);
  }, [editing, command.code, onRegisterDraftCommit, finishEditing]);
  const cancelEditing = () => {
    onDraftCancel();
    onStopEditing();
  };

  let rowClass = "event-command-row";
  if (selected) rowClass += " selected";
  if (def.isContinuation) rowClass += " cmd-continuation";
  if (def.isBranchEnd) rowClass += " cmd-branch-end";
  if (command.code === 0) rowClass += " cmd-end";
  if (command.code === 108 || command.code === 408) rowClass += " cmd-comment";
  if (command.code === 355 || command.code === 655) rowClass += " cmd-script";
  if (
    command.code === 111 ||
    command.code === 112 ||
    command.code === 411 ||
    command.code === 113 ||
    command.code === 115
  ) {
    rowClass += " cmd-flow";
  }

  const icon = getCommandIcon(command.code);

  // Inline editing for simple text-based commands
  if (editing && isTextEditableCommand(command.code)) {
    return (
      <div className={rowClass + " editing"} onClick={onClick}>
        <span className="event-command-indent">
          {Array.from({ length: command.indent }, (_, i) => (
            <span key={i} className="event-command-indent-bar" />
          ))}
        </span>
        <span className="event-command-icon">{icon}</span>
        <span className="event-command-name">{def.name}</span>
        <div className="event-command-edit-actions" role="group" aria-label="Command edit actions">
          <button
            type="button"
            className="event-command-done event-editor-btn event-editor-btn-primary"
            onClick={(e) => {
              e.stopPropagation();
              finishEditing();
            }}
          >
            OK
          </button>
          <button
            type="button"
            className="event-command-done event-editor-btn"
            onClick={(e) => {
              e.stopPropagation();
              cancelEditing();
            }}
          >
            Cancel
          </button>
        </div>
        <input
          ref={inputRef}
          className="event-command-edit-input"
          defaultValue={String(command.parameters[0] ?? "")}
          autoFocus
          autoCorrect="off"
          spellCheck={false}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Enter") {
              finishEditing();
              e.preventDefault();
            }
            if (e.key === "Escape") {
              cancelEditing();
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          onChange={onDraftChange}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    );
  }

  // Rich parameter editor for complex commands
  if (editing && hasParamEditor(command.code)) {
    return (
      <div>
        <div className={rowClass} onClick={onClick}>
          <span className="event-command-indent">
            {Array.from({ length: command.indent }, (_, i) => (
              <span key={i} className="event-command-indent-bar" />
            ))}
          </span>
          <span className="event-command-icon">{icon}</span>
          <span className="event-command-name">{def.name}</span>
          <span className="event-command-params">{summary}</span>
        </div>
        <CommandParamEditor
          command={command}
          onChange={onParamChange}
          onDone={onStopEditing}
          mapInfos={mapInfos}
          switchNames={switchNames}
          variableNames={variableNames}
        />
      </div>
    );
  }

  const hasEditor = command.code !== 0 && (isTextEditableCommand(command.code) || hasParamEditor(command.code));

  return (
    <div className={rowClass} onClick={onClick} onDoubleClick={onDoubleClick}>
      <span className="event-command-indent">
        {Array.from({ length: command.indent }, (_, i) => (
          <span key={i} className="event-command-indent-bar" />
        ))}
      </span>
      <span className="event-command-icon">{icon}</span>
      <span className="event-command-name">
        {command.code === 0 ? "" : def.name}
      </span>
      <span className="event-command-params">
        {command.code === 0 || summary === def.name ? "" : summary}
      </span>
      {command.code === 0 && onAddCommand && (
        <button type="button" className="event-command-add-here"
          aria-label={command.indent > 0 ? "Add command to this branch" : "Add command at the end"}
          onClick={(event) => {
            event.stopPropagation();
            onAddCommand();
          }}>+ Add command</button>
      )}
      {hasEditor && (
          <button
            type="button"
            className="event-command-inline-edit"
            aria-label={`Edit ${def.name}`}
            onClick={(event) => {
              event.stopPropagation();
              onClick();
              onDoubleClick();
            }}
          >
            <span>Edit</span>
          </button>
        )}
    </div>
  );
}

/** Commands that have a single text parameter that can be inline-edited */
export function isTextEditableCommand(code: number): boolean {
  return (
    code === 101 || // Show Text
    code === 401 || // Text continuation
    code === 108 || // Comment
    code === 408 || // Comment continuation
    code === 118 || // Label
    code === 119 || // Jump to Label
    code === 355 || // Script
    code === 655    // Script continuation
  );
}

/** Multi-line block: parent command + its continuation lines as one editable unit */
export function MultiLineBlock({
  block,
  selected,
  editing,
  onSelect,
  onStartEdit,
  onUpdateLines,
  onStopEditing,
  onRegisterDraftCommit,
  onDraftChange,
  onDraftCommit,
  onDraftCancel,
  pbsIndex,
}: {
  block: Extract<VisualBlock, { kind: "multi" }>;
  selected: boolean;
  editing: boolean;
  onSelect: () => void;
  onStartEdit: () => void;
  onUpdateLines: (lines: string[]) => void;
  onStopEditing: () => void;
  onRegisterDraftCommit: (commit: (() => void) | null) => void;
  onDraftChange: () => void;
  onDraftCommit: () => void;
  onDraftCancel: () => void;
  pbsIndex?: PbsIndex;
}) {
  const def = getCommandDef(block.cmd.code);
  const icon = getCommandIcon(block.cmd.code);
  const allLines = getTextLines(block.cmd, block.contCmds);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const insertText = (text: string) => {
    const textarea = textareaRef.current;
    if (!textarea || !text) return;
    textarea.setRangeText(text, textarea.selectionStart, textarea.selectionEnd, "end");
    textarea.focus();
    setDraftLineCount(textarea.value.split("\n").length);
    onDraftChange();
  };
  const [draftLineCount, setDraftLineCount] = useState(allLines.length || 1);
  const commitDraft = useCallback(() => {
    const lines = (textareaRef.current?.value ?? "").split("\n");
    onUpdateLines(lines.length > 0 ? lines : [""]);
    onDraftCommit();
    onStopEditing();
  }, [onDraftCommit, onStopEditing, onUpdateLines]);
  useEffect(() => {
    if (!editing) return;
    const textarea = textareaRef.current;
    if (!textarea) return;
    setDraftLineCount(textarea.value.split("\n").length);
    const revealEditor = () => textarea.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    textarea.focus({ preventScroll: true });
    revealEditor();
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", revealEditor);
    viewport?.addEventListener("scroll", revealEditor);
    return () => {
      viewport?.removeEventListener("resize", revealEditor);
      viewport?.removeEventListener("scroll", revealEditor);
    };
  }, [editing]);
  useEffect(() => {
    if (!editing) return;
    onRegisterDraftCommit(commitDraft);
    return () => onRegisterDraftCommit(null);
  }, [editing, onRegisterDraftCommit, commitDraft]);

  const isComment = block.cmd.code === 108;
  const isScript = block.cmd.code === 355;

  let blockClass = "event-command-block";
  if (selected) blockClass += " selected";
  if (editing) blockClass += " editing";

  let rowClass = "event-command-row";
  if (selected) rowClass += " selected";
  if (isComment) rowClass += " cmd-comment";
  if (isScript) rowClass += " cmd-script";

  const indentBars = Array.from({ length: block.cmd.indent }, (_, i) => (
    <span key={i} className="event-command-indent-bar" />
  ));

  if (editing) {
    return (
      <div className={blockClass} onClick={(e) => e.stopPropagation()}>
        <div className={rowClass} onClick={onSelect}>
          <span className="event-command-indent">{indentBars}</span>
          <span className="event-command-icon">{icon}</span>
          <span className="event-command-name">{def.name}</span>
        </div>
        <div className="event-dialogue-draft">
          <div className="event-command-edit-actions" role="group" aria-label="Dialogue edit actions">
            <div className="event-dialogue-line-count" aria-live="polite">
              {draftLineCount} {draftLineCount === 1 ? "line" : "lines"}
              <span> · Each line is preserved</span>
            </div>
            <button
              type="button"
              className="event-command-done event-editor-btn event-editor-btn-primary"
              onClick={commitDraft}
            >
              OK
            </button>
            <button
              type="button"
              className="event-command-done event-editor-btn"
              onClick={() => {
                onDraftCancel();
                onStopEditing();
              }}
            >
              Cancel
            </button>
          </div>
          <textarea
            ref={textareaRef}
            className="event-command-edit-textarea"
            aria-label={`${def.name} dialogue lines`}
            defaultValue={allLines.join("\n")}
            autoFocus
            autoCorrect="off"
            spellCheck={false}
            rows={Math.max(3, Math.min(10, allLines.length + 1))}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                commitDraft();
                return;
              }
              if (e.key === "Escape") {
                onDraftCancel();
                onStopEditing();
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onChange={e => { setDraftLineCount(e.currentTarget.value.split("\n").length); onDraftChange(); }}
          />
          {block.cmd.code === 101 && <TextInserts onInsert={insertText} />}
          {block.cmd.code === 355 && <ScriptInserts pbsIndex={pbsIndex} onInsert={insertText} />}
        </div>
      </div>
    );
  }

  return (
    <div className={blockClass} style={{ "--command-indent": block.cmd.indent } as CSSProperties}
      onClick={onSelect} onDoubleClick={onStartEdit}>
      <div className={rowClass} style={{ background: "transparent" }}>
        <span className="event-command-indent">{indentBars}</span>
        <span className="event-command-icon">{icon}</span>
        <span className="event-command-name">{def.name}</span>
        <span className="event-command-params">{allLines.join("") ? allLines[0] : "(empty)"}</span>
        <button
          type="button"
          className="event-command-inline-edit"
          aria-label={block.cmd.code === 101 ? "Edit dialogue" : `Edit ${def.name.toLowerCase()}`}
          onClick={(event) => {
            event.stopPropagation();
            onSelect();
            onStartEdit();
          }}
        >
          <span>{block.cmd.code === 101 ? "Edit dialogue" : "Edit"}</span>
        </button>
      </div>
      {allLines.slice(1).map((line, idx) => (
        <div
          key={idx}
          className={`event-command-cont-line${isComment ? " cmd-comment" : isScript ? " cmd-script" : ""}`}
        >
          {line}
        </div>
      ))}
    </div>
  );
}
