/**
 * Encounters panel
 * - Left: list of maps with encounter data
 * - Right: per-encounter-type probability bar + editable slots
 */
import { useCallback, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadEncounters } from "../../../services/pbsUnified";
import { saveEncounters } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import { encounterKey } from "../../../services/pbsEncounters";
import { ENCOUNTER_GROUPS } from "../../../services/pbsOptions";
import type { EncounterEntry, EncounterSlot, EncounterTable } from "../../../types/pbsEntityTypes";
import { EntityListPanel } from "../shared/EntityListPanel";
import { IdInput } from "../shared/form";

const getId = encounterKey;

const ENCOUNTER_TYPE_COLORS: Record<string, string> = {
  Land: "#78C850", LandMorning: "#a8e878", LandDay: "#78C850", LandNight: "#305098",
  Water: "#6890F0", Cave: "#705848", OldRod: "#98d8d8", GoodRod: "#6890F0",
  SuperRod: "#3050d8", BugContest: "#A8B820", RockSmash: "#B8A038", Headbutt: "#A8A878",
};

function ProbabilityBar({ table, pokemonNames, onDensity, onRemove, onUpdate }: {
  table: EncounterTable;
  pokemonNames: string[];
  onDensity: (density: number | undefined) => void;
  onRemove: () => void;
  onUpdate: (slots: EncounterSlot[]) => void;
}) {
  const total = table.slots.reduce((s, sl) => s + sl.probability, 0) || 1;

  const updateSlot = (idx: number, patch: Partial<EncounterSlot>) => {
    const next = [...table.slots];
    next[idx] = { ...next[idx], ...patch };
    onUpdate(next);
  };

  const removeSlot = (idx: number) => {
    onUpdate(table.slots.filter((_, i) => i !== idx));
  };

  const addSlot = () => {
    onUpdate([...table.slots, { probability: 10, species: "", minLevel: 5, maxLevel: 10 }]);
  };

  const color = ENCOUNTER_TYPE_COLORS[table.type] ?? "#888";

  return (
    <div style={{ marginBottom: 16 }}>

      {/* Type header */}
      <div className="pbs-table-head" style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "4px 8px", background: color,
        color: "#fff", fontSize: 12, fontWeight: 700,
        borderRadius: "4px 4px 0 0",
      }}>
        {table.type.replace(/([a-z])([A-Z])/g, "$1 $2")}
        <span style={{ fontSize: 10, fontWeight: 400 }}>({table.slots.length})</span>
        <label className="pbs-density" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 4, fontSize: 11 }}
          title="Chance of a battle at each step. Leave blank for the game's usual chance.">
          Chance per step
          <input type="number" min={1} max={100} value={table.density ?? ""} placeholder="usual"
            onChange={(e) => onDensity(parseInt(e.target.value, 10) || undefined)} style={{ width: 58, ...slotInp }} />
        </label>
        <button type="button" aria-label={`Remove ${table.type}`} onClick={onRemove}
          className="pbs-table-remove" style={{ background: "none", border: "none", color: "#fff", cursor: "pointer", fontSize: 15 }}>×</button>
      </div>

      {/* Probability stacked bar */}
      {table.slots.length > 0 && (
        <div style={{ display: "flex", height: 16, borderRadius: 0, overflow: "hidden", border: "1px solid var(--color-surface0)", borderTop: "none" }}>
          {table.slots.map((sl, i) => (
            <div
              key={i}
              title={`${sl.species} Lv${sl.minLevel}–${sl.maxLevel}: ${sl.probability}/${total} (${Math.round(sl.probability / total * 100)}%)`}
              style={{
                flex: sl.probability, background: `hsl(${i * 37 % 360},60%,55%)`,
                borderRight: "1px solid rgba(255,255,255,0.3)",
              }}
            />
          ))}
        </div>
      )}

      {/* Slot rows */}
      <div style={{ border: "1px solid var(--color-surface0)", borderTop: "none", borderRadius: "0 0 4px 4px", overflow: "hidden" }}>
        {table.slots.map((sl, i) => (
          <div key={i} className="pbs-slot" style={{
            display: "flex", alignItems: "center", gap: 6, padding: "4px 8px",
            background: i % 2 ? "var(--color-card)" : "var(--color-base)", borderTop: i > 0 ? "1px solid var(--color-mantle)" : "none",
            fontSize: 11,
          }}>
            <div className="pbs-slot-dot" style={{
              width: 8, height: 8, borderRadius: "50%", flexShrink: 0,
              background: `hsl(${i * 37 % 360},60%,55%)`,
            }} />
            <input
              type="number"
              value={sl.probability}
              onChange={(e) => updateSlot(i, { probability: parseInt(e.target.value, 10) || 0 })}
              aria-label="Share of encounters" title="Share of encounters"
              style={{ width: 42, ...slotInp }}
            />
            <span style={{ color: "var(--color-overlay0)", fontSize: 10, flexShrink: 0 }}>
              {Math.round(sl.probability / total * 100)}%
            </span>
            <IdInput label="Pokémon" required options={pokemonNames} value={sl.species} onChange={(value) => updateSlot(i, { species: value })}
              placeholder="Species"
              style={{ flex: 1, ...slotInp }}
            />
            <span style={{ color: "var(--color-overlay0)", fontSize: 10, flexShrink: 0 }}>Lv</span>
            <input
              type="number"
              aria-label="Lowest level"
              value={sl.minLevel}
              onChange={(e) => updateSlot(i, { minLevel: parseInt(e.target.value, 10) || 1 })}
              style={{ width: 38, ...slotInp }}
            />
            <span style={{ color: "var(--color-overlay0)", fontSize: 10 }}>–</span>
            <input
              type="number"
              aria-label="Highest level"
              value={sl.maxLevel}
              onChange={(e) => updateSlot(i, { maxLevel: parseInt(e.target.value, 10) || 1 })}
              style={{ width: 38, ...slotInp }}
            />
            <button className="pbs-row-remove" aria-label={`Remove ${sl.species || "slot"}`} onClick={() => removeSlot(i)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-peach)", fontSize: 13 }}>×</button>
          </div>
        ))}
        <div style={{ padding: "4px 8px", background: "var(--color-card)" }}>
          <button className="pbs-add-button" onClick={addSlot} style={{ fontSize: 10, padding: "2px 8px", background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>
            + Add Pokémon
          </button>
        </div>
      </div>
    </div>
  );
}

export function EncountersPanel() {
  const { projectPath, mapNames, pbsIndex } = usePbsEntityContext();
  const pokemonNames = pbsIndex.get("pokemon.txt") ?? [];

  const loadFn = useCallback(() => loadEncounters(projectPath, mapNames), [projectPath, mapNames]);
  const saveFn = useCallback((items: EncounterEntry[]) => saveEncounters(projectPath, items), [projectPath]);

  const { items, selectedId, selected, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-encounters", getId, loadFn, saveFn);

  const [newMap, setNewMap] = useState("");
  const freeMaps = [...mapNames].filter(([id]) => !items.some((entry) => entry.mapId === id && !entry.mapVersion))
    .sort(([a], [b]) => a - b);
  const handleAdd = () => {
    const mapId = Number(newMap) || freeMaps[0]?.[0];
    if (!mapId) return;
    add({ mapId, mapName: mapNames.get(mapId) ?? `Map ${mapId}`, tables: [] });
    setNewMap("");
  };

  const addTable = (type: string) => {
    if (!selected) return;
    if (selected.tables.some((t) => t.type === type)) return;
    update(getId(selected), { tables: [...selected.tables, { type, slots: [] }] });
  };

  const updateTable = (type: string, patch: Partial<EncounterTable>) => {
    if (!selected) return;
    update(getId(selected), {
      tables: selected.tables.map((t) => t.type === type ? { ...t, ...patch } : t),
    });
  };

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(e) => `${encounterKey(e)} — ${e.mapName}`}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
        addLabel="+ Add Map"
        addControl={freeMaps.length > 0 && (
          <select aria-label="Map to add" value={newMap} onChange={(e) => setNewMap(e.target.value)} style={slotInp}>
            {freeMaps.map(([id, name]) => <option key={id} value={id}>{id} — {name}</option>)}
          </select>
        )}
      />

      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {!selected && !loading && <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select a map.</div>}
        {selected && (
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8, marginBottom: 12 }}>
              Map {encounterKey(selected).replace(",", ", version ")} — {selected.mapName}
            </div>

            <select className="pbs-add-encounter" aria-label="Add encounter type" value="" onChange={(e) => addTable(e.target.value)}
              style={{ ...slotInp, marginBottom: 12, fontSize: 12, padding: "5px 8px" }}>
              <option value="">+ Add encounter type…</option>
              {ENCOUNTER_GROUPS.map(([group, types]) => (
                <optgroup key={group} label={group}>
                  {types.filter((type) => !selected.tables.some((table) => table.type === type))
                    .map((type) => <option key={type} value={type}>{type.replace(/([a-z])([A-Z])/g, "$1 $2")}</option>)}
                </optgroup>
              ))}
            </select>

            {selected.tables.map((table) => (
              <ProbabilityBar
                key={table.type}
                table={table}
                pokemonNames={pokemonNames}
                onUpdate={(slots) => updateTable(table.type, { slots })}
                onDensity={(density) => updateTable(table.type, { density })}
                onRemove={() => update(getId(selected), { tables: selected.tables.filter((t) => t.type !== table.type) })}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const slotInp: React.CSSProperties = {
  padding: "2px 4px", fontSize: 11, border: "1px solid var(--color-surface0)", borderRadius: 3,
  background: "var(--color-card)", color: "var(--color-text)", boxSizing: "border-box",
};
