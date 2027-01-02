import { useCallback, useMemo, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadMoves } from "../../../services/pbsUnified";
import { saveMoves } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import type { MoveEntry } from "../../../types/pbsEntityTypes";
import { EntityListPanel } from "../shared/EntityListPanel";
import { TypeChip } from "../shared/TypeChip";
import { ChipListEditor } from "../shared/ChipListEditor";
import { Field, IdInput, IdSheet, OptionSelect, Row2, inp } from "../shared/form";
import { RecordIdField } from "../shared/RecordIdField";
import { idFromName, renameNew } from "../../../services/newRecord";

const getId = (m: MoveEntry) => m.id;

const CATEGORY_ICONS: Record<string, string> = {
  Physical: "⚔",
  Special: "✨",
  Status: "◯",
};

/** Both are fixed by the game's scripts. The side ones are for moves like Reflect and Spikes. */
const TARGETS = ["NearOther","Other","NearAlly","UserOrNearAlly","AllAllies","UserAndAllies","User","NearFoe","RandomNearFoe","AllNearFoes","Foe","AllFoes","AllNearOthers","AllBattlers","UserSide","FoeSide","BothSides","None"];

/** Sorted, without repeats: what the moves in this game already use, so the game knows all of it. */
const used = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort();

export function MovesPanel() {
  const { projectPath, pbsIndex, isSaved, onTeach } = usePbsEntityContext();
  const typeNames = pbsIndex.get("types.txt") ?? [];

  const loadFn = useCallback(() => loadMoves(projectPath), [projectPath]);
  const saveFn = useCallback((items: MoveEntry[]) => saveMoves(projectPath, items), [projectPath]);

  const { items, selectedId, selected, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-moves", getId, loadFn, saveFn);

  const codes = useMemo(() => used(items.map((move) => move.functionCode)), [items]);
  const flags = useMemo(() => used(items.flatMap((move) => move.flags)), [items]);
  const [copying, setCopying] = useState(false);
  const copyEffect = (id: string) => {
    setCopying(false);
    const from = items.find((move) => move.id === id);
    if (selected && from) update(selected.id, { functionCode: from.functionCode, effectChance: from.effectChance, target: from.target });
  };

  const handleAdd = () => {
    // Tackle has no effect of its own, and how that is written differs between versions.
    const plain = items.find((move) => move.id === "TACKLE");
    add({
      id: idFromName("New Move", items.map(getId)), name: "New Move",
      type: "NORMAL", category: "Physical",
      power: 40, accuracy: 100, pp: 35,
      target: "NearOther", priority: 0, effectChance: 0,
      functionCode: plain?.functionCode ?? "None", flags: (plain?.flags ?? []).filter((flag) => flag !== "Contact" && flag !== "a"), description: "",
    });
  };

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(m) => `${m.id} — ${m.name}`}
        renderPrefix={(m) => (
          <span style={{ display: "flex", gap: 3, alignItems: "center" }}>
            <TypeChip typeId={m.type} small />
            <span style={{ fontSize: 10, color: "var(--color-overlay0)" }}>{CATEGORY_ICONS[m.category] ?? ""}</span>
          </span>
        )}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
      />

      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {!selected && !loading && <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select a move.</div>}
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 520 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              {selected.name}
              <span style={{ fontSize: 11, fontWeight: 400, color: "var(--color-overlay0)", marginLeft: 8 }}>{selected.id}</span>
            </div>

            <Row2>
              <RecordIdField kind="move" id={selected.id} taken={items.map(getId)} onChange={(id) => update(selected.id, { id })} />
              <Field label="Name">
                <input value={selected.name} onChange={(e) => update(selected.id, renameNew(selected, e.target.value, items.map(getId), isSaved("move", selected.id)))} style={inp} />
              </Field>
            </Row2>

            <Row2>
              <Field label="Type">
                <>
                  <IdInput label="Type" options={typeNames} value={selected.type} onChange={(value) => update(selected.id, { type: value })} style={inp} />
                </>
              </Field>
              <Field label="Category">
                <select value={selected.category} onChange={(e) => update(selected.id, { category: e.target.value })} style={inp}>
                  <option>Physical</option>
                  <option>Special</option>
                  <option>Status</option>
                </select>
              </Field>
            </Row2>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {(["Power", "Accuracy", "TotalPP", "Priority"] as const).map((label) => {
                const key = label === "TotalPP" ? "pp" : label.toLowerCase() as keyof MoveEntry;
                return (
                  <Field key={label} label={label}>
                    <input
                      type="number"
                      value={selected[key] as number}
                      onChange={(e) => update(selected.id, { [key]: parseInt(e.target.value, 10) || 0 })}
                      style={{ ...inp, width: 70 }}
                    />
                  </Field>
                );
              })}
            </div>

            <Row2>
              <Field label="Target">
                <OptionSelect label="Target" value={selected.target} options={TARGETS} onChange={(target) => update(selected.id, { target })} />
              </Field>
              <Field label="Function Code">
                <IdInput label="Function code" options={codes} value={selected.functionCode} onChange={(value) => update(selected.id, { functionCode: value })} style={inp} />
              </Field>
              <Field label="Effect Chance (%)">
                <input
                  type="number" min={0} max={100}
                  value={selected.effectChance}
                  onChange={(e) => update(selected.id, { effectChance: parseInt(e.target.value, 10) || 0 })}
                  style={{ ...inp, width: 70 }}
                />
              </Field>
            </Row2>

            <button type="button" className="pbs-quiet-button" onClick={() => setCopying(true)}>Same effect as another move…</button>
            <button type="button" className="pbs-quiet-button" onClick={() => onTeach(selected.id, { kind: "move", id: selected.id })}>Who can learn it…</button>
            {copying && <IdSheet title="Same effect as" options={items.map(getId)} value="" onPick={copyEffect} onClose={() => setCopying(false)} />}

            <Field label="Flags">
              <ChipListEditor
                options={flags}
                values={selected.flags}
                onChange={(v) => update(selected.id, { flags: v })}
                placeholder="Add a flag…"
              />
            </Field>

            <Field label="Description">
              <textarea
                value={selected.description}
                onChange={(e) => update(selected.id, { description: e.target.value })}
                rows={3}
                style={{ ...inp, resize: "vertical", fontFamily: "inherit" }}
              />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}



