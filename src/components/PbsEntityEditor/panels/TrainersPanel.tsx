/**
 * Trainers panel
 * - Left: tree view: TrainerType nodes → individual trainers
 * - Right (type selected): type detail (name, gender, money, skill, BGM)
 * - Right (trainer selected): loseText, items, team cards
 */
import { useCallback, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { loadTrainers } from "../../../services/pbsUnified";
import { saveTrainerTypes, saveTrainers } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import { peekPendingSelection } from "../../../services/pbsTargets";
import { NATURES } from "../../../services/pbsOptions";
import { confirmEditor } from "../../../services/editorDialog";
import { RecordIdField } from "../shared/RecordIdField";
import { ChipListEditor } from "../shared/ChipListEditor";
import { CheckField, Field, IdInput, OptionSelect, inp } from "../shared/form";
import type { BaseStats, TrainerEntry, TrainerTypeEntry, TrainerPokemon } from "../../../types/pbsEntityTypes";
import { previewAudioSafe } from "../../../services/tauriApi";
import { buildAssetUrl } from "../../../services/assetUrl";

const getTrainerId = (t: TrainerEntry) => t.id;
const newTrainerId = () => `new-trainer-${Date.now()}`;
const getTypeId = (t: TrainerTypeEntry) => t.id;

function TrainerTypeSprite({ projectPath, id }: { projectPath: string; id: string }) {
  return (
    <img
      src={buildAssetUrl(`${projectPath}/Graphics/Trainers/${id}.png`)}
      alt={id}
      style={{ width: 32, height: 32, imageRendering: "pixelated", objectFit: "contain" }}
      onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
    />
  );
}

const STATS = [["hp", "HP"], ["atk", "Atk"], ["def", "Def"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]] as const;

function StatSpread({ label, max, value, onChange }: {
  label: string; max: number; value?: BaseStats; onChange: (value: BaseStats | undefined) => void;
}) {
  if (!value) {
    return (
      <button type="button" className="pbs-quiet-button" onClick={() => onChange({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 })}>
        Set {label}
      </button>
    );
  }
  return (
    <CardField label={label}>
      <div className="pbs-stat-spread">
        {STATS.map(([key, name]) => (
          <label key={key}>
            <span>{name}</span>
            <input type="number" min={0} max={max} value={value[key]} style={cardInp}
              onChange={(e) => onChange({ ...value, [key]: Math.min(max, Math.max(0, parseInt(e.target.value, 10) || 0)) })} />
          </label>
        ))}
      </div>
      <button type="button" className="pbs-quiet-button" onClick={() => onChange(undefined)}>Use usual {label}</button>
    </CardField>
  );
}

function PokemonCard({
  poke, idx, pokemonNames, moveNames, itemNames, abilityNames, onChange, onRemove,
}: {
  poke: TrainerPokemon; idx: number;
  pokemonNames: string[]; moveNames: string[]; itemNames: string[]; abilityNames: string[];
  onChange: (p: Partial<TrainerPokemon>) => void;
  onRemove: () => void;
}) {
  const optionalNumber = (value: string) => (value === "" ? undefined : parseInt(value, 10) || 0);
  return (
    <div className="pbs-team-card" style={{
      minWidth: 175, maxWidth: 210, border: "1px solid var(--color-surface0)", borderRadius: 6,
      background: "var(--color-card)", padding: 10, flexShrink: 0, position: "relative",
    }}>
      <button className="pbs-team-remove" aria-label={`Remove ${poke.species || `Pokémon ${idx + 1}`}`} onClick={onRemove} style={{
        position: "absolute", top: 4, right: 4, background: "none", border: "none",
        cursor: "pointer", color: "var(--color-peach)", fontSize: 14, lineHeight: 1,
      }}>×</button>

      <div style={{ fontSize: 10, fontWeight: 700, color: "var(--color-overlay0)", marginBottom: 4 }}>
        #{idx + 1}
      </div>

      <div className="pbs-team-fields">
        <CardField label="Species">
          <IdInput label="Species" required options={pokemonNames} value={poke.species} onChange={(species) => onChange({ species })} style={cardInp} />
        </CardField>
        <CardField label="Level">
          <input type="number" min={1} value={poke.level} onChange={(e) => onChange({ level: parseInt(e.target.value, 10) || 1 })} style={cardInp} />
        </CardField>
        <CardField label="Held Item">
          <IdInput label="Held item" options={itemNames} value={poke.heldItem} placeholder="None" onChange={(v) => onChange({ heldItem: v || undefined })} style={cardInp} />
        </CardField>
        <CardField label="Nickname">
          <input value={poke.nickname ?? ""} onChange={(e) => onChange({ nickname: e.target.value || undefined })} style={cardInp} placeholder="—" />
        </CardField>
      </div>
      <div style={{ marginTop: 4 }}>
        <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-subtext1)", marginBottom: 2 }}>Moves</div>
        <div className="pbs-team-moves">
          {[0, 1, 2, 3].map((mi) => (
            <IdInput
              key={mi}
              label={`Move ${mi + 1}`}
              options={moveNames}
              value={poke.moves[mi]}
              placeholder={mi === 0 && !poke.moves.length ? "Usual moves" : "—"}
              onChange={(value) => {
                const moves = [...poke.moves];
                while (moves.length <= mi) moves.push("");
                moves[mi] = value;
                onChange({ moves: moves.filter(Boolean) });
              }}
              style={{ ...cardInp, marginBottom: 2 }}
            />
          ))}
        </div>
      </div>
      <details className="pbs-team-more">
        <summary>Ability, nature, IVs and more</summary>
        <div className="pbs-team-fields">
          <CardField label="Ability">
            <IdInput label="Ability" options={abilityNames} value={poke.ability} placeholder="Usual" onChange={(v) => onChange({ ability: v || undefined })} style={cardInp} />
          </CardField>
          <CardField label="Ability slot">
            <OptionSelect label="Ability slot" value={poke.abilityIndex?.toString()} blank="Random" style={cardInp}
              options={[["0", "First"], ["1", "Second"], ["2", "Hidden"]]} onChange={(v) => onChange({ abilityIndex: optionalNumber(v) })} />
          </CardField>
          <CardField label="Nature">
            <OptionSelect label="Nature" value={poke.nature} blank="Usual" options={NATURES} style={cardInp} onChange={(v) => onChange({ nature: v || undefined })} />
          </CardField>
          <CardField label="Gender">
            <OptionSelect label="Gender" value={poke.gender} blank="Usual" options={["male", "female"]} style={cardInp} onChange={(v) => onChange({ gender: v || undefined })} />
          </CardField>
          <CardField label="Form">
            <input type="number" min={0} value={poke.form ?? ""} placeholder="0" onChange={(e) => onChange({ form: optionalNumber(e.target.value) })} style={cardInp} />
          </CardField>
          <CardField label="Happiness">
            <input type="number" min={0} max={255} value={poke.happiness ?? ""} placeholder="Usual" onChange={(e) => onChange({ happiness: optionalNumber(e.target.value) })} style={cardInp} />
          </CardField>
          <CardField label="Ball">
            <IdInput label="Ball" options={itemNames} value={poke.ball} placeholder="Usual" onChange={(v) => onChange({ ball: v || undefined })} style={cardInp} />
          </CardField>
        </div>
        <div className="pbs-check-list" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "4px 0" }}>
          <CheckField label="Shiny" checked={!!poke.shiny} onChange={(v) => onChange({ shiny: v || undefined })} />
          <CheckField label="Super shiny" checked={!!poke.superShiny} onChange={(v) => onChange({ superShiny: v || undefined })} />
          <CheckField label="Shadow" checked={!!poke.shadow} onChange={(v) => onChange({ shadow: v || undefined })} />
        </div>
        <StatSpread label="IVs" max={31} value={poke.ivs} onChange={(ivs) => onChange({ ivs })} />
        <StatSpread label="EVs" max={252} value={poke.evs} onChange={(evs) => onChange({ evs })} />
      </details>
    </div>
  );
}

function CardField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 4 }}>
      <div style={{ fontSize: 10, fontWeight: 600, color: "var(--color-subtext1)", marginBottom: 1 }}>{label}</div>
      {children}
    </div>
  );
}

const cardInp: React.CSSProperties = { ...inp, fontSize: 11, padding: "2px 5px" };

export function TrainersPanel() {
  const { projectPath, pbsIndex } = usePbsEntityContext();
  const pokemonNames = pbsIndex.get("pokemon.txt") ?? [];
  const moveNames = pbsIndex.get("moves.txt") ?? [];
  const itemNames = pbsIndex.get("items.txt") ?? [];

  const abilityNames = pbsIndex.get("abilities.txt") ?? [];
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
    trainersEditor.add({ id, trainerType: typeId, name, version: 0, loseText: "...", items: [], team: [{ species: "", level: 5, moves: [] }] });
    setSelectedTrainerId(id);
    setSelectedTypeId(null);
  };

  const removeType = async (type: TrainerTypeEntry) => {
    const users = trainersEditor.items.filter((t) => t.trainerType === type.id).length;
    const warning = users ? ` ${users} trainer${users === 1 ? " uses" : "s use"} it, and the game won't compile until they are changed.` : "";
    if (await confirmEditor(`Delete ${type.name}?${warning}`)) typesEditor.remove(type.id);
  };

  const updateTrainerTeam = (poke: TrainerPokemon, idx: number, patch: Partial<TrainerPokemon>) => {
    if (!selectedTrainer) return;
    const team = [...selectedTrainer.team];
    team[idx] = { ...poke, ...patch };
    trainersEditor.update(selectedTrainer.id, { team });
  };

  const removeTeamMember = (idx: number) => {
    if (!selectedTrainer) return;
    const team = selectedTrainer.team.filter((_, i) => i !== idx);
    trainersEditor.update(selectedTrainer.id, { team });
  };

  const addTeamMember = () => {
    if (!selectedTrainer) return;
    const team = [...selectedTrainer.team, { species: "", level: 5, moves: [] }];
    trainersEditor.update(selectedTrainer.id, { team });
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
        {/* Trainer Type detail */}
        {selectedType && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 480 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
              <TrainerTypeSprite projectPath={projectPath} id={selectedType.id} />
              <span style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)" }}>{selectedType.name}</span>
            </div>

            <div style={{ display: "flex", gap: 12 }}>
              <RecordIdField kind="trainerType" id={selectedType.id} taken={typesEditor.items.map(getTypeId)}
                onChange={(id) => { typesEditor.update(selectedType.id, { id }); setSelectedTypeId(id); }} />
              <Field label="Name">
                <input value={selectedType.name} onChange={(e) => typesEditor.update(selectedType.id, { name: e.target.value })} style={inp} />
              </Field>
            </div>
            <div style={{ display: "flex", gap: 12 }}>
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
                  <div style={{ display: "flex", gap: 6 }}>
                    <input value={selectedType[key] ?? ""} onChange={(e) => typesEditor.update(selectedType.id, { [key]: e.target.value || undefined })} style={{ ...inp, flex: 1 }} />
                    {selectedType[key] && (
                      <button
                        onClick={() => previewAudioSafe(projectPath, "BGM", selectedType[key]!, 0.8)}
                        style={{ padding: "4px 8px", fontSize: 11, background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}
                      >▶</button>
                    )}
                  </div>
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

            {/* Team cards */}
            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text)", marginBottom: 8 }}>
                Team ({selectedTrainer.team.length}/6)
              </div>
              <div className="pbs-team" style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8 }}>
                {selectedTrainer.team.map((poke, i) => (
                  <PokemonCard
                    key={i}
                    poke={poke}
                    idx={i}
                    pokemonNames={pokemonNames}
                    moveNames={moveNames}
                    itemNames={itemNames}
                    abilityNames={abilityNames}
                    onChange={(patch) => updateTrainerTeam(poke, i, patch)}
                    onRemove={() => removeTeamMember(i)}
                  />
                ))}
                {selectedTrainer.team.length < 6 && (
                  <button className="pbs-team-add" aria-label="Add Pokémon" onClick={addTeamMember} style={{
                    minWidth: 80, border: "2px dashed var(--color-surface0)", borderRadius: 6,
                    background: "transparent", color: "var(--color-overlay0)", cursor: "pointer", fontSize: 24,
                  }}>+</button>
                )}
              </div>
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
