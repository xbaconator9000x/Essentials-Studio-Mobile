import { useCallback } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadItems } from "../../../services/pbsUnified";
import { saveItems } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import { BATTLE_USES, FIELD_USES, pocketOptions } from "../../../services/pbsOptions";
import type { ItemEntry } from "../../../types/pbsEntityTypes";
import { EntityListPanel } from "../shared/EntityListPanel";
import { ChipListEditor } from "../shared/ChipListEditor";
import { ProjectGraphic } from "../../shared/ProjectGraphic";
import { CheckField, Field, IdInput, OptionSelect, Row2, inp } from "../shared/form";
import { changeEffects, effectsOf, loadEffects, withEffects } from "../../../services/effects";
import { EffectField } from "./EffectField";
import { RecordIdField } from "../shared/RecordIdField";
import { idFromName, renameNew } from "../../../services/newRecord";

const getId = (it: ItemEntry) => it.id;

function ItemIcon({ projectPath, id }: { projectPath: string; id: string }) {
  const blank = <span style={{ width: 24, height: 24, display: "inline-block" }} />;
  return <ProjectGraphic projectPath={projectPath} path={id ? `Items/${id}.png` : null} size={24} fallback={blank} />;
}

export function ItemsPanel() {
  const { projectPath, pbsIndex, isSaved, onTeach } = usePbsEntityContext();
  const moveNames = pbsIndex.get("moves.txt") ?? [];

  const loadFn = useCallback(async () => withEffects(await loadItems(projectPath), (await loadEffects(projectPath)).items), [projectPath]);
  const saveFn = useCallback(async (items: ItemEntry[]) => {
    await saveItems(projectPath, items);
    await changeEffects(projectPath, () => ({ items: effectsOf(items) }));
  }, [projectPath]);

  const { items, selectedId, selected, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-items", getId, loadFn, saveFn);

  const pockets = pocketOptions(items.map((item) => item.pocket));

  // How it can be used is in the game data, so that comes along with what it does.
  const setEffect = (effect: ItemEntry["effect"]) => {
    if (!selected) return;
    const like = effect?.kind === "like" ? items.find(({ id }) => id === effect.id) : undefined;
    update(selected.id, { effect, ...(like ? { fieldUse: like.fieldUse, battleUse: like.battleUse, consumable: like.consumable, flags: [...like.flags] }
      : effect?.kind === "heals" ? { fieldUse: "OnPokemon", battleUse: "OnPokemon" } : {}) });
  };

  const handleAdd = () => {
    add({
      id: idFromName("New Item", items.map(getId)), name: "New Item", namePlural: "New Items",
      pocket: pockets[0][0], price: 0, description: "", flags: [],
    });
  };

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(it) => `${it.id} — ${it.name}`}
        renderPrefix={(it) => <ItemIcon projectPath={projectPath} id={it.id} />}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
      />

      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}
        {!selected && !loading && <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select an item.</div>}
        {selected && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 520 }}>
            {/* Header with large icon */}
            <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              <ProjectGraphic projectPath={projectPath} path={`Items/${selected.id}.png`} size={48} />
              <div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)" }}>{selected.name}</div>
                <div style={{ fontSize: 11, color: "var(--color-overlay0)" }}>{selected.id} · {pockets.find(([id]) => id === selected.pocket)?.[1] ?? selected.pocket}</div>
              </div>
            </div>

            <Row2>
              <RecordIdField kind="item" id={selected.id} taken={items.map(getId)} onChange={(id) => update(selected.id, { id })} />
              <Field label="Name">
                <input value={selected.name} onChange={(e) => update(selected.id, renameNew(selected, e.target.value, items.map(getId), isSaved("item", selected.id)))} style={inp} />
              </Field>
            </Row2>

            <Row2>
              <Field label="Name (Plural)">
                <input value={selected.namePlural} onChange={(e) => update(selected.id, { namePlural: e.target.value })} style={inp} />
              </Field>
              <Field label="Pocket">
                <OptionSelect value={selected.pocket} options={pockets} onChange={(pocket) => update(selected.id, { pocket })} />
              </Field>
            </Row2>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Field label="Buy Price">
                <input type="number" value={selected.price} onChange={(e) => update(selected.id, { price: parseInt(e.target.value, 10) || 0 })} style={{ ...inp, width: 90 }} />
              </Field>
              <Field label="Sell Price">
                <input type="number" value={selected.sellPrice ?? ""} onChange={(e) => update(selected.id, { sellPrice: e.target.value === "" ? undefined : parseInt(e.target.value, 10) || 0 })} placeholder="auto" style={{ ...inp, width: 90 }} />
              </Field>
              <Field label="BP Price">
                <input type="number" value={selected.bpPrice ?? ""} onChange={(e) => update(selected.id, { bpPrice: parseInt(e.target.value, 10) || undefined })} style={{ ...inp, width: 80 }} />
              </Field>
            </div>

            <Row2>
              <Field label="Used outside battle">
                <OptionSelect value={selected.fieldUse} blank="Not usable" onChange={(v) => update(selected.id, { fieldUse: v || undefined })}
                  options={FIELD_USES} />
              </Field>
              <Field label="Used in battle">
                <OptionSelect value={selected.battleUse} blank="Not usable" onChange={(v) => update(selected.id, { battleUse: v || undefined })}
                  options={BATTLE_USES} />
              </Field>
            </Row2>
            <Row2>
              <Field label="Move (TM/HM/TR)">
                <IdInput label="Move" options={moveNames} value={selected.move} onChange={(value) => update(selected.id, { move: value || undefined })} style={inp} />
              </Field>
              <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 2 }}>
                <CheckField label="Used up when used" checked={selected.consumable !== false}
                  onChange={(v) => update(selected.id, { consumable: v ? undefined : false })} />
              </div>
            </Row2>

            {selected.move && ["TM", "HM", "TR"].includes(selected.fieldUse ?? "") && (
              <button type="button" className="pbs-quiet-button" onClick={() => onTeach(selected.move!, { kind: "item", id: selected.id })}>Who can learn it…</button>
            )}

            <EffectField what="item" effect={selected.effect} ids={items.map(getId).filter((id) => id !== selected.id)} onChange={setEffect} />

            <Field label="Description">
              <textarea
                value={selected.description}
                onChange={(e) => update(selected.id, { description: e.target.value })}
                rows={3}
                style={{ ...inp, resize: "vertical", fontFamily: "inherit" }}
              />
            </Field>

            <Field label="Flags">
              <ChipListEditor options={[...new Set(items.flatMap((item) => item.flags))].sort()} values={selected.flags} onChange={(v) => update(selected.id, { flags: v })} placeholder="Add a flag…" />
            </Field>
          </div>
        )}
      </div>
    </div>
  );
}

