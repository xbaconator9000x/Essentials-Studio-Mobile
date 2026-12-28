/**
 * Trainers panel
 * - Left: tree view: TrainerType nodes → individual trainers
 * - Right (type selected): type detail (name, gender, money, skill, BGM)
 * - Right (trainer selected): loseText, items, team
 */
import { useCallback, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadTrainers } from "../../../services/pbsUnified";
import { saveTrainerTypes, saveTrainers } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import { peekPendingSelection } from "../../../services/pbsTargets";
import { confirmEditor } from "../../../services/editorDialog";
import { RecordIdField } from "../shared/RecordIdField";
import { ChipListEditor } from "../shared/ChipListEditor";
import { Field, OptionSelect, inp } from "../shared/form";
import type { TrainerEntry, TrainerTypeEntry } from "../../../types/pbsEntityTypes";
import { TeamBuilder } from "../../Trainers/TeamBuilder";
import { SavedTrainerPictures } from "../../Trainers/TrainerPictures";
import { useBattleData } from "../../Trainers/useBattleData";
import { AssetPicker } from "../../shared/AssetPicker";
import { ProjectGraphic } from "../../shared/ProjectGraphic";

const getTrainerId = (t: TrainerEntry) => t.id;
const newTrainerId = () => `new-trainer-${Date.now()}`;
const getTypeId = (t: TrainerTypeEntry) => t.id;

function TrainerTypeSprite({ projectPath, id }: { projectPath: string; id: string }) {
  return <ProjectGraphic projectPath={projectPath} path={`Trainers/${id}.png`} size={32} />;
}

const cardInp: React.CSSProperties = { ...inp, fontSize: 11, padding: "2px 5px" };

export function TrainersPanel() {
  const { projectPath, pbsIndex, onNewTrainer } = usePbsEntityContext();
  const itemNames = pbsIndex.get("items.txt") ?? [];
  const data = useBattleData(projectPath);
  const [search, setSearch] = useState("");

  // Two separate entity editors: one for trainer types, one for trainers
  const typesEditor = useEntityEditor(
    "pbs-trainer-types",
    getTypeId,
    useCallback(async () => {
      const { trainerTypes } = await loadTrainers(projectPath);
      return trainerTypes;
    }, [projectPath]),
    useCallback(
      (types: TrainerTypeEntry[]) => saveTrainerTypes(projectPath, types),
      [projectPath]
    )
  );

  const trainersEditor = useEntityEditor(
    "pbs-trainers",
    getTrainerId,
    useCallback(async () => {
      const { trainers } = await loadTrainers(projectPath);
      return trainers;
    }, [projectPath]),
    useCallback(
      (trainers: TrainerEntry[]) => saveTrainers(projectPath, trainers),
      [projectPath]
    )
  );

  // Selection: either a trainer type or a trainer
  const [selectedTypeId, setSelectedTypeId] = useState(() => peekPendingSelection("pbs-trainer-types"));
  const [selectedTrainerId, setSelectedTrainerId] = useState(() => peekPendingSelection("pbs-trainers"));

  const selectedType = selectedTypeId ? typesEditor.items.find((t) => t.id === selectedTypeId) ?? null : null;
  const selectedTrainer = selectedTrainerId ? trainersEditor.items.find((t) => t.id === selectedTrainerId) ?? null : null;

  const handleAddType = () => {
    typesEditor.add({
      id: `TYPE_${Date.now()}`, name: "New Type", gender: "Unknown", baseMoney: 30,
    });
  };

  const handleAddTrainer = (typeId: string) => {
    const id = newTrainerId();
    const taken = trainersEditor.items.filter((t) => t.trainerType === typeId).map((t) => t.name);
    let name = "Trainer";
    for (let n = 2; taken.includes(name); n++) name = `Trainer ${n}`;
    trainersEditor.add({ id, trainerType: typeId, name, version: 0, loseText: "...", items: [], team: [] });
    setSelectedTrainerId(id);
    setSelectedTypeId(null);
  };

  const removeType = async (type: TrainerTypeEntry) => {
    const users = trainersEditor.items.filter((t) => t.trainerType === type.id).length;
    const warning = users ? ` ${users} trainer${users === 1 ? " uses" : "s use"} it, and the game won't compile until they are changed.` : "";
    if (await confirmEditor(`Delete ${type.name}?${warning}`)) typesEditor.remove(type.id);
  };

  const typeNames = typesEditor.items.map((type) => type.name);
  const sharedNames = new Set(typeNames.filter((name, i) => typeNames.indexOf(name) !== i));
  const query = search.trim().toLowerCase();
  const matches = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(query));
  const trainersForType = (type: TrainerTypeEntry) =>
    trainersEditor.items.filter((t) => t.trainerType === type.id && matches(t.name, type.name, type.id));

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      {/* Left tree */}
      <div className="pbs-entity-list" style={{
        width: 220, flexShrink: 0, display: "flex", flexDirection: "column",
        borderRight: "1px solid var(--color-surface0)", background: "var(--color-mantle)", overflow: "hidden",
      }}>
        <div style={{ padding: "6px 8px", borderBottom: "1px solid var(--color-surface0)" }}>
          <button type="button" className="pbs-entity-add" onClick={onNewTrainer} style={{ width: "100%", padding: "4px 0", marginBottom: 6, fontSize: 11, background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>+ New trainer</button>
          <input type="search" aria-label="Search trainers" placeholder="Search..." value={search}
            onChange={(e) => setSearch(e.target.value)} style={cardInp} />
        </div>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {typesEditor.items.map((tt) => {
            const trainers = trainersForType(tt);
            if (query && !trainers.length && !matches(tt.name, tt.id)) return null;
            const isTypeSel = tt.id === selectedTypeId;
            return (
              <div key={tt.id}>
                {/* Type node */}
                <div
                  role="option"
                  aria-selected={isTypeSel}
                  onClick={() => { setSelectedTypeId(tt.id); setSelectedTrainerId(null); }}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, padding: "5px 8px",
                    cursor: "pointer", background: isTypeSel ? "var(--color-blue)" : "transparent",
                    color: isTypeSel ? "#fff" : "var(--color-text)", fontSize: 12, fontWeight: 600,
                  }}
                >
                  <TrainerTypeSprite projectPath={projectPath} id={tt.id} />
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sharedNames.has(tt.name) ? tt.id : tt.name}</span>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleAddTrainer(tt.id); }}
                    className="pbs-entity-delete"
                    aria-label={`Add a trainer to ${tt.name}`}
                    title="Add trainer"
                    style={{ background: "none", border: "none", cursor: "pointer", color: isTypeSel ? "#fff" : "var(--color-blue)", fontSize: 14, lineHeight: 1 }}
                  >+</button>
                  <button
                    className="pbs-entity-delete"
                    aria-label={`Delete ${tt.name}`}
                    onClick={(e) => { e.stopPropagation(); void removeType(tt); }}
                    style={{ background: "none", border: "none", cursor: "pointer", color: isTypeSel ? "rgba(255,255,255,0.6)" : "var(--color-surface2)", fontSize: 13, lineHeight: 1 }}
                  >×</button>
                </div>
                {/* Trainer children */}
                {trainers.map((tr) => {
                  const isTrSel = tr.id === selectedTrainerId;
                  return (
                    <div
                      key={tr.id}
                      role="option"
                      aria-selected={isTrSel}
                      onClick={() => { setSelectedTrainerId(tr.id); setSelectedTypeId(null); }}
                      style={{
                        display: "flex", alignItems: "center", gap: 4,
                        padding: "4px 8px", cursor: "pointer", fontSize: 11,
                        background: isTrSel ? "var(--color-blue)" : "transparent",
                        color: isTrSel ? "#fff" : "var(--color-text)",
                      }}
                    >
                      <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <span aria-hidden="true" style={{ display: "inline-block", width: 22 }} />{tr.name}{tr.version > 0 ? ` (v${tr.version})` : ""} [{tr.team.length}]
                      </span>
                      <button
                        className="pbs-entity-delete"
                        aria-label={`Delete ${tr.name}`}
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (await confirmEditor(`Delete ${tr.name}?`)) trainersEditor.remove(tr.id);
                        }}
                        style={{ background: "none", border: "none", cursor: "pointer", color: isTrSel ? "rgba(255,255,255,0.6)" : "var(--color-surface2)", fontSize: 13 }}
                      >×</button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div style={{ padding: "6px 8px", borderTop: "1px solid var(--color-surface0)" }}>
          <button className="pbs-entity-add" onClick={handleAddType} style={{ width: "100%", padding: "4px 0", fontSize: 11, background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>
            + Add Trainer Type
          </button>
        </div>
      </div>

      {/* Right detail */}
      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {!selectedType && !selectedTrainer && <p className="pbs-empty">Choose a trainer or trainer type.</p>}
        {/* Trainer Type detail */}
        {selectedType && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 480 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              <TrainerTypeSprite projectPath={projectPath} id={selectedType.id} />
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)" }}>{selectedType.name}</span>
            </div>

            <SavedTrainerPictures key={selectedType.id} projectPath={projectPath} id={selectedType.id} />

            <div className="pbs-field-row" style={{ display: "flex", gap: 12 }}>
              <RecordIdField kind="trainerType" id={selectedType.id} taken={typesEditor.items.map(getTypeId)}
                onChange={(id) => { typesEditor.update(selectedType.id, { id }); setSelectedTypeId(id); }} />
              <Field label="Name">
                <input value={selectedType.name} onChange={(e) => typesEditor.update(selectedType.id, { name: e.target.value })} style={inp} />
              </Field>
            </div>
            <div className="pbs-field-row" style={{ display: "flex", gap: 12 }}>
              <Field label="Gender">
                <OptionSelect value={selectedType.gender} options={["Male", "Female", "Unknown"]} onChange={(gender) => typesEditor.update(selectedType.id, { gender })} />
              </Field>
              <Field label="Base Money">
                <input type="number" value={selectedType.baseMoney} onChange={(e) => typesEditor.update(selectedType.id, { baseMoney: parseInt(e.target.value, 10) || 0 })} style={{ ...inp, width: 80 }} />
              </Field>
              <Field label="Skill Level">
                <input type="number" min={0} max={255} value={selectedType.skillLevel ?? ""} placeholder={String(selectedType.baseMoney)}
                  title="Higher is smarter. Blank uses the base money." style={{ ...inp, width: 80 }}
                  onChange={(e) => typesEditor.update(selectedType.id, { skillLevel: e.target.value === "" ? undefined : parseInt(e.target.value, 10) || 0 })} />
              </Field>
            </div>
            {(["battleBGM", "victoryBGM", "introBGM"] as const).map((key) => {
              const labels: Record<string, string> = { battleBGM: "Battle BGM", victoryBGM: "Victory BGM", introBGM: "Intro BGM" };
              return (
                <Field key={key} label={labels[key]}>
                  <AssetPicker projectPath={projectPath} assetType="BGM" label={labels[key]}
                    value={selectedType[key] ?? ""} onChange={(name) => typesEditor.update(selectedType.id, { [key]: name || undefined })} />
                </Field>
              );
            })}
          </div>
        )}

        {/* Trainer detail */}
        {selectedTrainer && (
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8, marginBottom: 12 }}>
              {trainersEditor.error && <div role="alert" style={{ color: "var(--color-red)", fontSize: 12 }}>{trainersEditor.error}</div>}
              {selectedTrainer.trainerType} — {selectedTrainer.name}
              {selectedTrainer.version > 0 && <span style={{ fontSize: 11, color: "var(--color-overlay0)", marginLeft: 6 }}>v{selectedTrainer.version}</span>}
            </div>

            <div style={{ display: "flex", gap: 12, marginBottom: 12 }}>
              <Field label="Name">
                <input value={selectedTrainer.name} onChange={(e) => trainersEditor.update(selectedTrainer.id, { name: e.target.value })} style={{ ...inp, maxWidth: 200 }} />
              </Field>
              <Field label="Version">
                <input type="number" min={0} value={selectedTrainer.version} onChange={(e) => trainersEditor.update(selectedTrainer.id, { version: parseInt(e.target.value, 10) || 0 })} style={{ ...inp, width: 60 }} />
              </Field>
            </div>

            <Field label="Lose Text">
              <textarea value={selectedTrainer.loseText} onChange={(e) => trainersEditor.update(selectedTrainer.id, { loseText: e.target.value })} rows={2} style={{ ...inp, maxWidth: 400, resize: "vertical", fontFamily: "inherit" }} />
            </Field>

            <Field label="Items">
              <ChipListEditor values={selectedTrainer.items} options={itemNames} allowRepeats placeholder="Add item"
                onChange={(items) => trainersEditor.update(selectedTrainer.id, { items })} />
            </Field>

            <div style={{ marginTop: 16 }}>
              <TeamBuilder key={selectedTrainer.id} projectPath={projectPath} data={data} team={selectedTrainer.team}
                baseMoney={typesEditor.items.find((type) => type.id === selectedTrainer.trainerType)?.baseMoney}
                onChange={(team) => trainersEditor.update(selectedTrainer.id, { team })} />
            </div>
          </div>
        )}

        {!selectedType && !selectedTrainer && (typesEditor.error || trainersEditor.error) && (
          <div role="alert" style={{ color: "var(--color-red)", fontSize: 12 }}>{typesEditor.error ?? trainersEditor.error}</div>
        )}
        {!selectedType && !selectedTrainer && (
          <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select a trainer type or trainer.</div>
        )}
      </div>
    </div>
  );
}
