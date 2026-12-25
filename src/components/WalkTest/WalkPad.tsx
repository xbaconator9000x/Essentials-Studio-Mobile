import { useRef, useState } from "react";
import type { Direction } from "../../services/walkTest/world";

interface Props {
  onDirection: (direction: Direction | 0) => void;
  onRun: (running: boolean) => void;
  onAct: () => void;
}

/** A direction pad and two buttons. A thumb can slide around the pad without lifting. */
export function WalkPad({ onDirection, onRun, onAct }: Props) {
  const pad = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<Direction | 0>(0);
  const [running, setRunning] = useState(false);

  const point = (next: Direction | 0) => { if (next !== direction) { setDirection(next); onDirection(next); } };
  const slide = (event: React.PointerEvent) => {
    const box = pad.current!.getBoundingClientRect();
    const x = event.clientX - box.left - box.width / 2, y = event.clientY - box.top - box.height / 2;
    // The middle is a rest, so a wobble there does not turn the player.
    if (Math.hypot(x, y) < box.width * 0.1) return;
    point(Math.abs(x) > Math.abs(y) ? (x < 0 ? 4 : 6) : y < 0 ? 8 : 2);
  };
  const run = (on: boolean) => { setRunning(on); onRun(on); };

  return (
    <div className="walk-pad">
      <div ref={pad} className="walk-pad-directions" data-direction={direction || undefined} role="group" aria-label="Direction pad"
        onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); slide(event); }}
        onPointerMove={(event) => { if (event.buttons) slide(event); }}
        onPointerUp={() => point(0)} onPointerCancel={() => point(0)} onLostPointerCapture={() => point(0)}
        onContextMenu={(event) => event.preventDefault()}>
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <path className="walk-pad-cross" d="M42 8h36a6 6 0 016 6v22h22a6 6 0 016 6v36a6 6 0 01-6 6H84v22a6 6 0 01-6 6H42a6 6 0 01-6-6V84H14a6 6 0 01-6-6V42a6 6 0 016-6h22V14a6 6 0 016-6z" />
          <path data-arrow="8" d="M60 16l10 13H50z" /><path data-arrow="2" d="M60 104l10-13H50z" />
          <path data-arrow="4" d="M16 60l13-10v20z" /><path data-arrow="6" d="M104 60L91 50v20z" />
        </svg>
      </div>
      <div className="walk-pad-buttons">
        <button type="button" aria-label="Hold to run" aria-pressed={running}
          onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); run(true); }}
          onPointerUp={() => run(false)} onPointerCancel={() => run(false)} onContextMenu={(event) => event.preventDefault()}>Run</button>
        <button type="button" aria-label="Talk or check" className="walk-pad-act" onClick={onAct}
          onContextMenu={(event) => event.preventDefault()}>A</button>
      </div>
    </div>
  );
}
