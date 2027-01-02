import { useCallback } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadAbilities } from "../../../services/pbsUnified";
import { saveAbilities } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import type { AbilityEntry } from "../../../types/pbsEntityTypes";
import { EntityListPanel } from "../shared/EntityListPanel";
import { ChipListEditor } from "../shared/ChipListEditor";
import { Field } from "../shared/form";
import { changeEffects, effectsOf, loadEffects, withEffects } from "../../../services/effects";
import { EffectField } from "./EffectField";
import { RecordIdField } from "../shared/RecordIdField";
import { idFromName, renameNew } from "../../../services/newRecord";

const getId = (a: AbilityEntry) => a.id;

export function AbilitiesPanel() {
  const { projectPath, pbsIndex, isSaved } = usePbsEntityContext();

  const loadFn = useCallback(async () => withEffects(await loadAbilities(projectPath), (await loadEffects(projectPath)).abilities), [projectPath]);
  const saveFn = useCallback(async (items: AbilityEntry[]) => {
    await saveAbilities(projectPath, items);
    await changeEffects(projectPath, () => ({ abilities: effectsOf(items) }));
  }, [projectPath]);

  const { items, selectedId, selected, dirty, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-abilities", getId, loadFn, saveFn);

  const handleAdd = () => {
    const id = idFromName("New Ability", items.map(getId));
    add({ id, name: "New Ability", description: "", flags: [] });
  };

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(a) => `${a.id} — ${a.name}`}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
        dirty={dirty}
      />

      {/* Detail panel */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "auto", padding: 16 }}>
        {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {!selected && !loading && (
          <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select an ability to edit.</div>
        )}
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              {selected.name}
              <span style={{ fontSize: 11, fontWeight: 400, color: "var(--color-overlay0)", marginLeft: 8 }}>{selected.id}</span>
            </div>

            <RecordIdField kind="ability" id={selected.id} taken={items.map(getId)} onChange={(id) => update(selected.id, { id })} />

            <Field label="Name">
              <input
                value={selected.name}
                onChange={(e) => update(selected.id, renameNew(selected, e.target.value, items.map(getId), isSaved("ability", selected.id)))}
                style={inputStyle}
              />
            </Field>

            <Field label="Description">
              <textarea
                value={selected.description}
                onChange={(e) => update(selected.id, { description: e.target.value })}
                rows={4}
                style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
              />
            </Field>

            <EffectField what="ability" effect={selected.effect} ids={items.map(getId).filter((id) => id !== selected.id)} types={pbsIndex.get("types.txt")}
              onChange={(effect) => update(selected.id, { effect })} />

            <Field label="Flags">
              <ChipListEditor values={selected.flags} onChange={(v) => update(selected.id, { flags: v })} placeholder="Add flag…" />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}


const inputStyle: React.CSSProperties = {
  padding: "4px 8px", fontSize: 12,
  border: "1px solid var(--color-surface0)", borderRadius: 4,
  background: "var(--color-card)", color: "var(--color-text)",
  width: "100%", boxSizing: "border-box",
};
