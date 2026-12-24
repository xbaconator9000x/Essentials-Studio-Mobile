import { useState } from "react";
import type { MoveRoute, MoveCommand } from "../../types";
import { MOVE_COMMAND_NAMES } from "../../services/eventCommands";
import { createMoveStep, getMoveSteps, setMoveSteps } from "../../services/moveRoutes";
import { AssetPicker } from "../shared/AssetPicker";
import { NamedIdPicker } from "./CommandParamEditor/shared";
import { useCommandEditing } from "./commandContext";
import "./MoveRouteEditor.css";

const STEP_GROUPS: { name: string; codes: number[] }[] = [
  { name: "Move", codes: [4, 1, 2, 3, 12, 13, 10, 11, 9, 7, 8, 5, 6] },
  { name: "Turn", codes: [19, 16, 17, 18, 25, 26, 20, 21, 22, 23, 24] },
  { name: "Timing", codes: [15, 14, 29, 30] },
  { name: "Look", codes: [41, 42, 43, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40] },
  { name: "Other", codes: [44, 27, 28, 45] },
];

const STEP_ARROWS: Record<number, string> = {
  1: "↓", 2: "←", 3: "→", 4: "↑", 5: "↙", 6: "↘", 7: "↖", 8: "↗",
  16: "▼", 17: "◀", 18: "▶", 19: "▲", 20: "↻", 21: "↺",
};

function describeStep({ code, parameters: p }: MoveCommand): string {
  const name = MOVE_COMMAND_NAMES[code] ?? `Step ${code}`;
  switch (code) {
    case 14: return `${name} ${p[0]}, ${p[1]}`;
    case 15: return `Wait ${p[0]}`;
    case 27: case 28: case 29: case 30: case 42: return `${name} ${p[0]}`;
    case 41: return `Graphic ${p[0] || "(none)"}`;
    case 43: return `Blend ${["Normal", "Add", "Subtract"][Number(p[0])] ?? p[0]}`;
    case 44: return `Sound ${(p[0] as { name?: string } | undefined)?.name || "(none)"}`;
    case 45: return `Script ${String(p[0] ?? "").slice(0, 40)}`;
    default: return name;
  }
}

/** Steps of a move route, with buttons to add, change, reorder and remove them. */
export function MoveRoutePanel({ projectPath, moveRoute, onChange }: {
  projectPath: string;
  moveRoute: MoveRoute;
  onChange: (route: MoveRoute) => void;
}) {
  const steps = getMoveSteps(moveRoute);
  const [selected, setSelected] = useState(-1);
  const [group, setGroup] = useState(STEP_GROUPS[0]);
  const current = steps[selected];

  const change = (next: MoveCommand[], select: number) => {
    onChange(setMoveSteps(moveRoute, next));
    setSelected(select);
  };
  const add = (code: number) => {
    const at = current ? selected + 1 : steps.length;
    change([...steps.slice(0, at), createMoveStep(moveRoute, code), ...steps.slice(at)], at);
  };
  const remove = () => change(steps.filter((_, i) => i !== selected), Math.min(selected, steps.length - 2));
  const shift = (by: -1 | 1) => {
    const next = [...steps];
    [next[selected], next[selected + by]] = [next[selected + by], next[selected]];
    change(next, selected + by);
  };
  const setParam = (index: number, value: unknown) => {
    const parameters = [...current.parameters];
    parameters[index] = value;
    change(steps.map((step, i) => i === selected ? { ...step, parameters } : step), selected);
  };

  return (
    <div className="move-route">
      <div className="move-route-options">
        <label><input type="checkbox" checked={moveRoute.repeat}
          onChange={(e) => onChange({ ...moveRoute, repeat: e.target.checked })} /> Repeat</label>
        <label><input type="checkbox" checked={moveRoute.skippable}
          onChange={(e) => onChange({ ...moveRoute, skippable: e.target.checked })} /> Skip if blocked</label>
      </div>
      <ol className="move-route-steps" aria-label="Move route steps">
        {steps.length === 0 && <li className="move-route-empty">No steps yet. Add one below.</li>}
        {steps.map((step, i) => (
          <li key={i}>
            <button type="button" aria-pressed={i === selected} onClick={() => setSelected(i === selected ? -1 : i)}>
              {STEP_ARROWS[step.code] && <span aria-hidden="true">{STEP_ARROWS[step.code]}</span>}
              {describeStep(step)}
            </button>
          </li>
        ))}
      </ol>
      {current && (
        <div className="move-route-selected">
          <MoveParamEditor projectPath={projectPath} command={current} onChange={setParam} />
          <div className="move-route-actions">
            <button type="button" className="event-editor-btn" disabled={selected === 0}
              aria-label="Move step earlier" onClick={() => shift(-1)}>←</button>
            <button type="button" className="event-editor-btn" disabled={selected === steps.length - 1}
              aria-label="Move step later" onClick={() => shift(1)}>→</button>
            <button type="button" className="event-editor-btn" onClick={remove}>Delete step</button>
          </div>
        </div>
      )}
      <div className="move-route-add" role="group" aria-label={current ? "Add step after the selected one" : "Add step"}>
        <div className="move-route-groups">
          {STEP_GROUPS.map((option) => (
            <button key={option.name} type="button" aria-pressed={group === option}
              onClick={() => setGroup(option)}>{option.name}</button>
          ))}
        </div>
        <div className="move-route-choices">
          {group.codes.map((code) => (
            <button key={code} type="button" onClick={() => add(code)}>
              {STEP_ARROWS[code] && <span aria-hidden="true">{STEP_ARROWS[code]}</span>}
              {MOVE_COMMAND_NAMES[code] ?? `Step ${code}`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

interface Props {
  projectPath: string;
  moveRoute: MoveRoute;
  onChange: (route: MoveRoute) => void;
  onClose: () => void;
}

/** The custom move route of an event page, in its own dialog. */
export function MoveRouteEditor({ projectPath, moveRoute, onChange, onClose }: Props) {
  return (
    <div className="move-route-editor-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="move-route-editor" role="dialog" aria-modal="true" aria-label="Move route">
        <div className="move-route-editor-header">
          <h3>Move Route</h3>
          <button className="event-editor-btn event-editor-btn-primary" onClick={onClose}>Done</button>
        </div>
        <MoveRoutePanel projectPath={projectPath} moveRoute={moveRoute} onChange={onChange} />
      </div>
    </div>
  );
}

// --- Param editors for specific move commands ---

function MoveParamEditor({
  projectPath,
  command,
  onChange,
}: {
  projectPath: string;
  command: MoveCommand;
  onChange: (paramIndex: number, value: unknown) => void;
}) {
  const p = command.parameters;
  const { switchNames } = useCommandEditing();

  switch (command.code) {
    case 14: // Jump (x_plus, y_plus)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">X+:</span>
          <input type="number" className="prop-number-input" value={num(p[0])}
            onChange={(e) => onChange(0, Number(e.target.value))} />
          <span className="cmd-param-label">Y+:</span>
          <input type="number" className="prop-number-input" value={num(p[1])}
            onChange={(e) => onChange(1, Number(e.target.value))} />
        </div>
      );

    case 15: // Wait (frames)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Frames:</span>
          <input type="number" className="prop-number-input" value={num(p[0])} min={1}
            onChange={(e) => onChange(0, Number(e.target.value))} />
        </div>
      );

    case 27: // Switch ON (switch_id)
    case 28: // Switch OFF (switch_id)
      return (
        <div className="cmd-param-row">
          <NamedIdPicker label="Switch:" value={num(p[0])} onChange={(v) => onChange(0, v)}
            names={switchNames} fallbackLabel="Switch" />
        </div>
      );

    case 29: // Change Speed (1-6)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Speed:</span>
          <input type="number" className="prop-number-input" value={num(p[0])} min={1} max={6}
            onChange={(e) => onChange(0, Number(e.target.value))} />
        </div>
      );

    case 30: // Change Frequency (1-6)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Frequency:</span>
          <input type="number" className="prop-number-input" value={num(p[0])} min={1} max={6}
            onChange={(e) => onChange(0, Number(e.target.value))} />
        </div>
      );

    case 41: // Change Graphic (character_name, character_hue, direction, pattern)
      return (
        <>
          <div className="cmd-param-row">
            <span className="cmd-param-label">Graphic:</span>
            <AssetPicker
              projectPath={projectPath}
              assetType="character"
              value={String(p[0] ?? "")}
              onChange={(v) => onChange(0, v)}
              noneLabel="(None)"
            />
          </div>
          <div className="cmd-param-row">
            <span className="cmd-param-label">Hue:</span>
            <input type="number" className="prop-number-input" value={num(p[1])} min={0} max={360}
              onChange={(e) => onChange(1, Number(e.target.value))} />
            <span className="cmd-param-label">Dir:</span>
            <select className="prop-select" value={num(p[2])} onChange={(e) => onChange(2, Number(e.target.value))}>
              <option value={2}>Down</option>
              <option value={4}>Left</option>
              <option value={6}>Right</option>
              <option value={8}>Up</option>
            </select>
            <span className="cmd-param-label">Pattern:</span>
            <input type="number" className="prop-number-input" value={num(p[3])} min={0} max={3}
              onChange={(e) => onChange(3, Number(e.target.value))} />
          </div>
        </>
      );

    case 42: // Change Opacity (0-255)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Opacity:</span>
          <input type="number" className="prop-number-input" value={num(p[0])} min={0} max={255}
            onChange={(e) => onChange(0, Number(e.target.value))} />
        </div>
      );

    case 43: // Change Blending (0=Normal, 1=Add, 2=Sub)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Blend:</span>
          <select className="prop-select" value={num(p[0])} onChange={(e) => onChange(0, Number(e.target.value))}>
            <option value={0}>Normal</option>
            <option value={1}>Add</option>
            <option value={2}>Sub</option>
          </select>
        </div>
      );

    case 44: { // Play SE (RPG::AudioFile)
      const audio = (p[0] && typeof p[0] === "object" && !Array.isArray(p[0]))
        ? p[0] as Record<string, unknown>
        : { name: "", volume: 80, pitch: 100 };
      const updateAudio = (field: string, val: unknown) => {
        onChange(0, { ...audio, [field]: val });
      };
      return (
        <>
          <div className="cmd-param-row">
            <span className="cmd-param-label">File:</span>
            <AssetPicker
              projectPath={projectPath}
              assetType="se"
              value={String(audio.name ?? "")}
              onChange={(v) => updateAudio("name", v)}
              noneLabel="(None)"
            />
          </div>
          <div className="cmd-param-row">
            <span className="cmd-param-label">Vol:</span>
            <input type="number" className="prop-number-input" value={num(audio.volume as number ?? 80)} min={0} max={100}
              onChange={(e) => updateAudio("volume", Number(e.target.value))} />
            <span className="cmd-param-label">Pitch:</span>
            <input type="number" className="prop-number-input" value={num(audio.pitch as number ?? 100)} min={50} max={150}
              onChange={(e) => updateAudio("pitch", Number(e.target.value))} />
          </div>
        </>
      );
    }

    case 45: // Script (string)
      return (
        <div className="cmd-param-row">
          <span className="cmd-param-label">Script:</span>
          <input className="event-command-edit-input" value={String(p[0] ?? "")}
            onChange={(e) => onChange(0, e.target.value)} style={{ flex: 1 }} />
        </div>
      );

    default:
      return null;
  }
}

function num(v: unknown): number {
  return typeof v === "number" ? v : 0;
}
