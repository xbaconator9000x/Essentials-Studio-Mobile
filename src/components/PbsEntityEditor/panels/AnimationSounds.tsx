import { useEffect, useState } from "react";
import { soundsOf, withSounds, type AnimationDoc, type AnimationSound } from "../../../services/battleAnimation";
import { previewAudio, stopAudio } from "../../../services/tauriApi";
import { Row } from "../../EventMaker/fields";
import { AssetSheet } from "../../shared/AssetSheet";

const CRY: Record<string, string> = { PlayUserCry: "The user’s cry", PlayTargetCry: "The target’s cry" };

export function AnimationSounds({ projectPath, doc, names, onChange }: { projectPath: string; doc: AnimationDoc; names: readonly string[]; onChange: (doc: AnimationDoc) => void }) {
  const sounds = soundsOf(doc);
  const [picking, setPicking] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => () => { stopAudio().catch(() => {}); }, []);
  const set = (index: number, patch: Partial<AnimationSound>) => onChange(withSounds(doc, sounds.map((sound, i) => i === index ? { ...sound, ...patch } : sound)));
  const play = (name: string) => previewAudio(projectPath, "se", `Anim/${name}`).then(() => setProblem(null), () => setProblem(`${name} is not in this project’s sounds.`));
  return (
    <Row label="Sounds">
      <ul className="animations-sounds">
        {sounds.map((sound, i) => (
          <li key={i}>
            <button type="button" className="is-name" disabled={sound.key !== "Play"} onClick={() => setPicking(i)}>{CRY[sound.key] ?? (sound.name || sound.key)}</button>
            {sound.key === "Play" && <button type="button" aria-label={`Play ${sound.name}`} onClick={() => void play(sound.name)}>▶</button>}
            <label><span>Frame</span><input type="number" inputMode="numeric" min={0} aria-label={`Frame for ${sound.name || CRY[sound.key]}`} value={sound.frame}
              onChange={(event) => set(i, { frame: Math.max(0, Math.round(Number(event.target.value)) || 0) })} /></label>
            <button type="button" aria-label={`Remove ${sound.name || CRY[sound.key]}`} onClick={() => onChange(withSounds(doc, sounds.filter((_, other) => other !== i)))}>×</button>
          </li>
        ))}
      </ul>
      {problem && <p role="alert" className="animation-note">{problem}</p>}
      <button type="button" className="event-maker-add" onClick={() => setPicking(sounds.length)}>+ Add a sound</button>
      {picking !== null && (
        <AssetSheet title="Sound" projectPath={projectPath} names={names} value={`Anim/${sounds[picking]?.name ?? ""}`} source={{ sound: "se" }} onClose={() => setPicking(null)}
          onPick={(path) => {
            const name = path.replace(/^Anim\//, "");
            if (picking < sounds.length) set(picking, { name });
            else onChange(withSounds(doc, [...sounds, { key: "Play", frame: 0, name, volume: 80, pitch: 100 }]));
            setPicking(null);
          }} />
      )}
    </Row>
  );
}
