/**
 * Types panel with:
 * - Left list of type chips
 * - Right detail editor for weaknesses/resistances/immunities
 * - The whole type chart at the bottom, where any match-up can be tapped
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadTypes } from "../../../services/pbsUnified";
import { saveTypes } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import type { TypeEntry } from "../../../types/pbsEntityTypes";
import { TypeChip } from "../shared/TypeChip";
import { ChipListEditor } from "../shared/ChipListEditor";
import { CheckField, Field, Row2, inp } from "../shared/form";
import { EntityListPanel } from "../shared/EntityListPanel";
import { TypeLabel } from "./TypeLabel";
import { hitPatch, nextHit } from "../../../services/typeChart";
import "./TypeChart.css";
import { RecordIdField } from "../shared/RecordIdField";
import { idFromName, renameNew } from "../../../services/newRecord";

const getId = (t: TypeEntry) => t.id;

/** Compute effectiveness multiplier for attacking type → defending type */
function getEffectiveness(attacker: TypeEntry, defenders: TypeEntry[]): Map<string, number> {
  // Default 1× for everything
  const result = new Map<string, number>();
  for (const def of defenders) result.set(def.id, 1);
  // Apply weaknesses (defender is weak to attacker → 2×)
  for (const def of defenders) {
    if (def.weaknesses.includes(attacker.id)) result.set(def.id, (result.get(def.id) ?? 1) * 2);
    if (def.resistances.includes(attacker.id)) result.set(def.id, (result.get(def.id) ?? 1) * 0.5);
    if (def.immunities.includes(attacker.id)) result.set(def.id, 0);
  }
  return result;
}

const HITS: Record<string, string> = { 0: "no damage", 0.5: "half damage", 1: "normal damage", 2: "double damage" };

function effectivenessColor(mult: number): string {
  if (mult === 0) return "#1e1e2e";       // immune — black
  if (mult >= 4) return "var(--color-red)";        // 4× — deep red
  if (mult >= 2) return "var(--color-peach)";        // 2× — orange
  if (mult <= 0.25) return "#179299";     // 0.25× — teal
  if (mult <= 0.5) return "var(--color-mauve)";      // 0.5× — purple
  return "var(--color-crust)";                        // 1× — neutral gray
}

function effectivenessLabel(mult: number): string {
  if (mult === 0) return "0";
  if (mult === 0.25) return "¼";
  if (mult === 0.5) return "½";
  if (mult === 1) return "";
  if (mult === 2) return "2";
  if (mult === 4) return "4";
  return String(mult);
}

/** Every match-up. Attackers go down the side and defenders along the top. Tapping one changes it. */
function TypeChart({ types, selectedId, onChange }: { types: TypeEntry[]; selectedId: string | null; onChange: (defender: string, patch: Partial<TypeEntry>) => void }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [told, setTold] = useState("");
  // Bring the type being worked on into view, without moving the rest of the screen.
  useEffect(() => {
    const box = boxRef.current, row = box?.querySelector<HTMLElement>("tr[data-chosen]");
    if (box && row) box.scrollTop = row.offsetTop - box.clientHeight / 2;
  }, [selectedId, types.length]);
  const rows = useMemo(() => types.map((attacker) => getEffectiveness(attacker, types)), [types]);
  if (types.length === 0) return null;
  return (
    <section className="type-chart">
      <h3>Type chart</h3>
      <p>Moves go down the side, and the Pokémon they hit along the top. Tap a square to change it.</p>
      <p role="status" className="type-chart-told">{told || "2 is double damage, ½ is half and 0 is none."}</p>
      <div ref={boxRef} className="type-chart-box">
        <table>
          <thead><tr><td />{types.map((type) => <th key={type.id} scope="col" data-chosen={type.id === selectedId || undefined}><span>{type.name}</span></th>)}</tr></thead>
          <tbody>
            {types.map((attacker, i) => (
              <tr key={attacker.id} data-chosen={attacker.id === selectedId || undefined}>
                <th scope="row">{attacker.name}</th>
                {types.map((defender) => {
                  const mult = rows[i].get(defender.id) ?? 1;
                  return (
                    <td key={defender.id}>
                      <button type="button" aria-label={`${attacker.name} against ${defender.name}: ${HITS[String(mult)] ?? `${mult} times`}`} style={{ background: effectivenessColor(mult) }}
                        onClick={() => {
                          const next = nextHit(mult);
                          onChange(defender.id, hitPatch(defender, attacker.id, next));
                          setTold(`${attacker.name} moves against ${defender.name}: ${HITS[String(next)]}`);
                        }}>{effectivenessLabel(mult)}</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function TypesPanel() {
  const { projectPath, isSaved } = usePbsEntityContext();

  const loadFn = useCallback(() => loadTypes(projectPath), [projectPath]);
  const saveFn = useCallback((items: TypeEntry[]) => saveTypes(projectPath, items), [projectPath]);

  const { items, selectedId, selected, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-types", getId, loadFn, saveFn);

  const handleAdd = () => {
    add({
      id: idFromName("New Type", items.map(getId)), name: "New Type",
      iconPosition: Math.max(-1, ...items.map((type) => type.iconPosition ?? 0)) + 1, isSpecial: false,
      weaknesses: [], resistances: [], immunities: [],
      color: "#888888",
    });
  };

  const allTypeNames = items.map((t) => t.id);

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(t) => t.name}
        renderPrefix={(t) => <TypeChip typeId={t.id} />}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
        addLabel="+ Add Type"
      />

      {/* Right panel */}
      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {!selected && !loading && <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select a type.</div>}
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 520 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              <TypeChip typeId={selected.id} />
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)" }}>{selected.name}</span>
            </div>

            <Row2>
              <RecordIdField kind="type" id={selected.id} taken={items.map(getId)} onChange={(id) => update(selected.id, { id })} />
              <Field label="Name">
                <input value={selected.name} onChange={(e) => update(selected.id, renameNew(selected, e.target.value, items.map(getId), isSaved("type", selected.id)))} style={inp} />
              </Field>
            </Row2>

            <div style={{ display: "flex", gap: 12 }}>
              <Field label="Icon Position">
                <input
                  type="number" min={0}
                  value={selected.iconPosition ?? 0}
                  onChange={(e) => update(selected.id, { iconPosition: parseInt(e.target.value, 10) || 0 })}
                  style={{ ...inp, width: 70 }}
                />
              </Field>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, justifyContent: "flex-end", paddingBottom: 2 }}>
                <CheckField label="Pseudo-type (such as ???)" checked={!!selected.isPseudoType} onChange={(v) => update(selected.id, { isPseudoType: v || undefined })} />
                <CheckField label="Special (Gen 3 style games only)" checked={selected.isSpecial} onChange={(v) => update(selected.id, { isSpecial: v })} />
              </div>
            </div>

            <TypeLabel key={selected.id} projectPath={projectPath} name={selected.name} position={selected.iconPosition ?? 0}
              like={items.find(({ id }) => id === "NORMAL")?.iconPosition ?? 0} onMade={(iconPosition) => update(selected.id, { iconPosition })} />

            <Field label="Flags">
              <ChipListEditor values={selected.flags ?? []} onChange={(v) => update(selected.id, { flags: v.length ? v : undefined })} placeholder="e.g. AffectedByMagicRoom…" />
            </Field>

            {(["weaknesses", "resistances", "immunities"] as const).map((rel) => (
              <Field key={rel} label={rel.charAt(0).toUpperCase() + rel.slice(1)}>
                <MultiTypeSelect
                  selected={selected[rel]}
                  all={allTypeNames}
                  onChange={(v) => update(selected.id, { [rel]: v })}
                />
              </Field>
            ))}
          </div>
        )}

        {/* The whole chart at the bottom */}
        {!loading && <TypeChart types={items} selectedId={selectedId} onChange={update} />}
      </div>
    </div>
  );
}

function MultiTypeSelect({ selected: sel, all, onChange }: {
  selected: string[];
  all: string[];
  onChange: (v: string[]) => void;
}) {
  const toggle = (id: string) => {
    onChange(sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id]);
  };
  return (
    <div className="pbs-toggle-list" style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
      {all.map((id) => {
        const active = sel.includes(id);
        return (
          <button
            key={id}
            type="button" aria-pressed={active} onClick={() => toggle(id)}
            style={{
              padding: "2px 7px", fontSize: 11, borderRadius: 3, cursor: "pointer",
              border: active ? "2px solid var(--color-blue)" : "2px solid transparent",
              background: active ? "var(--color-blue)" : "var(--color-crust)",
              color: active ? "#fff" : "var(--color-text)",
              fontWeight: active ? 700 : 400,
            }}
          >
            {id}
          </button>
        );
      })}
    </div>
  );
}

