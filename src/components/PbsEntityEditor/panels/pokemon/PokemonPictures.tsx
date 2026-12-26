import { useEffect, useRef, useState } from "react";
import { clearBackground, battleSprite, iconSheet, mirror, readPixels, recolour, SLOT_PATHS, toPng, type Pixels, type Slot } from "../../../../services/pokemonArt";
import { PICTURE_FILES, SOUND_FILES } from "../../../../services/assets";
import { noArt, saveArt, type Picked, type PokemonArt } from "../../../../services/pokemonArtFiles";
import { loadGraphic } from "../../../../services/projectGraphics";
import { ProjectGraphic } from "../../../shared/ProjectGraphic";
import "./PokemonPictures.css";

const SLOTS: readonly [Slot, string][] = [["front", "Front"], ["back", "Back"], ["frontShiny", "Shiny front"], ["backShiny", "Shiny back"], ["icon", "Icon"]];
const picked = (pixels: Pixels, made = false): Picked => ({ pixels, url: toPng(pixels), made });

/** What is still made for them follows the front and back. What they chose stays. */
function fillIn(pictures: PokemonArt["pictures"], hue: number, complete: boolean): PokemonArt["pictures"] {
  const next = { ...pictures };
  const make = (slot: Slot, from: Picked | undefined, how: (pixels: Pixels) => Pixels, start: boolean) => {
    if (from && (next[slot]?.made || (start && !next[slot]))) next[slot] = picked(how(from.pixels), true);
  };
  make("back", next.front, mirror, complete);
  make("frontShiny", next.front, (pixels) => recolour(pixels, hue), complete);
  make("backShiny", next.back, (pixels) => recolour(pixels, hue), complete);
  make("icon", next.front, (pixels) => iconSheet(pixels), complete);
  return next;
}

/** The five pictures and the cry. `complete` makes the ones not chosen from the front. */
export function PokemonPictures({ projectPath, id, art, complete, onChange }: {
  projectPath: string;
  /** Whose pictures to show where nothing is chosen yet. Null for a Pokémon that does not exist yet. */
  id: string | null;
  art: PokemonArt;
  complete: boolean;
  onChange: (art: PokemonArt) => void;
}) {
  const [hue, setHue] = useState(150);
  const [problem, setProblem] = useState<string | null>(null);
  const { pictures, cry } = art;
  const set = (next: PokemonArt["pictures"], turn = hue) => onChange({ ...art, pictures: fillIn(next, turn, complete) });

  const choose = async (slot: Slot, file: File) => {
    setProblem(null);
    const url = URL.createObjectURL(file);
    try {
      const drawn = await readPixels(url);
      set({ ...pictures, [slot]: picked(slot === "icon" ? iconSheet(drawn) : battleSprite(drawn)) });
    } catch (cause) {
      setProblem((cause as Error).message);
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  /** Pictures of the front that can be made without it being chosen anew. */
  const makeFrom = async (slot: Slot) => {
    setProblem(null);
    try {
      const source: Slot = slot === "backShiny" ? "back" : "front";
      const from = pictures[source]?.pixels ?? (id ? await readPixels(await loadGraphic(projectPath, `${SLOT_PATHS[source]}/${id}.png`)) : null);
      if (!from) return;
      const how = slot === "icon" ? iconSheet(clearBackground(from)) : slot === "back" ? mirror(from) : recolour(from, hue);
      set({ ...pictures, [slot]: picked(how, true) });
    } catch {
      setProblem("There is no picture to make it from yet.");
    }
  };
  const shinyMade = pictures.frontShiny?.made || pictures.backShiny?.made;

  return (
    <div className="pokemon-pictures">
      <div className="pokemon-pictures-grid">
        {SLOTS.map(([slot, name]) => {
          const chosen = pictures[slot];
          return (
            <div key={slot} className={`pokemon-picture is-${slot}${chosen ? " is-chosen" : ""}`}>
              <label>
                <span className="pokemon-picture-frame">
                  {chosen ? slot === "icon" ? <IconPreview url={chosen.url} /> : <img src={chosen.url} alt="" />
                    : <ProjectGraphic projectPath={projectPath} path={id && `${SLOT_PATHS[slot]}/${id}.png`} fallback={<span aria-hidden="true">+</span>} />}
                </span>
                <span>{name}</span>
                <input type="file" accept={PICTURE_FILES} aria-label={`Choose the ${name.toLowerCase()} picture`} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void choose(slot, file);
                }} />
              </label>
              {chosen?.made ? <small>Made for you</small>
                : id && !chosen && slot !== "front" && !complete ? <button type="button" onClick={() => void makeFrom(slot)}>Remake</button> : null}
            </div>
          );
        })}
        <div className={`pokemon-picture${cry ? " is-chosen" : ""}`}>
          <label>
            <span className="pokemon-picture-frame"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9zM16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" /></svg></span>
            <span>{cry ? cry.name : "Cry"}</span>
            <input type="file" accept={SOUND_FILES} aria-label="Choose the cry" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) onChange({ ...art, cry: { name: file.name, file } });
            }} />
          </label>
        </div>
      </div>
      {shinyMade && (
        <label className="pokemon-pictures-hue"><span>Shiny colours</span>
          <input type="range" min={10} max={350} step={5} value={hue} onChange={(event) => { const next = Number(event.target.value); setHue(next); set(pictures, next); }} /></label>
      )}
      {problem && <p role="alert">{problem}</p>}
    </div>
  );
}

/** Steps through the icon as the party screen does. */
function IconPreview({ url }: { url: string }) {
  return <span className="pokemon-picture-icon" style={{ backgroundImage: `url(${url})` }} />;
}

/** The pictures of a Pokémon already in the project, saved with a button of their own. */
export function PicturesTab({ projectPath, id, onSaved }: { projectPath: string; id: string; onSaved: (pictures: PokemonArt["pictures"]) => void }) {
  const [art, setArt] = useState(noArt);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const many = Object.keys(art.pictures).length + (art.cry ? 1 : 0);
  return (
    <div className="pokemon-pictures-tab">
      <p>Choose any picture. A plain background is taken away, and it is sized to fit.</p>
      <PokemonPictures projectPath={projectPath} id={id} art={art} complete={false} onChange={(next) => { setArt(next); setNote(null); }} />
      {note && <p role={note.bad ? "alert" : "status"}>{note.text}</p>}
      {many > 0 && (
        <div className="pokemon-pictures-buttons">
          <button type="button" disabled={busy} onClick={() => setArt(noArt)}>Undo</button>
          <button type="button" className="is-main" disabled={busy} onClick={() => {
            setBusy(true);
            saveArt(projectPath, id, art).then(() => {
              if (!alive.current) return;
              onSaved(art.pictures);
              setArt(noArt);
              setNote({ text: "Saved into the game." });
            }, (cause) => { if (alive.current) setNote({ text: String(cause instanceof Error ? cause.message : cause), bad: true }); }).finally(() => { if (alive.current) setBusy(false); });
          }}>{busy ? "Saving…" : `Save ${many === 1 ? "it" : `all ${many}`}`}</button>
        </div>
      )}
    </div>
  );
}
