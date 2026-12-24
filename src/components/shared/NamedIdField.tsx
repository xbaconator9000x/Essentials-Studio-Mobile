import { useMemo, useState, type CSSProperties } from "react";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { SearchSheet } from "./SearchSheet";

interface Props {
  /** Accessible name, such as "Switch 1 ID". */
  label: string;
  /** Names by number. Entry 0 is never used by RMXP. */
  names: readonly string[];
  value: number;
  /** What an entry without a name is called, such as "Switch". */
  fallbackLabel: string;
  style?: CSSProperties;
  onChange: (id: number) => void;
}

const number = (id: number) => `[${String(id).padStart(4, "0")}]`;

/** Pick a switch, variable or common event by name: a searchable full-screen
 * list on phones and an ordinary dropdown on wider screens. */
export function NamedIdField({ label, names, value, fallbackLabel, style, onChange }: Props) {
  const phone = usePhoneLayout();
  const [open, setOpen] = useState(false);
  const items = useMemo(
    () => names.slice(1).map((name, index) => ({ id: index + 1, name: name ?? "" })), [names],
  );
  const listed = value >= 1 && value < names.length;

  if (!phone) {
    return (
      <select className="prop-select" aria-label={label} value={value} style={style}
        onChange={(event) => onChange(Number(event.target.value))}>
        {!listed && <option value={value}>[{value}] (unlisted)</option>}
        {items.map(({ id, name }) => (
          <option key={id} value={id}>{number(id)} {name || `${fallbackLabel} ${id}`}</option>
        ))}
      </select>
    );
  }
  return (
    <>
      <button type="button" className="prop-select named-id-field" aria-haspopup="dialog"
        aria-label={`${label}: ${listed && names[value] ? names[value] : value}`} onClick={() => setOpen(true)}>
        {listed ? `${number(value)} ${names[value] || `${fallbackLabel} ${value}`}` : `[${value}] (unlisted)`}
      </button>
      {open && (
        <SearchSheet title={`Choose ${fallbackLabel.toLowerCase()}`} items={items} value={value}
          onClose={() => setOpen(false)} onPick={(id) => { setOpen(false); onChange(id); }} />
      )}
    </>
  );
}
