/** The parts of a short form that makes event commands. */
import { useState, type ReactNode } from "react";
import { SearchSheet } from "../shared/SearchSheet";
import type { MakerRecord, RecordBase } from "./useMakerProject";

const WHAT: Record<RecordBase, string> = { items: "an item", pokemon: "a Pokémon", trainers: "a trainer", moves: "a move" };

export function RecordSheet({ kind, records = [], onPick, onClose }: { kind: RecordBase; records?: readonly MakerRecord[]; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <SearchSheet title={`Choose ${WHAT[kind]}`} items={records.map(({ name }, id) => ({ id, name }))} value={-1} digits={0}
      onCustom={kind === "trainers" ? undefined : (text) => { const id = text.trim().toUpperCase().replace(/[^A-Z0-9_]/g, ""); if (id) onPick(id); }}
      onPick={(index) => onPick(records[index].id)} onClose={onClose} />
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="event-maker-row"><span className="event-maker-label">{label}</span>{children}{hint && <small>{hint}</small>}</div>;
}

export function Choice({ value, empty, onClick }: { value: string; empty: string; onClick: () => void }) {
  return <button type="button" className={value ? "event-maker-choice" : "event-maker-choice is-empty"} onClick={onClick}><span>{value || empty}</span><span aria-hidden="true">▾</span></button>;
}

export function Options<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return (
    <div className="event-maker-options" role="group" aria-label={label}>
      {options.map(([option, name]) => <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{name}</button>)}
    </div>
  );
}

export function Words({ label, value, optional, hint, onChange }: { label: string; value: string; optional?: boolean; hint?: string; onChange: (text: string) => void }) {
  return (
    <label className="event-maker-row">
      <span className="event-maker-label">{label}{optional && <em> optional</em>}</span>
      <textarea rows={Math.min(6, Math.max(2, value.split("\n").length))} value={value} onChange={(event) => onChange(event.target.value)} />
      {(hint || value.includes("\n")) && <small>{hint ?? "Each line is its own message box."}</small>}
    </label>
  );
}

export function Amount({ label, value, most, onChange }: { label: string; value: number; most: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  const settle = () => { const next = Math.min(most, Math.max(1, Math.floor(Number(text)) || 1)); setText(String(next)); onChange(next); };
  return (
    <input type="number" inputMode="numeric" aria-label={label} title={label} min={1} max={most} value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = Math.floor(Number(event.target.value));
        if (next >= 1 && next <= most) onChange(next);
      }} onBlur={settle} />
  );
}

export function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="event-maker-check">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
