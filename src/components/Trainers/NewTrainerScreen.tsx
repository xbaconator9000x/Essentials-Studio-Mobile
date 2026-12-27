import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { idFrom } from "../../services/newPokemon";
import { nextTeam, saveNewTrainer, trainerPath, trainerPicture, trainerProblem, type NewKind, type NewTrainer, type TrainerPictures } from "../../services/newTrainer";
import { loadTrainers } from "../../services/pbsUnified";
import { readGraphic } from "../../services/workshop/files";
import type { TrainerEntry, TrainerTypeEntry } from "../../types/pbsEntityTypes";
import { Choice, Options, Row, Words } from "../EventMaker/fields";
import { AssetPicker } from "../shared/AssetPicker";
import { ProjectGraphic } from "../shared/ProjectGraphic";
import { SearchSheet } from "../shared/SearchSheet";
import { TeamBuilder } from "./TeamBuilder";
import { TrainerPicturePair } from "./TrainerPictures";
import { useBattleData } from "./useBattleData";
import "../EventMaker/EventMaker.css";
import "../PbsEntityEditor/NewPokemonScreen.css";

const empty: NewTrainer = { name: "", type: "", made: null, loseText: "", team: [] };
const newKind: NewKind = { id: "", name: "", gender: "Male", baseMoney: 30, base: "" };

/** Somebody to battle, in one go: who they are, how they look and what they send out. */
export function NewTrainerScreen({ projectPath, onDone, onClose }: { projectPath: string; onDone: (id: string) => void; onClose: () => void }) {
  const [trainer, setTrainer] = useState(empty);
  const [pictures, setPictures] = useState<TrainerPictures>({});
  const [ownId, setOwnId] = useState(false);
  const [there, setThere] = useState<{ trainers: TrainerEntry[]; trainerTypes: TrainerTypeEntry[] } | null>(null);
  const [picking, setPicking] = useState<"type" | "base" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const data = useBattleData(projectPath);
  useEffect(() => { loadTrainers(projectPath).then(setThere, (cause) => setProblem(cause instanceof Error ? cause.message : String(cause))); }, [projectPath]);

  const { made } = trainer;
  const types = useMemo(() => there?.trainerTypes ?? [], [there]);
  const kind = types.find(({ id }) => id === trainer.type);
  const change = (part: Partial<NewTrainer>) => { setProblem(null); setTrainer((before) => ({ ...before, ...part })); };
  const changeKind = (part: Partial<NewKind>) => { setProblem(null); setTrainer((before) => ({ ...before, made: before.made && { ...before.made, ...part } })); };
  const close = async () => {
    if (busy) return;
    if ((trainer.name || trainer.team.length || Object.keys(pictures).length) && !await confirmEditor("Leave without adding this trainer?")) return;
    onClose();
  };
  useBackToClose(() => void close(), true);

  /** A new kind can begin as a copy of another, looks and all. */
  const startFrom = async (type: TrainerTypeEntry) => {
    changeKind({ base: type.id, gender: type.gender, baseMoney: type.baseMoney, skillLevel: type.skillLevel, battleBGM: type.battleBGM });
    const [battle, walking] = await Promise.all((["battle", "walking"] as const).map((slot) => readGraphic(projectPath, trainerPath(slot, type.id)).then(trainerPicture, () => undefined)));
    setPictures((before) => ({ battle: before.battle ?? battle, walking: before.walking ?? walking }));
  };
  const wrong = !there ? "Looking…" : trainerProblem(trainer, types, data) ?? (made && !pictures.battle ? "Choose or draw how they look in battle" : null);
  const version = there && !made && kind && trainer.name.trim() ? nextTeam(there.trainers, kind.id, trainer.name) : 0;
  const add = async () => {
    setBusy(true);
    setProblem(null);
    try { onDone(await saveNewTrainer(projectPath, trainer, pictures)); }
    catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); setBusy(false); }
  };
  const shared = new Set(types.map(({ name }) => name).filter((name, index, all) => all.indexOf(name) !== index));
  const nameOf = (type: TrainerTypeEntry) => shared.has(type.name) ? `${type.name} (${type.id})` : type.name;

  return createPortal(
    <div className="event-maker new-pokemon" role="dialog" aria-modal="true" aria-label="New trainer">
      <header><button type="button" aria-label="Close new trainer" disabled={busy} onClick={() => void close()}>×</button><div><h2>New trainer</h2></div></header>
      <div className="event-maker-body">
        <label className="event-maker-row"><span className="event-maker-label">Name</span><input type="text" value={trainer.name} placeholder="Liam" onChange={(event) => change({ name: event.target.value })} />
          {version > 0 && <small>There is already a {kind!.name} {trainer.name.trim()}, so this is their team number {version}, for a rematch.</small>}</label>
        <Row label="What kind">
          <Options label="What kind" value={made ? 1 : 0} options={[[0, "Existing kind"], [1, "New kind"]]} onChange={(on) => { change({ made: on ? made ?? newKind : null }); if (!on) setPictures({}); }} />
          {!made && <div className="new-trainer-kind"><Choice value={kind ? nameOf(kind) : ""} empty="Choose a kind of trainer" onClick={() => setPicking("type")} />{kind && <ProjectGraphic projectPath={projectPath} path={trainerPath("battle", kind.id)} size={96} />}</div>}
        </Row>
        {made && <>
          <label className="event-maker-row"><span className="event-maker-label">Kind’s name</span><input type="text" value={made.name} placeholder="Beekeeper" onChange={(event) => changeKind({ name: event.target.value, ...(ownId ? {} : { id: idFrom(event.target.value) }) })} />
            <small>Goes before their name, as in “{made.name.trim() || "Beekeeper"} {trainer.name.trim() || "Liam"}”.</small></label>
          <label className="event-maker-row"><span className="event-maker-label">Kind’s ID</span><input type="text" value={made.id} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(event) => { setOwnId(true); changeKind({ id: event.target.value.trim() }); }} /></label>
          <Row label="Start from" hint="Its looks, prize money and music, to change as you like."><Choice value={(() => { const base = types.find(({ id }) => id === made.base); return base ? nameOf(base) : ""; })()} empty="Nothing" onClick={() => setPicking("base")} /></Row>
          <Row label="Pictures" hint="The one on the map has four steps across and four directions down."><TrainerPicturePair projectPath={projectPath} id={null} pictures={pictures} onChange={setPictures} /></Row>
          <Row label="Gender"><Options label="Gender" value={made.gender} options={[["Male", "Male"], ["Female", "Female"], ["Unknown", "Neither"]]} onChange={(gender) => changeKind({ gender })} /></Row>
          <div className="new-pokemon-types">
            <label className="event-maker-row"><span className="event-maker-label">Prize money</span><input type="number" inputMode="numeric" min={0} max={9999} value={made.baseMoney} onChange={(event) => changeKind({ baseMoney: Math.max(0, Math.floor(Number(event.target.value)) || 0) })} /><small>Times their highest level.</small></label>
            <label className="event-maker-row"><span className="event-maker-label">Plays</span><select value={made.skillLevel ?? ""} onChange={(event) => changeKind({ skillLevel: event.target.value ? Number(event.target.value) : undefined })}>
              <option value="">By prize money</option><option value="1">Without thinking</option><option value="32">Fairly well</option><option value="48">Well</option><option value="100">Expertly</option>
              {made.skillLevel !== undefined && ![1, 32, 48, 100].includes(made.skillLevel) && <option value={made.skillLevel}>Skill {made.skillLevel}</option>}</select></label>
          </div>
          <Row label="Battle music"><AssetPicker projectPath={projectPath} assetType="BGM" label="Battle music" value={made.battleBGM ?? ""} onChange={(name) => changeKind({ battleBGM: name || undefined })} /></Row>
        </>}
        <Row label="Team"><TeamBuilder projectPath={projectPath} data={data} team={trainer.team} baseMoney={made ? made.baseMoney : kind?.baseMoney} onChange={(team) => change({ team })} /></Row>
        <Words label="Says on losing" optional value={trainer.loseText} onChange={(loseText) => change({ loseText: loseText.replace(/\n/g, " ") })} />
      </div>
      <footer>
        {(problem || (wrong && trainer.name)) && <p role={problem ? "alert" : "status"}>{problem ?? wrong}</p>}
        <button type="button" className="is-main" disabled={busy || wrong !== null} onClick={() => void add()}>{busy ? "Adding…" : "Add to the game"}</button>
      </footer>
      {picking && <SearchSheet title="Choose a kind of trainer" items={types.map((type, id) => ({ id, name: nameOf(type) }))} value={-1} digits={0} onClose={() => setPicking(null)} onPick={(index) => {
        if (picking === "type") change({ type: types[index].id }); else void startFrom(types[index]);
        setPicking(null);
      }} />}
    </div>, document.body);
}
