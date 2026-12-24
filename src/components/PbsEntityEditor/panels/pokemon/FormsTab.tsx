import { useState } from "react";
import type { PokemonForm } from "../../../../types/pbsEntityTypes";
import { ChipListEditor } from "../../shared/ChipListEditor";
import { Field, IdInput, evInp, inp } from "../../shared/form";

export function FormsTab({
  forms, typeNames, abilityNames, itemNames, onChange,
}: {
  forms: PokemonForm[];
  typeNames: string[];
  abilityNames: string[];
  moveNames: string[];
  itemNames: string[];
  onChange: (forms: PokemonForm[]) => void;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(forms.length > 0 ? 0 : null);
  const selected = selectedIdx !== null ? forms[selectedIdx] ?? null : null;

  const updateForm = (patch: Partial<PokemonForm>) => {
    if (selectedIdx === null) return;
    const next = forms.map((f, i) => i === selectedIdx ? { ...f, ...patch } : f);
    onChange(next);
  };

  const addForm = () => {
    const next = [...forms, { formNumber: Math.max(0, ...forms.map((f) => f.formNumber)) + 1, formName: "New form" }];
    onChange(next);
    setSelectedIdx(next.length - 1);
  };

  const removeForm = (idx: number) => {
    const next = forms.filter((_, i) => i !== idx);
    onChange(next);
    setSelectedIdx(next.length > 0 ? Math.min(idx, next.length - 1) : null);
  };

  

  return (
    <div className="pbs-forms" style={{ display: "flex", gap: 12, minHeight: 300 }}>
      {/* Form list */}
      <div className="pbs-form-list" style={{ width: 140, flexShrink: 0, display: "flex", flexDirection: "column", border: "1px solid var(--color-surface0)", borderRadius: 4, overflow: "hidden" }}>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {forms.length === 0 && <div style={{ padding: 8, fontSize: 11, color: "var(--color-overlay0)" }}>No forms.</div>}
          {forms.map((f, i) => (
            <div
              key={f.formNumber}
              className="pbs-form-item"
              onClick={() => setSelectedIdx(i)}
              style={{
                display: "flex", alignItems: "center", padding: "5px 8px", cursor: "pointer",
                background: i === selectedIdx ? "var(--color-blue)" : "transparent",
                color: i === selectedIdx ? "#fff" : "var(--color-text)", fontSize: 11,
              }}
            >
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.formNumber}. {f.formName || "Unnamed"}</span>
              <button className="pbs-row-remove" aria-label={`Remove ${f.formName || `form ${f.formNumber}`}`} onClick={(e) => { e.stopPropagation(); removeForm(i); }} style={{ background: "none", border: "none", cursor: "pointer", color: i === selectedIdx ? "rgba(255,255,255,0.6)" : "var(--color-surface2)", fontSize: 13 }}>×</button>
            </div>
          ))}
        </div>
        <div style={{ padding: "4px 6px", borderTop: "1px solid var(--color-surface0)" }}>
          <button className="pbs-add-button" onClick={addForm} style={{ width: "100%", padding: "3px 0", fontSize: 10, background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>+ Add Form</button>
        </div>
      </div>

      {/* Form detail */}
      {selected && (
        <div style={{ flex: 1, overflow: "auto", display: "flex", flexDirection: "column", gap: 8 }}>

          <Field label="Form Name">
            <input value={selected.formName} onChange={(e) => updateForm({ formName: e.target.value })} style={inp} />
          </Field>

          <div className="pbs-field-row" style={{ display: "flex", gap: 8 }}>
            <Field label="Type 1">
              <IdInput label="Type" options={typeNames} value={selected.type1} onChange={(value) => updateForm({ type1: value || undefined, ...(value ? {} : { type2: undefined }) })} placeholder="Same as base" style={{ ...inp, width: 120 }} />
            </Field>
            <Field label="Type 2">
              <IdInput label="Type" options={typeNames} value={selected.type2} onChange={(value) => updateForm({ type2: value || undefined })} placeholder="—" style={{ ...inp, width: 120 }} />
            </Field>
          </div>

          <Field label="Abilities">
            <ChipListEditor values={selected.abilities ?? []} options={abilityNames} onChange={(v) => updateForm({ abilities: v.length ? v : undefined })} placeholder="Add ability…" />
          </Field>
          <Field label="Hidden Ability">
            <IdInput label="Ability" options={abilityNames} value={selected.hiddenAbility} onChange={(value) => updateForm({ hiddenAbility: value || undefined })} placeholder="—" style={inp} />
          </Field>

          {selected.baseStats !== undefined ? (
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-subtext1)", marginBottom: 4 }}>Base Stats Override</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["hp","atk","def","spa","spd","spe"] as const).map((k) => (
                  <Field key={k} label={k.toUpperCase()}>
                    <input type="number" min={1} max={255}
                      value={selected.baseStats?.[k] ?? ""}
                      onChange={(e) => updateForm({ baseStats: { ...(selected.baseStats ?? { hp:45, atk:45, def:45, spa:45, spd:45, spe:45 }), [k]: parseInt(e.target.value,10)||1 } })}
                      style={{ ...evInp, width: 52 }}
                    />
                  </Field>
                ))}
                <div style={{ display: "flex", alignItems: "flex-end" }}>
                  <button onClick={() => updateForm({ baseStats: undefined })} style={{ padding: "4px 8px", fontSize: 10, background: "none", border: "1px solid var(--color-surface0)", borderRadius: 3, cursor: "pointer", color: "var(--color-peach)" }}>Clear</button>
                </div>
              </div>
            </div>
          ) : (
            <button onClick={() => updateForm({ baseStats: { hp:45, atk:45, def:45, spa:45, spd:45, spe:45 } })}
              style={{ alignSelf: "flex-start", fontSize: 10, padding: "3px 10px", background: "none", border: "1px dashed var(--color-surface0)", borderRadius: 3, cursor: "pointer", color: "var(--color-overlay0)" }}>
              + Override Base Stats
            </button>
          )}

          <div className="pbs-field-row" style={{ display: "flex", gap: 8 }}>
            <Field label="Height (m)">
              <input type="number" step="0.1" value={selected.height ?? ""} onChange={(e) => updateForm({ height: parseFloat(e.target.value) || undefined })} style={{ ...evInp, width: 70 }} />
            </Field>
            <Field label="Weight (kg)">
              <input type="number" step="0.1" value={selected.weight ?? ""} onChange={(e) => updateForm({ weight: parseFloat(e.target.value) || undefined })} style={{ ...evInp, width: 70 }} />
            </Field>
            <Field label="Mega Stone">
              <IdInput label="Item" options={itemNames} value={selected.megaStone} onChange={(value) => updateForm({ megaStone: value || undefined })} placeholder="—" style={{ ...evInp, width: 120 }} />
            </Field>
          </div>

          <Field label="Pokédex Entry">
            <textarea value={selected.pokedex ?? ""} onChange={(e) => updateForm({ pokedex: e.target.value || undefined })} rows={2} style={{ ...inp, resize: "vertical", fontFamily: "inherit", fontSize: 11 }} />
          </Field>
        </div>
      )}

      {!selected && forms.length === 0 && (
        <div style={{ color: "var(--color-overlay0)", fontSize: 12, alignSelf: "center" }}>No forms. Click "+ Add Form" to add one.</div>
      )}
    </div>
  );
}
