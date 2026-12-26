import { useEffect, useMemo, useRef, useState } from "react";
import { useStep } from "../../hooks/useStep";
import { listAssets } from "../../services/assets";
import { battlePositions, toPng, type Pixels } from "../../services/pokemonArt";
import { swapColours } from "../../services/workshop/colours";
import { DIRECTIONS, frameArea, type Frames, type Kind } from "../../services/workshop/kinds";
import { toFile } from "../../services/workshop/picture";
import { cut } from "../../services/workshop/pixels";
import { ProjectGraphic } from "../shared/ProjectGraphic";
import { BottomSheet } from "../shared/BottomSheet";

/** One frame at a time, at a whole number of times its size. */
export function Moving({ image, frames, row, step, scale }: { image: Pixels; frames: Frames; row: number; step: number; scale: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = image.width / frames.across, height = image.height / frames.down;
  const index = row * frames.across + step % frames.across;
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const piece = cut(image, frameArea(index, frames, image.width, image.height));
    context.putImageData(new ImageData(new Uint8ClampedArray(piece.data), width, height), 0, 0);
  }, [image, frames, index, width, height]);
  return <canvas ref={canvas} className="workshop-pixels" width={width} height={height} style={{ width: width * scale, height: height * scale }} aria-hidden="true" />;
}

/** The drawing where the game shows it. */
export function PreviewSheet({ projectPath, path, kind, frames, image, scale, shiny, onClose }: {
  projectPath: string; path: string; kind: Kind; frames: Frames; image: Pixels; scale: number;
  shiny: ReadonlyMap<number, number> | null; onClose: () => void;
}) {
  const [showShiny, setShowShiny] = useState(false);
  const [slow, setSlow] = useState(false);
  const step = useStep(kind.id === "icon" ? 250 : slow ? 320 : 150);
  const shown = useMemo(() => showShiny && shiny ? swapColours(image, shiny) : image, [image, shiny, showShiny]);
  const walking = frames.down === 4 && frames.across === 4;
  const battle = kind.id === "front" || kind.id === "back" || kind.id === "trainer";
  return (
    <BottomSheet title="Preview" onClose={onClose}>
      {battle ? <Battle projectPath={projectPath} path={path} kind={kind} image={shown} scale={scale} />
        : kind.id === "icon" ? (
          <div className="workshop-party">{[0, 1].map((dark) => <div key={dark} className={dark ? "is-dark" : ""}><Moving image={shown} frames={frames} row={0} step={step} scale={scale} /><span>{path.replace(/^.*\/|\.[^.]+$/g, "")}<small>Lv. 5</small></span></div>)}</div>
        ) : walking ? (
          <div className="workshop-walk">{DIRECTIONS.map((name, row) => <figure key={name}><Moving image={shown} frames={frames} row={row} step={step} scale={image.width * scale > 256 ? scale / 2 : scale} /><figcaption>{name}</figcaption></figure>)}</div>
        ) : kind.id === "item" ? (
          <div className="workshop-party">{[0, 1].map((dark) => <div key={dark} className={dark ? "is-dark" : ""}><Moving image={shown} frames={frames} row={0} step={0} scale={scale} /></div>)}</div>
        ) : frames.across > 1 ? <div className="workshop-walk"><Moving image={shown} frames={frames} row={0} step={Math.floor(step / 2)} scale={scale} /></div>
        : <Whole image={shown} scale={scale} />}
      {(shiny || walking) && <div className="workshop-options">
        {shiny && <button type="button" aria-pressed={showShiny} onClick={() => setShowShiny(!showShiny)}>Shiny</button>}
        {walking && <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slowly</button>}
      </div>}
      <p className="workshop-about">{battle ? "A single battle, on a screen of 512 by 384. A Pokémon’s own position can still be changed under Game data." : kind.id === "tileset" ? "How it is on the page. Paint with it on a map to see it at work." : "At the size the game shows it."}</p>
    </BottomSheet>
  );
}

function Whole({ image, scale }: { image: Pixels; scale: number }) {
  const url = useMemo(() => toPng(toFile(image, scale)), [image, scale]);
  return <div className="workshop-plain"><img src={url} alt="" /></div>;
}

const WIDE = 512, HIGH = 384;
/** Where Essentials stands everyone: the middle of the feet, before a Pokémon's own position is added. */
const PLACES = { front: [384, 176], back: [128, 304], trainer: [384, 182] } as const;

function Battle({ projectPath, path, kind, image, scale }: { projectPath: string; path: string; kind: Kind; image: Pixels; scale: number }) {
  const [backs, setBacks] = useState<string[]>([]);
  const [which, setWhich] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    listAssets(projectPath).then((assets) => { if (current) setBacks(assets.map((asset) => asset.path).filter((one) => /^Graphics\/Battlebacks\/.*_bg\.\w+$/i.test(one)).map((one) => one.replace("Graphics/", ""))); }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  const back = which ?? backs.find((one) => /field|grass/i.test(one)) ?? backs[0];
  const base = (side: number) => back ? back.replace(/_bg(\.\w+)$/i, `_base${side}$1`) : null;
  const file = useMemo(() => toFile(image, scale), [image, scale]);
  const url = useMemo(() => toPng(file), [file]);
  const place = PLACES[kind.id as keyof typeof PLACES];
  const lift = kind.id === "front" ? battlePositions(file, null).front : kind.id === "back" ? battlePositions(null, file).back : 0;
  const other = kind.id === "front" ? path.replace("/Front", "/Back") : kind.id === "back" ? path.replace("/Back", "/Front") : null;
  const at = (x: number, y: number) => ({ left: `${x / WIDE * 100}%`, bottom: `${(HIGH - y) / HIGH * 100}%`, transform: "translateX(-50%)" });
  const box = useRef<HTMLDivElement>(null);
  const [by, setBy] = useState(0.7);
  useEffect(() => {
    if (!box.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setBy(entry.contentRect.width / WIDE));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const size = (width: number) => ({ width: width * by });
  return (
    <>
      <div ref={box} className="workshop-battle" role="img" aria-label="In a battle">
        {back && <ProjectGraphic projectPath={projectPath} path={back} className="workshop-battle-back" style={{ width: "100%", height: "auto" }} />}
        {([0, 1] as const).map((side) => <div key={side} className="workshop-stand" style={side ? { left: "75%", top: `${176 / HIGH * 100}%`, transform: "translate(-50%, -50%)" } : at(128, 304)}>
          <ProjectGraphic projectPath={projectPath} path={base(side)} style={{ width: (side ? 256 : 512) * by, height: "auto" }} fallback={<span className="workshop-shadow" style={{ width: 190 * by, height: 40 * by }} />} /></div>)}
        {other && <div className="workshop-stand" style={kind.id === "front" ? at(128, 304) : at(384, 176)}><ProjectGraphic projectPath={projectPath} path={other} style={size(file.width)} /></div>}
        <img src={url} alt="" className="workshop-stand" style={{ ...at(place[0], place[1] + lift), ...size(file.width) }} />
      </div>
      {backs.length > 1 && <label className="workshop-field"><span>Background</span><select value={back} onChange={(event) => setWhich(event.target.value)}>
        {backs.map((one) => <option key={one} value={one}>{one.replace(/^Battlebacks\/|_bg\.\w+$/gi, "").replaceAll("_", " ")}</option>)}</select></label>}
    </>
  );
}
