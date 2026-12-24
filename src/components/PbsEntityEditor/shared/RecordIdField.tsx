import { useState } from "react";
import { KIND_BASE } from "../../../services/pbsReferences";
import type { RecordKind } from "../../../services/pbsReferences";
import { usePbsEntityContext } from "../PbsEntityContext";
import { Field, inp } from "./form";

/**
 * A record's internal ID. A saved record is renamed through a dialog, since
 * other files mention it. A new one can be typed over until it is saved.
 */
export function RecordIdField({ kind, id, taken, onChange }: {
  kind: RecordKind;
  id: string;
  /** IDs in the list being edited. */
  taken: readonly string[];
  onChange: (id: string) => void;
}) {
  const { pbsIndex, onRename } = usePbsEntityContext();
  const saved = pbsIndex.get(`${KIND_BASE[kind]}.txt`)?.includes(id) ?? false;
  if (saved) {
    return (
      <Field label="Internal ID">
        <span className="pbs-record-id">
          <code>{id}</code>
          <button type="button" className="pbs-quiet-button" onClick={() => onRename(kind, id)}>Rename…</button>
        </span>
      </Field>
    );
  }
  return <NewIdInput key={id} id={id} taken={taken} onChange={onChange} />;
}

/** Takes effect on leaving the box, so passing through another record's ID while
 * typing can't mix the two up. */
function NewIdInput({ id, taken, onChange }: { id: string; taken: readonly string[]; onChange: (id: string) => void }) {
  const [draft, setDraft] = useState(id);
  const problem = draft === id ? null
    : !/^[A-Za-z_]\w*$/.test(draft) ? "Use only letters, numbers and underscores, starting with a letter."
      : taken.includes(draft) ? `${draft} is already used.` : null;
  return (
    <Field label="Internal ID">
      <input aria-label="Internal ID" value={draft} autoCapitalize="characters" autoCorrect="off" spellCheck={false} style={inp}
        aria-invalid={!!problem} onChange={(event) => setDraft(event.target.value.trim())}
        onBlur={() => { if (problem) setDraft(id); else if (draft !== id) onChange(draft); }} />
      {problem && <span role="alert" style={{ color: "var(--color-red)", fontSize: 12 }}>{problem}</span>}
    </Field>
  );
}
