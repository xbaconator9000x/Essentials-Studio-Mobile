import { useEffect, useLayoutEffect, useRef } from "react";
import type { PokemonEntry } from "../../../../types/pbsEntityTypes";
import { loadGraphic } from "../../../../services/projectGraphics";

export type Metrics = NonNullable<PokemonEntry["metrics"]>;

export const DEFAULT_METRICS: Metrics = { frontSpriteOffset: [0, 0], backSpriteOffset: [0, 0], shadowX: 0, shadowSize: 2 };

export function MetricsVisualEditor({
  pokemonId,
  projectPath,
  metrics,
  onChange,
}: {
  pokemonId: string;
  projectPath: string;
  metrics: Metrics;
  onChange: (m: Metrics) => void;
}) {
  const CANVAS_W = 220;
  const CANVAS_H = 180;
  const SHADOW_SIZES = ["XS", "S", "M", "L", "XL"];

  // Two canvases: front and back
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);

  // Load sprites into Image objects
  const frontImg = useRef<HTMLImageElement | null>(null);
  const backImg = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const imgs: HTMLImageElement[] = [];
    const loadSprite = async (path: string, ref: React.MutableRefObject<HTMLImageElement | null>, side: "front" | "back") => {
      ref.current = null;
      const src = await loadGraphic(projectPath, path).catch(() => null);
      if (cancelled) return;
      if (!src) { drawRef.current(side); return; }
      const img = new Image();
      imgs.push(img);
      img.onload = () => { if (!cancelled) { ref.current = img; drawRef.current(side); } };
      img.onerror = () => { if (!cancelled) drawRef.current(side); };
      img.src = src;
    };
    void loadSprite(`Pokemon/Front/${pokemonId}.png`, frontImg, "front");
    void loadSprite(`Pokemon/Back/${pokemonId}.png`, backImg, "back");
    return () => { cancelled = true; imgs.forEach((i) => { i.onload = null; i.onerror = null; }); };
  }, [pokemonId, projectPath]);

  const drawCanvas = (side: "front" | "back") => {
    const canvas = side === "front" ? frontRef.current : backRef.current;
    const img = side === "front" ? frontImg.current : backImg.current;
    const offset = side === "front" ? metrics.frontSpriteOffset : metrics.backSpriteOffset;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    // Background grid
    ctx.fillStyle = "#dce0e8";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.strokeStyle = "#bcc0cc";
    ctx.lineWidth = 0.5;
    for (let x = 0; x < CANVAS_W; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, CANVAS_H); ctx.stroke(); }
    for (let y = 0; y < CANVAS_H; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(CANVAS_W, y); ctx.stroke(); }

    // Baseline: horizontal center guide
    const baseX = CANVAS_W / 2;
    const baseY = CANVAS_H - 20;
    ctx.strokeStyle = "#8c8fa1";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(CANVAS_W, baseY); ctx.stroke();
    ctx.setLineDash([]);

    // Shadow ellipse
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    const shadowW = [8, 14, 20, 28, 36][metrics.shadowSize ?? 2] ?? 20;
    ctx.ellipse(baseX + (metrics.shadowX ?? 0), baseY + 4, shadowW, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sprite
    if (img) {
      const sx = baseX - img.width / 2 + offset[0];
      const sy = baseY - img.height + offset[1];
      ctx.drawImage(img, sx, sy);
    } else {
      ctx.fillStyle = "#bcc0cc";
      ctx.font = "10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("no sprite", baseX, baseY - 30);
    }

    // Cross-hair at base point
    ctx.strokeStyle = "#d20f39";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(baseX - 6, baseY); ctx.lineTo(baseX + 6, baseY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(baseX, baseY - 6); ctx.lineTo(baseX, baseY + 6); ctx.stroke();
  };

  // Sprites arrive later than the offsets can change, so they draw with the newest ones.
  const drawRef = useRef(drawCanvas);
  useLayoutEffect(() => { drawRef.current = drawCanvas; });
  useEffect(() => { drawRef.current("front"); drawRef.current("back"); }, [metrics, pokemonId]);

  // Drag state
  const dragging = useRef<{ side: "front" | "back"; startX: number; startY: number; origOffset: [number, number] } | null>(null);

  const startDrag = (side: "front" | "back") => (e: React.PointerEvent<HTMLCanvasElement>) => {
    const orig = side === "front" ? metrics.frontSpriteOffset : metrics.backSpriteOffset;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = { side, startX: e.clientX, startY: e.clientY, origOffset: [orig[0], orig[1]] };
  };
  const drag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging.current) return;
    const { side, startX, startY, origOffset } = dragging.current;
    // The preview is stretched to fit, so turn screen distance back into sprite pixels.
    const scale = CANVAS_W / (e.currentTarget.getBoundingClientRect().width || CANVAS_W);
    const moved: [number, number] = [
      origOffset[0] + Math.round((e.clientX - startX) * scale), origOffset[1] + Math.round((e.clientY - startY) * scale),
    ];
    onChange({ ...metrics, [side === "front" ? "frontSpriteOffset" : "backSpriteOffset"]: moved });
  };
  const endDrag = () => { dragging.current = null; };

  const inp: React.CSSProperties = {
    width: 60, padding: "2px 4px", fontSize: 11,
    border: "1px solid var(--color-surface1)", borderRadius: 3,
    background: "var(--color-crust)", color: "var(--color-text)",
  };

  return (
    <div className="pbs-metrics">
      <div className="pbs-metrics-hint">
        Drag sprites to adjust display offset. The red crosshair marks the base point.
      </div>
      <div className="pbs-metrics-sides">
        {(["front", "back"] as const).map((side) => {
          const offset = side === "front" ? metrics.frontSpriteOffset : metrics.backSpriteOffset;
          const key = side === "front" ? "frontSpriteOffset" : "backSpriteOffset";
          return (
            <div key={side} className="pbs-metrics-side">
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--color-subtext0)", textTransform: "capitalize" }}>{side} Sprite</div>
              <canvas
                ref={side === "front" ? frontRef : backRef}
                width={CANVAS_W}
                height={CANVAS_H}
                style={{ border: "1px solid var(--color-surface1)", borderRadius: 4, cursor: "grab", display: "block", touchAction: "none", imageRendering: "pixelated" }}
                onPointerDown={startDrag(side)} onPointerMove={drag} onPointerUp={endDrag} onPointerCancel={endDrag}
              />
              <div style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11 }}>
                <span style={{ color: "var(--color-subtext0)", minWidth: 14 }}>X</span>
                <input type="number" aria-label={`${side} sprite X`} value={offset[0]} style={inp}
                  onChange={(e) => onChange({ ...metrics, [key]: [parseInt(e.target.value, 10) || 0, offset[1]] as [number,number] })} />
                <span style={{ color: "var(--color-subtext0)", minWidth: 14 }}>Y</span>
                <input type="number" aria-label={`${side} sprite Y`} value={offset[1]} style={inp}
                  onChange={(e) => onChange({ ...metrics, [key]: [offset[0], parseInt(e.target.value, 10) || 0] as [number,number] })} />
                <button style={{ padding: "1px 6px", background: "var(--color-surface0)", border: "1px solid var(--color-surface1)", borderRadius: 3, cursor: "pointer", color: "var(--color-text)" }}
                  onClick={() => onChange({ ...metrics, [key]: [0, 0] as [number,number] })}>Reset</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="pbs-metrics-shadow">
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: "var(--color-subtext0)" }}>Shadow X</label>
          <input type="number" aria-label="Shadow X" value={metrics.shadowX ?? 0} style={inp}
            onChange={(e) => onChange({ ...metrics, shadowX: parseInt(e.target.value, 10) || 0 })} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: "var(--color-subtext0)" }}>Shadow Size</label>
          <select aria-label="Shadow size" value={metrics.shadowSize ?? 2} style={{ ...inp, width: 80 }}
            onChange={(e) => onChange({ ...metrics, shadowSize: parseInt(e.target.value, 10) })}>
            {SHADOW_SIZES.map((s, i) => <option key={i} value={i}>{i} — {s}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}
