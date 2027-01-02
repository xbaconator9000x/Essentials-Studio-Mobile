import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useStep } from "../../hooks/useStep";
import { cleanName, type Asset } from "../../services/assets";
import type { Pixels } from "../../services/pokemonArt";
import { readGraphic } from "../../services/workshop/files";
import { DIRECTIONS } from "../../services/workshop/kinds";
import { dye, mix, NO_FIT, readPerson, shadesOf, type Fit, type Person } from "../../services/workshop/mix";
import { fromFile } from "../../services/workshop/picture";
import { fromHex, hex } from "../../services/workshop/pixels";
import { BottomSheet } from "../shared/BottomSheet";
import { CharacterFrame } from "../shared/CharacterFrame";
import { Moving } from "./PreviewSheet";

type Part = "head" | "body";
interface Chosen { path: string; file: Pixels; half: Pixels | null }
const FRAMES = { across: 4, down: 4 };
/** Not standing on their own feet. */
const RIDING = /(bike|surf|fish|dive|swim|tuber|offset)/i;
const PEOPLE = /^(trainer|npc|boy|girl|hero|player|person|clerk|nurse|villager)/i;
const DYES = [0x3a3a46, 0xe8e8f0, 0x8a5a34, 0xf0c848, 0xe07838, 0xd03c40, 0xe878a8, 0x8850b8, 0x3868c8, 0x40a8c8, 0x389848, 0x88b040, 0xf4c8a0, 0xa06848];
const stemOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");

const isPerson = (path: string) => PEOPLE.test(stemOf(path)) && !RIDING.test(stemOf(path));

/** A new walking sprite from the head of one character and the body of another. */
export function MakePerson({ projectPath, assets, onMake, onClose }: {
  projectPath: string; assets: readonly Asset[]; onMake: (path: string, image: Pixels, scale: number) => void; onClose: () => void;
}) {
  const sheets = useMemo(() => {
    const all = assets.filter(({ path }) => /^Graphics\/Characters\/[^/]+$/.test(path)).map(({ path }) => path.replace("Graphics/", ""));
    return { people: all.filter(isPerson), others: all.filter((path) => !isPerson(path)) };
  }, [assets]);
  const [chosen, setChosen] = useState<Record<Part, Chosen | null>>({ head: null, body: null });
  const [picking, setPicking] = useState<Part | null>(null);
  const [colouring, setColouring] = useState<number | null>(null);
  const [many, setMany] = useState(60);
  const [fitting, setFitting] = useState(false);
  const [fit, setFit] = useState<Fit>(NO_FIT);
  const [dyes, setDyes] = useState<Record<string, number>>({});
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const step = useStep(200);
  const read = useRef(new Map<string, Chosen | null>());
  const turn = useRef(0);
  useBackToClose(onClose, picking === null && colouring === null && !fitting);

  /** Null when it can't be taken apart. */
  const load = useCallback(async (path: string): Promise<Chosen | null> => {
    const known = read.current.get(path);
    if (known !== undefined) return known;
    const file = await readGraphic(projectPath, path).catch(() => null);
    const { image, scale } = file ? fromFile(file) : { image: null, scale: 1 };
    const made = file && image && readPerson(image) ? { path, file, half: scale === 2 ? image : null } : null;
    read.current.set(path, made);
    return made;
  }, [projectPath]);

  const shuffle = useCallback(async () => {
    const mine = ++turn.current, from = sheets.people.length > 1 ? sheets.people : [...sheets.people, ...sheets.others];
    setBusy(true);
    const any = async (not: string | null) => {
      for (let tries = 0; tries < 12 && from.length; tries++) {
        const path = from[Math.floor(Math.random() * from.length)];
        if (path === not && from.length > 1) continue;
        const found = await load(path);
        if (found) return found;
      }
      return null;
    };
    const head = await any(null), body = await any(head?.path ?? null);
    if (mine !== turn.current) return;
    setBusy(false);
    if (!head) { setProblem("There are no walking sprites in this game to make one from."); return; }
    setProblem(null); setDyes({}); setFit(NO_FIT);
    setChosen({ head, body: body ?? head });
  }, [sheets, load]);
  useEffect(() => {
    const first = setTimeout(() => void shuffle()), turns = turn;
    return () => { clearTimeout(first); turns.current++; };
  }, [shuffle]);

  const choose = async (part: Part, path: string) => {
    const mine = ++turn.current;
    setPicking(null);
    const found = await load(path);
    if (mine !== turn.current) return;
    setBusy(false);
    if (!found) { setProblem(`${stemOf(path)} can't be used. It needs four steps in each of four directions.`); return; }
    setProblem(null); setFit(NO_FIT); setDyes({});
    setChosen((now) => ({ ...now, [part]: found }));
  };

  const scale = chosen.head?.half && chosen.body?.half ? 2 : 1;
  const people = useMemo(() => {
    const { head, body } = chosen;
    if (!head || !body) return null;
    const person = ({ file, half }: Chosen): Person | null => readPerson(scale === 2 ? half! : file);
    const a = person(head), b = head.path === body.path ? a : person(body);
    return a && b && { head: a, body: b };
  }, [chosen, scale]);
  const shades = useMemo(() => people ? shadesOf(mix(people.head, people.body, fit)) : [], [people, fit]);
  const keyOf = (index: number) => `${shades[index].part}:${shades[index].colours.at(-1)}`;
  const image = useMemo(() => {
    if (!people) return null;
    const swaps = { head: new Map<number, number>(), body: new Map<number, number>() };
    for (const { part, colours } of shades) {
      const wanted = dyes[`${part}:${colours.at(-1)}`];
      if (wanted !== undefined) for (const [from, to] of dye(colours, wanted)) swaps[part].set(from, to);
    }
    return mix(people.head, people.body, fit, swaps).image;
  }, [people, fit, shades, dyes]);
  const show = (index: number) => {
    const { colours } = shades[index], middle = colours[colours.length >> 1], wanted = dyes[keyOf(index)];
    return wanted === undefined ? middle : dye(colours, wanted).get(middle)!;
  };

  const called = cleanName(name.replace(/\.png$/i, ""));
  const taken = called !== "" && assets.some(({ path }) => path.replace(/\.[^.]+$/, "").toLowerCase() === `graphics/characters/${called}`.toLowerCase());
  // Small sprites are shown at twice their size. Four of them have to fit across a phone.
  const big = image ? Math.max(1, Math.min(4, Math.floor(72 / (image.width / 4)))) : 1;
  const part = (which: Part, label: string) => (
    <button type="button" aria-label={`Choose the ${which}, now ${chosen[which] ? stemOf(chosen[which].path) : "none"}`} onClick={() => setPicking(which)}>
      <span className="workshop-file-picture">{chosen[which] && <CharacterFrame projectPath={projectPath} name={stemOf(chosen[which].path)} size={48} />}</span>
      <span><small>{label}</small><strong>{chosen[which] ? stemOf(chosen[which].path) : "Choose"}</strong></span>
    </button>
  );
  const slide = (key: keyof Fit, label: string) => (
    <label className="workshop-slide"><span>{label}</span><input type="range" min={-4} max={4} value={fit[key]} onChange={(event) => setFit({ ...fit, [key]: Number(event.target.value) })} /><output>{fit[key]}</output></label>
  );
  return (
    <>
      <header>
        <button type="button" className="workshop-close" aria-label="Back to the sprite workshop" onClick={onClose}>‹</button>
        <h2>Make a character</h2>
        <button type="button" className="is-plain" disabled={busy} onClick={() => void shuffle()}>Shuffle</button>
      </header>
      <div className="workshop-home workshop-person">
        <div className="workshop-person-walk" aria-label="The new character, walking" role="img">
          {image && DIRECTIONS.map((direction, row) => <Moving key={direction} image={image} frames={FRAMES} row={row} step={step} scale={big} />)}
          {!image && <span>{busy ? "Looking…" : ""}</span>}
        </div>
        {problem && <p className="workshop-message is-problem" role="alert">{problem}</p>}
        <div className="workshop-person-parts">{part("head", "Head from")}{part("body", "Body from")}</div>
        {shades.length > 0 && <>
          {(["head", "body"] as const).map((which) => shades.some((one) => one.part === which) && <div key={which}>
            <h3>{which === "head" ? "Colours on the head" : "Colours on the body"}</h3>
            <div className="workshop-person-colours">
              {shades.map((one, index) => one.part === which && <button key={keyOf(index)} type="button" aria-label={`Change ${hex(show(index))} on the ${which}`} style={{ background: hex(show(index)) }} onClick={() => setColouring(index)} />)}
            </div>
          </div>)}
        </>}
        <label className="workshop-field"><span>Name</span>
          <input type="text" value={name} autoCorrect="off" spellCheck={false} placeholder="NPC shopkeeper" onChange={(event) => setName(event.target.value)} /></label>
        {taken && <p className="workshop-message is-problem" role="alert">There is already a character called {called}.</p>}
        <div className="workshop-person-end">
          <button type="button" className="workshop-wide" disabled={!image} onClick={() => setFitting(true)}>Adjust the fit</button>
          <button type="button" className="workshop-wide is-main" disabled={!image || !called || taken} onClick={() => onMake(`Characters/${called}.png`, image!, scale)}>Open it to save</button>
        </div>
      </div>
      {picking && (
        <BottomSheet title={picking === "head" ? "Whose head?" : "Whose body?"} onClose={() => setPicking(null)}>
          <div className="workshop-files">{[...sheets.people, ...sheets.others].slice(0, many).map((path) => (
            <button key={path} type="button" aria-pressed={chosen[picking]?.path === path} onClick={() => void choose(picking, path)}>
              <span className="workshop-file-picture"><CharacterFrame projectPath={projectPath} name={stemOf(path)} size={64} /></span><span>{stemOf(path)}</span>
            </button>))}</div>
          {sheets.people.length + sheets.others.length > many && <button type="button" className="workshop-more" onClick={() => setMany(many + 120)}>Show more</button>}
        </BottomSheet>
      )}
      {fitting && (
        <BottomSheet title="Adjust the fit" plain onClose={() => setFitting(false)}>
          {slide("down", "Head up or down")}{slide("across", "Head left or right")}{slide("head", "Cut the head")}{slide("body", "Cut the body")}
          <button type="button" className="workshop-wide" onClick={() => setFit(NO_FIT)}>Put it back</button>
        </BottomSheet>
      )}
      {colouring !== null && shades[colouring] && (
        <BottomSheet title="Choose a colour" plain onClose={() => setColouring(null)}>
          <div className="workshop-person-colours">
            {DYES.map((one) => <button key={one} type="button" aria-label={`Use ${hex(one)}`} aria-pressed={dyes[keyOf(colouring)] === one} style={{ background: hex(one) }} onClick={() => setDyes({ ...dyes, [keyOf(colouring)]: one })} />)}
          </div>
          <label className="workshop-slide"><span>Any other colour</span><input type="color" value={hex(dyes[keyOf(colouring)] ?? show(colouring))} onChange={(event) => setDyes({ ...dyes, [keyOf(colouring)]: fromHex(event.target.value)! })} /></label>
          <button type="button" className="workshop-wide" onClick={() => { const rest = { ...dyes }; delete rest[keyOf(colouring)]; setDyes(rest); setColouring(null); }}>Put it back</button>
        </BottomSheet>
      )}
    </>
  );
}
