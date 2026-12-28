import { useCallback, useMemo, useRef, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { animationPath, coloursOf, freshAnimation, isFixed, recolourAnimation, valueOf, withValue, type AnimationDoc, type Particle } from "../../../services/battleAnimation";
import { loadAnimations, readEntry, saveAnimations, withDocs, type AnimationEntry } from "../../../services/battleAnimationFiles";
import { loadPbsKinds } from "../../../services/pbsFiles";
import { Row } from "../../EventMaker/fields";
import { CodeEditorPanel } from "../../ScriptEditor/CodeEditorPanel";
import { SearchSheet } from "../../shared/SearchSheet";
import { usePbsEntityContext } from "../PbsEntityContext";
import { EntityListPanel } from "../shared/EntityListPanel";
import { AnimationPreview } from "./AnimationPreview";
import { AnimationSounds } from "./AnimationSounds";
import { ParticleSheet } from "./ParticleSheet";
import { useAnimationFiles } from "./useAnimationFiles";
import "./Animations.css";

const getId = (entry: AnimationEntry) => entry.path;
const titleOf = (path: string) => path.replace(/\.txt$/, "").replace(/^(.*)\/([^/]+)$/, "$2 · $1");
const WHO: Record<AnimationDoc["kind"], string> = { Move: "For the move", OppMove: "For the move, when a foe uses it", Common: "Shared animation", OppCommon: "Shared animation, on the foe’s side" };

export function AnimationsPanel() {
  const { projectPath, pbsIndex } = usePbsEntityContext();
  const [old, setOld] = useState(false);
  const known = useRef<Map<string, string>>(new Map());
  const load = useCallback(async () => {
    const entries = await loadAnimations(projectPath);
    setOld(entries === null);
    known.current = new Map(entries?.map(({ path, text }) => [path, text]));
    return entries ?? [];
  }, [projectPath]);
  const save = useCallback(async (entries: AnimationEntry[]) => { known.current = await saveAnimations(projectPath, entries, known.current); }, [projectPath]);
  const { items, selectedId, selected, loading, error, select, update, add, remove } = useEntityEditor("pbs-animations", getId, load, save);
  const files = useAnimationFiles(projectPath);

  const [which, setWhich] = useState(0);
  const [asText, setAsText] = useState(false);
  const [part, setPart] = useState<number | null>(null);
  const [choosing, setChoosing] = useState<"move" | "copy" | null>(null);
  const choose = (path: string) => { setWhich(0); setAsText(false); setPart(null); select(path); };

  const doc = selected?.docs?.[Math.min(which, selected.docs.length - 1)] ?? null;
  const at = selected?.docs?.indexOf(doc!) ?? -1;
  const change = (next: AnimationDoc) => update(selected!.path, withDocs(selected!, selected!.docs!.map((one, i) => i === at ? next : one)));
  const changeParts = (particles: Particle[]) => change({ ...doc!, particles });
  const moves = useMemo(() => pbsIndex.get("moves.txt") ?? [], [pbsIndex]);
  const colours = useMemo(() => doc ? coloursOf(doc).slice(0, 12) : [], [doc]);
  // A colour box reports every shade on the way, and each has to replace the last.
  const [mixing, setMixing] = useState<{ from: string; doc: AnimationDoc } | null>(null);

  const pickMove = async (index: number) => {
    const id = moves[index];
    setChoosing(null);
    if (choosing === "move") change({ ...doc!, id });
    else {
      const [records] = await loadPbsKinds(projectPath, "moves").catch(() => [[]]);
      const title = records.find(({ header }) => header === id)?.fields.find(({ key }) => key === "Name")?.value ?? id;
      const folder = selected!.path.includes("/") ? selected!.path.replace(/\/[^/]+$/, "") : "";
      const path = animationPath(folder, title, new Set(items.map((entry) => entry.path)));
      add(withDocs({ path, text: selected!.text, docs: null }, [freshAnimation(doc!, id, title)]));
      setWhich(0);
      setPart(null);
    }
  };

  if (old) {
    return (
      <div className="animations-panel">
        <p>Battle animations as files came with Essentials v22, and this project is from before that. Its animations are in <strong>Data/PkmnAnimations.rxdata</strong>, which the animation editor in the game’s own Debug menu opens.</p>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel items={items} selectedId={selectedId} getId={getId} loading={loading} getLabel={(entry) => titleOf(entry.path)} onSelect={choose} onDelete={remove} />
      <div className="animations-panel">
        {error && <p role="alert" className="animations-error">{error}</p>}
        {!loading && !error && !items.length && <p>There are no animations in PBS/Animations yet.</p>}
        {selected && (
          <>
            <h3>{titleOf(selected.path)}</h3>
            {(selected.docs?.length ?? 0) > 1 && !asText && (
              <div className="animations-hits" role="group" aria-label="Animations in this file">
                {selected.docs!.map((one, i) => (
                  <button key={i} type="button" aria-pressed={i === at} onClick={() => { setWhich(i); setPart(null); }}>
                    {one.kind.startsWith("Opp") ? "Foe’s side" : `Hit ${one.version + 1}`}{one.kind.startsWith("Opp") && one.version ? `, hit ${one.version + 1}` : ""}</button>
                ))}
              </div>
            )}
            {doc && <AnimationPreview key={`${selected.path}/${at}`} doc={doc} />}
            {selected.problem && <p className="animation-note">{selected.problem}. It can be edited as text.</p>}
            {asText || !doc ? (
              <div className="animations-text">
                <CodeEditorPanel key={selected.path} loading={false} source={selected.text.replace(/\r\n/g, "\n")}
                  onSourceChange={(text) => {
                    const next = readEntry(selected.path, selected.text.includes("\r\n") ? text.replace(/\r?\n/g, "\r\n") : text);
                    update(selected.path, { ...next, problem: next.problem });
                  }} />
                {doc && <button type="button" onClick={() => setAsText(false)}>Back to its parts</button>}
              </div>
            ) : (
              <>
                <div className="animations-buttons">
                  <button type="button" className="is-main" onClick={() => setChoosing("copy")}>Copy for another move</button>
                  <button type="button" onClick={() => setAsText(true)}>Edit as text</button>
                </div>
                <Row label={WHO[doc.kind]}>
                  {/Move$/.test(doc.kind)
                    ? <button type="button" className="event-maker-choice" onClick={() => setChoosing("move")}><span>{doc.id}</span><span aria-hidden="true">▾</span></button>
                    : <span>{doc.id}</span>}
                </Row>
                <label className="animations-speed">
                  <span>Speed <small>{valueOf(doc.fields, "FPS") ?? "20"} frames a second{valueOf(doc.fields, "FPS") ? "" : ", as usual"}</small></span>
                  <input type="range" min={5} max={60} step={1} value={Number(valueOf(doc.fields, "FPS")) || 20}
                    onChange={(event) => change({ ...doc, fields: withValue(doc.fields, "FPS", event.target.value === "20" ? undefined : event.target.value) })} />
                </label>
                {colours.length > 0 && (
                  <Row label="Colours" hint="Tap one to change it everywhere in this animation.">
                    <div className="animations-colours">
                      {colours.map((colour, i) => (
                        <input key={i} type="color" aria-label={`Colour ${i + 1}`} value={`#${colour.toLowerCase()}`}
                          onFocus={() => setMixing({ from: colour, doc })} onBlur={() => setMixing(null)}
                          onChange={(event) => {
                            const start = mixing ?? { from: colour, doc };
                            if (!mixing) setMixing(start);
                            change(recolourAnimation(start.doc, start.from, event.target.value.slice(1).toUpperCase()));
                          }} />
                      ))}
                    </div>
                  </Row>
                )}
                <Row label="Parts">
                  <ul className="animations-parts">
                    {doc.particles.map((particle, i) => particle.name === "SE" ? null : (
                      <li key={i}>
                        <button type="button" onClick={() => setPart(i)}>
                          <strong>{particle.name}</strong>
                          <span>{isFixed(particle) ? `The Pokémon ${particle.name === "User" ? "using" : "hit by"} it` : (valueOf(particle.fields, "Graphic") ?? "No picture").replace(/^(USER|TARGET).*/, "A copy of the Pokémon")}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </Row>
                <AnimationSounds projectPath={projectPath} doc={doc} names={files.sounds} onChange={change} />
              </>
            )}
          </>
        )}
      </div>
      {doc && part !== null && doc.particles[part] && (
        <ParticleSheet projectPath={projectPath} particle={doc.particles[part]} fps={Number(valueOf(doc.fields, "FPS")) || 20} pictures={files.pictures} onClose={() => setPart(null)}
          onChange={(next) => changeParts(doc.particles.map((one, i) => i === part ? next : one))}
          onCopy={() => { changeParts([...doc.particles.slice(0, part + 1), { ...doc.particles[part], name: `${doc.particles[part].name} copy` }, ...doc.particles.slice(part + 1)]); setPart(part + 1); }}
          onRemove={() => { changeParts(doc.particles.filter((_, i) => i !== part)); setPart(null); }} />
      )}
      {doc && choosing && (
        <SearchSheet title={choosing === "copy" ? "Copy for which move?" : "For which move?"} items={moves.map((name, id) => ({ id, name }))} digits={0}
          value={moves.indexOf(doc.id)} onClose={() => setChoosing(null)} onPick={(index) => void pickMove(index)} />
      )}
    </div>
  );
}
