import { useEffect, useRef, useState } from "react";
import type { WalkUi } from "../../services/walkTest/world";
import { ProjectGraphic } from "../shared/ProjectGraphic";

/** What an event is saying or asking. */
export function WalkTalk({ projectPath, ui, picked, onAnswer }: { projectPath: string; ui: WalkUi; picked: number; onAnswer: (answer: number) => void }) {
  const choices = useRef<HTMLDivElement>(null);
  useEffect(() => { choices.current?.children[picked]?.scrollIntoView?.({ block: "nearest" }); }, [picked]);
  const [number, setNumber] = useState(ui.kind === "number" ? String(ui.value) : "");
  if (ui.kind === "message") {
    return (
      <button type="button" className="walk-talk" aria-label={`${ui.text} (continue)`} onClick={() => onAnswer(0)}>
        {ui.picture && <ProjectGraphic projectPath={projectPath} path={`${ui.picture}.png`} className="walk-talk-picture" />}
        <span>{ui.text}</span><span className="walk-talk-more" aria-hidden="true">▼</span>
      </button>
    );
  }
  if (ui.kind === "number") {
    const most = 10 ** ui.digits - 1;
    const value = Math.max(0, Math.min(most, Math.floor(Number(number)) || 0));
    return (
      <form noValidate className="walk-talk" role="group" aria-label="Enter a number" onSubmit={(event) => { event.preventDefault(); onAnswer(value); }}>
        {ui.text && <span>{ui.text}</span>}
        <div className="walk-talk-number">
          <input type="number" inputMode="numeric" aria-label="Number" min={0} max={most} value={number} onChange={(event) => setNumber(event.target.value)} />
          <button type="submit">OK</button>
        </div>
      </form>
    );
  }
  return (
    <div className="walk-talk" role="group" aria-label={ui.text || "Choose"}>
      {ui.text && <span>{ui.text}</span>}
      <div ref={choices} className="walk-talk-choices">
        {ui.options.map((option, index) => <button key={index} type="button" className={index === picked ? "is-picked" : undefined} onClick={() => onAnswer(index)}>{option}</button>)}
        {ui.cancel === ui.options.length && <button type="button" className={picked === ui.options.length ? "walk-talk-cancel is-picked" : "walk-talk-cancel"} onClick={() => onAnswer(ui.options.length)}>Cancel</button>}
      </div>
    </div>
  );
}
