import { useEffect, useRef, useState } from "react";
import { PICTURE_FILES } from "../../services/assets";
import { fitTrainer, saveTrainerPictures, trainerPath, trainerPicture, type TrainerPictures, type TrainerSlot } from "../../services/newTrainer";
import { contents, readPixels, type Pixels } from "../../services/pokemonArt";
import { readGraphic } from "../../services/workshop/files";
import { ProjectGraphic } from "../shared/ProjectGraphic";
import { SpriteWorkshop } from "../SpriteWorkshop/SpriteWorkshop";
import "../PbsEntityEditor/panels/pokemon/PokemonPictures.css";
import "./TrainerPictures.css";

const SLOTS: readonly [TrainerSlot, string][] = [["battle", "In battle"], ["walking", "On the map"]];

/** How a kind of trainer looks in battle and on the map. */
export function TrainerPicturePair({ projectPath, id, pictures, onChange }: {
  projectPath: string;
  /** Whose pictures to show where none is chosen. */
  id: string | null;
  pictures: TrainerPictures;
  onChange: (pictures: TrainerPictures) => void;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<{ slot: TrainerSlot; image: Pixels | null } | null>(null);
  const choose = async (slot: TrainerSlot, file: File) => {
    setProblem(null);
    const url = URL.createObjectURL(file);
    try { onChange({ ...pictures, [slot]: trainerPicture(fitTrainer(slot, await readPixels(url))) }); }
    catch (cause) { setProblem((cause as Error).message); }
    finally { URL.revokeObjectURL(url); }
  };
  const draw = async (slot: TrainerSlot) => {
    setProblem(null);
    setDrawing({ slot, image: pictures[slot]?.pixels ?? (id ? await readGraphic(projectPath, trainerPath(slot, id)).catch(() => null) : null) });
  };
  return (
    <div className="pokemon-pictures trainer-pictures">
      <div className="pokemon-pictures-grid">
        {SLOTS.map(([slot, name]) => (
          <div key={slot} className={`pokemon-picture is-${slot}${pictures[slot] ? " is-chosen" : ""}`}>
            <label>
              <span className="pokemon-picture-frame">{pictures[slot] ? <img src={pictures[slot].url} alt="" /> : <ProjectGraphic projectPath={projectPath} path={id && trainerPath(slot, id)} fallback={<span aria-hidden="true">+</span>} />}</span>
              <span>{name}</span>
              <input type="file" accept={PICTURE_FILES} aria-label={`Choose the picture ${name.toLowerCase()}`} onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void choose(slot, file);
              }} />
            </label>
            <button type="button" aria-label={`Draw the picture ${name.toLowerCase()}`} onClick={() => void draw(slot)}>Draw</button>
          </div>
        ))}
      </div>
      {problem && <p role="alert">{problem}</p>}
      {drawing && <SpriteWorkshop projectPath={projectPath} start={trainerPath(drawing.slot, id ?? "new")} onSaved={() => {}} onClose={() => setDrawing(null)}
        taking={{ image: drawing.image, onUse: (image) => {
          setDrawing(null);
          if (contents(image)) onChange({ ...pictures, [drawing.slot]: trainerPicture(image) });
          else setProblem("There is nothing in that drawing yet.");
        } }} />}
    </div>
  );
}

/** The pictures of a kind already in the project, saved with a button of their own. */
export function SavedTrainerPictures({ projectPath, id }: { projectPath: string; id: string }) {
  const [pictures, setPictures] = useState<TrainerPictures>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const save = async () => {
    setBusy(true);
    try {
      await saveTrainerPictures(projectPath, id, pictures);
      if (alive.current) { setPictures({}); setNote({ text: "Saved into the game." }); }
    } catch (cause) {
      if (alive.current) setNote({ text: cause instanceof Error ? cause.message : String(cause), bad: true });
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  return (
    <div className="pokemon-pictures-tab">
      <TrainerPicturePair projectPath={projectPath} id={id} pictures={pictures} onChange={(next) => { setPictures(next); setNote(null); }} />
      {note && <p role={note.bad ? "alert" : "status"}>{note.text}</p>}
      {Object.keys(pictures).length > 0 && <div className="pokemon-pictures-buttons">
        <button type="button" disabled={busy} onClick={() => setPictures({})}>Undo</button>
        <button type="button" className="is-main" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save pictures"}</button></div>}
    </div>
  );
}
