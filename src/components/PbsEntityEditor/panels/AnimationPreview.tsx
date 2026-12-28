import { useEffect, useMemo, useRef, useState } from "react";
import { usePbsEntityContext } from "../PbsEntityContext";
import { valueOf, type AnimationDoc } from "../../../services/battleAnimation";
import { AnimationPlayer } from "../../../services/battleAnimationPlayer";
import { loadGraphic } from "../../../services/projectGraphics";
import { drawAnimation, SCREEN, type Pictures } from "./drawAnimation";

const open = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

/** Plays an animation as a battle would, and can be stopped at any moment of it. */
export function AnimationPreview({ doc }: { doc: AnimationDoc }) {
  const { projectPath, pbsIndex } = usePbsEntityContext();
  const [foe, setFoe] = useState(doc.kind.startsWith("Opp"));
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [pictures, setPictures] = useState<Pictures>(new Map());
  const [missing, setMissing] = useState(0);
  const [sides, setSides] = useState<(HTMLImageElement | null)[]>([null, null]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const spare = useRef<HTMLCanvasElement | null>(null);
  const player = useMemo(() => new AnimationPlayer(doc, foe), [doc, foe]);
  const length = player.seconds;

  const wanted = [...new Set(doc.particles.map(({ fields }) => valueOf(fields, "Graphic") ?? "").filter((name) => name && !/^(USER|TARGET)/.test(name)))].sort().join("\n");
  useEffect(() => {
    let current = true;
    const names = wanted ? wanted.split("\n") : [];
    void Promise.all(names.map(async (name) => {
      const image = await loadGraphic(projectPath, `Battle animations/${name}.png`).then(open).catch(() => null);
      return [name, image] as const;
    })).then((loaded) => {
      if (!current) return;
      setPictures(new Map(loaded.filter((one): one is [string, HTMLImageElement] => one[1] !== null)));
      setMissing(loaded.filter(([, image]) => !image).length);
    });
    return () => { current = false; };
  }, [projectPath, wanted]);

  const species = pbsIndex.get("pokemon.txt");
  useEffect(() => {
    let current = true;
    const known = species?.includes("PIKACHU") ? "PIKACHU" : species?.[0];
    if (!known) return;
    void Promise.all(["Back", "Front"].map((view) => loadGraphic(projectPath, `Pokemon/${view}/${known}.png`).then(open).catch(() => null)))
      .then((loaded) => { if (current) setSides(loaded); });
    return () => { current = false; };
  }, [projectPath, species]);

  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    spare.current ??= document.createElement("canvas");
    if (context) drawAnimation(context, player.at(Math.min(now, length)), pictures, sides, foe ? 1 : 0, spare.current);
  }, [player, now, length, pictures, sides, foe]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0, before = performance.now();
    const step = (time: number) => {
      const passed = Math.min(0.1, (time - before) / 1000);
      before = time;
      // A short rest at the end, then round again.
      setNow((at) => at + passed > length + 0.4 ? 0 : at + passed);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, length]);

  const fps = Number(valueOf(doc.fields, "FPS")) || 20;
  return (
    <div className="animation-preview">
      <canvas ref={canvas} width={SCREEN[0]} height={SCREEN[1]} role="img" aria-label="Preview of the animation" />
      <div className="animation-controls">
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)}>{playing ? "❚❚" : "▶"}</button>
        <input type="range" aria-label="Frame" min={0} max={Math.max(1, Math.round(length * fps))} step={1} value={Math.min(Math.round(length * fps), Math.round(now * fps))}
          onChange={(event) => { setPlaying(false); setNow(Number(event.target.value) / fps); }} />
        <output>{Math.min(Math.round(length * fps), Math.round(now * fps))} / {Math.round(length * fps)}</output>
        <button type="button" aria-pressed={foe} onClick={() => setFoe(!foe)}>Foe uses it</button>
      </div>
      {missing > 0 && <p className="animation-note">{missing === 1 ? "One picture is" : `${missing} pictures are`} not in this project, so a glow stands in for {missing === 1 ? "it" : "them"}.</p>}
    </div>
  );
}
