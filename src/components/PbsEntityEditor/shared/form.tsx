/* eslint-disable react-refresh/only-export-components */
import { useId, useMemo, useState } from "react";
import { usePhoneLayout } from "../../../hooks/usePhoneLayout";
import { SearchSheet } from "../../shared/SearchSheet";

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="pbs-field" role="group" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--color-subtext1)" }}>{label}</span>
      {children}
    </div>
  );
}

export function Row2({ children }: { children: React.ReactNode }) {
  return <div className="pbs-field-row" style={{ display: "flex", gap: 12 }}>{children}</div>;
}

export function CheckField({ label, checked, onChange }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <label className="pbs-check" style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: "var(--color-text)" }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export const inp: React.CSSProperties = {
  padding: "4px 8px", fontSize: 12, border: "1px solid var(--color-surface0)", borderRadius: 4,
  background: "var(--color-card)", color: "var(--color-text)", width: "100%", boxSizing: "border-box",
};
export const evInp: React.CSSProperties = {
  padding: "3px 6px", fontSize: 11, border: "1px solid var(--color-surface0)", borderRadius: 3,
  background: "var(--color-card)", color: "var(--color-text)", boxSizing: "border-box",
};

type Option = string | readonly [value: string, label: string];

/** Dropdown that always shows the stored value, even one this app doesn't know.
 * Games add their own body shapes, weathers and pockets. */
export function OptionSelect({ value, options, onChange, blank, label, style = inp }: {
  value: string | undefined;
  options: readonly Option[];
  onChange: (value: string) => void;
  /** Text for "not set". Leave out when a value is required. */
  blank?: string;
  label?: string;
  style?: React.CSSProperties;
}) {
  const pairs = options.map((option) => (typeof option === "string" ? [option, option] as const : option));
  const known = !value || pairs.some(([id]) => id === value);
  return (
    <select aria-label={label} value={value ?? ""} style={style} onChange={(e) => onChange(e.target.value)}>
      {(blank !== undefined || !value) && <option value="">{blank ?? "Choose…"}</option>}
      {!known && <option value={value}>{value}</option>}
      {pairs.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  );
}

/** Search a list of internal IDs in a full-screen sheet. */
export function IdSheet({ title, options, value, allowNone, onPick, onClose }: {
  title: string; options: readonly string[]; value: string; allowNone?: boolean;
  onPick: (value: string) => void; onClose: () => void;
}) {
  const items = useMemo(() => [
    ...(allowNone ? [{ id: 0, name: "None" }] : []),
    ...options.map((name, index) => ({ id: index + 1, name })),
  ], [options, allowNone]);
  return (
    <SearchSheet title={title} items={items} digits={0} value={options.indexOf(value) + 1}
      onClose={onClose} onCustom={(text) => onPick(text.trim())}
      onPick={(id) => onPick(id ? options[id - 1] : "")} />
  );
}

/** A species, move, item or other internal ID. Phones get a searchable list,
 * because browser suggestions under a text box are unreliable there. */
export function IdInput({ value, options, onChange, placeholder, label = "Choose", required, style }: {
  value: string | undefined;
  options: readonly string[];
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  required?: boolean;
  style?: React.CSSProperties;
}) {
  const phone = usePhoneLayout();
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (phone) {
    return (
      <>
        <button type="button" className="pbs-id-button" aria-haspopup="dialog" aria-label={`${label}: ${value || "none"}`}
          style={{ ...style, textAlign: "left" }} onClick={() => setOpen(true)}>
          {value || <span className="pbs-id-empty">{placeholder ?? "Choose…"}</span>}
        </button>
        {open && (
          <IdSheet title={label} options={options} value={value ?? ""} allowNone={!required}
            onClose={() => setOpen(false)} onPick={(next) => { setOpen(false); onChange(next); }} />
        )}
      </>
    );
  }
  return (
    <>
      <input aria-label={label} list={open ? listId : undefined} value={value ?? ""} placeholder={placeholder} style={style}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onChange={(e) => onChange(e.target.value)} />
      {open && <datalist id={listId}>{options.map((name) => <option key={name} value={name} />)}</datalist>}
    </>
  );
}
