import type { ReactNode } from "react";
import type { PaintTool } from "../../types";
import "./MapPaintDock.css";

interface MapPaintDockProps {
  paintTool: PaintTool;
  onSelectTool: (tool: PaintTool) => void;
  onTogglePan: () => void;
  onUndo: () => void;
  onRedo: () => void;
  historyDisabled: boolean;
  paletteVisible: boolean;
  onTogglePalette: () => void;
  moreOpen: boolean;
  onToggleMore: () => void;
  zoom: number;
  onZoom: (zoom: number) => void;
  onFitMap?: () => void;
}

type IconProps = { children: ReactNode };

function Icon({ children }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const TOOL_ICONS: Record<string, ReactNode> = {
  pencil: <><path d="M4 20l1-4L16 5l3 3L8 19z" /><path d="M14 7l3 3" /></>,
  rectangle: <rect x="5" y="6" width="14" height="12" rx="1.5" />,
  bucket: <><path d="M5 12l7-7 7 7-7 7z" /><path d="M19 16c0 1.5-1 2.5-1 2.5s-1-1-1-2.5a1 1 0 012 0z" /></>,
  eraser: <><path d="M4 15l8-8 6 6-6 6H8z" /><path d="M12 19h8" /></>,
  pick: <><path d="M14 5l5 5-9 9H5v-5z" /><path d="M13 6l5 5" /></>,
  select: <rect x="5" y="5" width="14" height="14" strokeDasharray="3 3" />,
  pan: <><path d="M12 3v18M3 12h18" /><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></>,
};

const PRIMARY_TOOLS: { tool: PaintTool; label: string }[] = [
  { tool: "pencil", label: "Pen" },
  { tool: "bucket", label: "Fill" },
  { tool: "eraser", label: "Erase" },
  { tool: "pick", label: "Pick" },
];
const MORE_TOOLS: { tool: PaintTool; label: string }[] = [
  { tool: "rectangle", label: "Rect" },
  { tool: "select", label: "Sel" },
];

/**
 * Phone paint controls floating over the bottom of the map canvas. The tools,
 * history and tile palette used to be spread across a horizontally scrolling
 * toolbar and a native dropdown. Every control keeps the accessible name it
 * had there, so assistive tools and the Android smoke tests still find it.
 */
export function MapPaintDock({
  paintTool, onSelectTool, onTogglePan, onUndo, onRedo, historyDisabled,
  paletteVisible, onTogglePalette, moreOpen, onToggleMore, zoom, onZoom, onFitMap,
}: MapPaintDockProps) {
  const toolButton = ({ tool, label }: { tool: PaintTool; label: string }) => (
    <button key={tool} type="button" className={`paint-dock-btn${paintTool === tool ? " active" : ""}`}
      title={`${label} map tool`} aria-label={`Use ${label.toLowerCase()} map tool`}
      aria-pressed={paintTool === tool} onClick={() => onSelectTool(tool)}>
      <Icon>{TOOL_ICONS[tool]}</Icon><span>{label}</span>
    </button>
  );
  const panning = paintTool === "pan";
  return (
    <div className="map-paint-dock" role="group" aria-label="Paint dock">
      {moreOpen && (
        <div className="paint-dock-row" role="group" aria-label="More paint tools and view">
          {MORE_TOOLS.map(toolButton)}
          <button type="button" className={`paint-dock-btn${panning ? " active" : ""}`}
            aria-label={panning ? "Return to previous drawing tool" : "Temporarily pan map"}
            aria-pressed={panning} onClick={onTogglePan}>
            <Icon>{TOOL_ICONS.pan}</Icon><span>{panning ? "Draw" : "Pan"}</span>
          </button>
          <button type="button" className="paint-dock-btn" aria-label="Zoom out while drawing"
            disabled={zoom <= 0.25}
            onClick={() => onZoom(Math.max(0.25, Math.round((zoom - 0.25) * 100) / 100))}>
            <span className="paint-dock-glyph" aria-hidden="true">−</span><span>Zoom</span>
          </button>
          <button type="button" className="paint-dock-btn" aria-label="Reset drawing zoom"
            onClick={() => onZoom(1)}>
            <span className="paint-dock-glyph paint-dock-zoom">{Math.round(zoom * 100)}%</span><span>Reset</span>
          </button>
          <button type="button" className="paint-dock-btn" aria-label="Zoom in while drawing"
            disabled={zoom >= 4}
            onClick={() => onZoom(Math.min(4, Math.round((zoom + 0.25) * 100) / 100))}>
            <span className="paint-dock-glyph" aria-hidden="true">+</span><span>Zoom</span>
          </button>
          {onFitMap && (
            <button type="button" className="paint-dock-btn" aria-label="Fit map while drawing" onClick={onFitMap}>
              <Icon><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></Icon><span>Fit</span>
            </button>
          )}
        </div>
      )}
      <div className="paint-dock-row paint-dock-primary">
        {PRIMARY_TOOLS.map(toolButton)}
        <span className="paint-dock-divider" aria-hidden="true" />
        <button type="button" className="paint-dock-btn" title="Undo tile edit" aria-label="Undo tile edit"
          disabled={historyDisabled} onClick={onUndo}>
          <Icon><path d="M9 14L4 9l5-5" /><path d="M4 9h9a6 6 0 010 12h-3" /></Icon><span>Undo</span>
        </button>
        <button type="button" className="paint-dock-btn" title="Redo tile edit" aria-label="Redo tile edit"
          disabled={historyDisabled} onClick={onRedo}>
          <Icon><path d="M15 14l5-5-5-5" /><path d="M20 9h-9a6 6 0 000 12h3" /></Icon><span>Redo</span>
        </button>
        <span className="paint-dock-divider" aria-hidden="true" />
        <button type="button" className={`paint-dock-btn paint-dock-tiles${paletteVisible ? " active" : ""}`}
          aria-label={paletteVisible ? "Close tile palette" : "Open tile palette"}
          aria-pressed={paletteVisible} onClick={onTogglePalette}>
          <Icon><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" />
            <rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></Icon>
          <span>Tiles</span>
        </button>
        <button type="button" className={`paint-dock-btn${moreOpen ? " active" : ""}`}
          aria-label={moreOpen ? "Hide more paint tools" : "Show more paint tools"}
          aria-expanded={moreOpen} onClick={onToggleMore}>
          <Icon><circle cx="5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="19" cy="12" r="1.2" /></Icon>
          <span>More</span>
        </button>
      </div>
    </div>
  );
}
