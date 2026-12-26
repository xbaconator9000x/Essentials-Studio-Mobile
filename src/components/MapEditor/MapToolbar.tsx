import { useState, type ReactNode } from "react";
import type { PaintTool } from "../../types";
import { MAP_LAYERS } from "./mapLayers";
import type { TileClipboard } from "../../services/mapEditor";
import {
  readBooleanPanelPreference,
  writeBooleanPanelPreference,
} from "../../services/panelPreferences";

export interface MapToolbarProps {
  paintTool: PaintTool;
  setPaintTool: (tool: PaintTool) => void;
  tileClipboard: TileClipboard | null;
  selectedLayer: number;
  setSelectedLayer: (layer: number) => void;
  showLayers: [boolean, boolean, boolean];
  onToggleLayerVisibility: (layer: number, visible: boolean) => void;
  showGrid: boolean;
  setShowGrid: (show: boolean) => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  historyDisabled?: boolean;
  readOnly?: boolean;
  canCopyTiles: boolean;
  canPasteTiles: boolean;
  onCopyTiles: () => void;
  canClearTiles: boolean;
  onClearTiles: () => void;
  canTranslateTiles: boolean;
  onTranslateTiles: (dx: number, dy: number, mode: "move" | "copy") => void;
  onMirrorSelectedTiles?: (axis: "horizontal" | "vertical" | "rotate180") => void;
  onSwapSelectedLayers: (targetLayer: number) => void;
  onCopySelectedTilesToLayer?: (targetLayer: number, emptyMode: "preserve" | "replace") => void;
  onPasteTiles: () => void;
  preserveEmptyPaste: boolean;
  onPreserveEmptyPasteChange: (value: boolean) => void;
  hasClipboardEvent?: boolean;
  showEventPins: boolean;
  setShowEventPins: (show: boolean) => void;
  showCollisionOverlay: boolean;
  setShowCollisionOverlay: (show: boolean) => void;
  paletteVisible: boolean;
  onTogglePalette: () => void;
  eventCount: number;
  eventListVisible: boolean;
  onToggleEventList: () => void;
  canCreateEvent?: boolean;
  canPasteEvent?: boolean;
  eventPlacementMode?: "create" | "paste" | null;
  eventPlacementPending?: boolean;
  onToggleEventPlacement?: (mode: "create" | "paste") => void;
  onFitMap?: () => void;
  navigatorVisible?: boolean;
  onToggleNavigator?: () => void;
  /** Walk around from the middle of what is on screen. */
  onWalkTest?: () => void;
  /** Opens the stamps for this tileset. */
  onStamps?: () => void;
  /** Keeps the selected tiles as a stamp. */
  onSaveStamp?: () => void;
  stampPreview?: ReactNode;
}

const TOOLS_COLLAPSED_PREFERENCE = "essentials-studio:map-editor:tools-collapsed";
const PAINT_TOOLS: { tool: PaintTool; label: string }[] = [
  { tool: "pencil", label: "Pen" },
  { tool: "rectangle", label: "Rect" },
  { tool: "bucket", label: "Fill" },
  { tool: "eraser", label: "Erase" },
  { tool: "pick", label: "Pick" },
  { tool: "select", label: "Sel" },
  { tool: "pan", label: "Pan" },
];

/** Every map command, for wide screens. Phones use MapPhoneControls instead. */
export function MapToolbar({
  paintTool,
  setPaintTool,
  tileClipboard,
  selectedLayer,
  setSelectedLayer,
  showLayers,
  onToggleLayerVisibility,
  showGrid,
  setShowGrid,
  zoom,
  setZoom,
  onUndo,
  onRedo,
  onWalkTest,
  onStamps,
  onSaveStamp,
  historyDisabled = false,
  readOnly = false,
  canCopyTiles,
  canPasteTiles,
  onCopyTiles,
  canClearTiles,
  onClearTiles,
  canTranslateTiles,
  onTranslateTiles,
  onMirrorSelectedTiles,
  onSwapSelectedLayers,
  onCopySelectedTilesToLayer,
  onPasteTiles,
  preserveEmptyPaste,
  onPreserveEmptyPasteChange,
  hasClipboardEvent = false,
  showEventPins,
  setShowEventPins,
  showCollisionOverlay,
  setShowCollisionOverlay,
  paletteVisible,
  onTogglePalette,
  eventCount,
  eventListVisible,
  onToggleEventList,
  canCreateEvent = false,
  canPasteEvent = false,
  eventPlacementMode = null,
  eventPlacementPending = false,
  onToggleEventPlacement,
  onFitMap,
  navigatorVisible = false,
  onToggleNavigator,
}: MapToolbarProps) {
  // A hidden active layer cannot be re-enabled through its disabled visibility
  // checkbox. Reveal the target before selecting it, without editing map data.
  const selectLayer = (layer: number) => {
    if (layer >= 0 && layer < 3 && !showLayers[layer]) {
      onToggleLayerVisibility(layer, true);
    }
    setSelectedLayer(layer);
  };
  const [offsetX, setOffsetX] = useState("1");
  const [offsetY, setOffsetY] = useState("0");
  const validOffset = /^-?[0-9]+$/.test(offsetX) && /^-?[0-9]+$/.test(offsetY)
    && Number.isSafeInteger(Number(offsetX)) && Number.isSafeInteger(Number(offsetY))
    && (Number(offsetX) !== 0 || Number(offsetY) !== 0);
  const [toolsCollapsed, setToolsCollapsed] = useState(
    () => readBooleanPanelPreference(TOOLS_COLLAPSED_PREFERENCE) ?? false,
  );

  return (
    <div className="map-editor-toolbar">
      <button
        className="toolbar-btn"
        aria-expanded={!toolsCollapsed}
        onClick={() => setToolsCollapsed((collapsed) => {
          const next = !collapsed;
          writeBooleanPanelPreference(TOOLS_COLLAPSED_PREFERENCE, next);
          return next;
        })}
      >
        {toolsCollapsed ? "Tools ▸" : "Tools ▾"}
      </button>
      {onWalkTest && <button type="button" className="toolbar-btn" onClick={onWalkTest}
        title="Walk around this map as the player">▶ Walk test</button>}
      {!readOnly && <div className="toolbar-group">
        <span className="toolbar-label">Tool:</span>
        {PAINT_TOOLS.map(({ tool, label }) => (
            <button
              key={tool}
              className={`toolbar-btn ${paintTool === tool ? "active" : ""}`}
              onClick={() => setPaintTool(tool)}
              title={tool}
              aria-pressed={paintTool === tool}
            >
              {label}
            </button>
        ))}
        {onStamps && <button type="button" className={`toolbar-btn ${paintTool === "stamp" ? "active" : ""}`} aria-pressed={paintTool === "stamp"}
          title="Put down a tree, a house or any piece of a map" onClick={onStamps}>Stamps</button>}
        {paintTool === "select" && tileClipboard && (
          <span style={{ fontSize: 10, color: "var(--color-green)", marginLeft: 4 }}>
            ✓ Copied ({tileClipboard.width}×{tileClipboard.height})
          </span>
        )}
      </div>}

      <div className="toolbar-separator" />

      {/* Touch users have no physical Ctrl/Cmd+Z/Y keyboard. Keep map history
          accessible directly and route it through the same dirty-save path. */}
      <div className="toolbar-group" aria-label="Map edit history">
        <button className="toolbar-btn" onClick={onUndo} disabled={historyDisabled || readOnly}
          title="Undo tile edit" aria-label="Undo tile edit">Undo</button>
        <button className="toolbar-btn" onClick={onRedo} disabled={historyDisabled || readOnly}
          title="Redo tile edit" aria-label="Redo tile edit">Redo</button>
      </div>

      <div className="toolbar-separator" />

      <div className="toolbar-group" role="group" aria-label="Map layers">
        <span className="toolbar-label">Layer:</span>
        {MAP_LAYERS.map(({ layer, label, name }) => (
          <button
            key={layer}
            className={`toolbar-btn ${selectedLayer === layer ? "active" : ""}`}
            onClick={() => selectLayer(layer)}
            aria-label={name}
            aria-pressed={selectedLayer === layer}
            style={layer === 3 && selectedLayer === 3 ? { borderColor: "var(--color-peach)", color: "var(--color-peach)" } : {}}
          >
            {label}
          </button>
        ))}
      </div>

      {!toolsCollapsed && (
        <div className="toolbar-group map-layer-visibility" role="group" aria-label="Visible tile layers">
          <span className="toolbar-label">Visible:</span>
          {([0, 1, 2] as const).map((layer) => (
            <label className="toolbar-check" key={layer}>
              <input
                type="checkbox"
                aria-label={`Show tile layer ${layer + 1}`}
                checked={showLayers[layer]}
                disabled={selectedLayer === layer}
                onChange={(event) => onToggleLayerVisibility(layer, event.target.checked)}
              />
              L{layer + 1}
            </label>
          ))}
        </div>
      )}

      {!readOnly && paintTool === "select" && (
        <div className="toolbar-group map-toolbar-selection-actions" role="group" aria-label="Tile selection actions">
          <button
            className="toolbar-btn"
            onClick={onCopyTiles}
            disabled={!canCopyTiles}
            aria-label="Copy selected tiles"
          >
            Copy
          </button>
          {onSaveStamp && <button type="button" className="toolbar-btn" onClick={onSaveStamp} disabled={!canCopyTiles}>Save as stamp</button>}
          <button type="button" className="toolbar-btn"
            onClick={onClearTiles} disabled={!canClearTiles}
            aria-label="Clear selected map tiles">Clear tiles</button>
          <div className="toolbar-group" role="group" aria-label="Move or duplicate selected tiles">
            {([
              [-1, 0, "Left"], [0, -1, "Up"], [0, 1, "Down"], [1, 0, "Right"],
            ] as const).map(([dx, dy, direction]) => (
              <button key={direction} type="button" className="toolbar-btn"
                disabled={!canTranslateTiles}
                aria-label={`Move selected tiles ${direction.toLowerCase()}`}
                onClick={() => onTranslateTiles(dx, dy, "move")}>{direction}</button>
            ))}
            <button type="button" className="toolbar-btn" disabled={!canTranslateTiles}
              aria-label="Duplicate selected tiles right"
              onClick={() => onTranslateTiles(1, 0, "copy")}>Duplicate →</button>
          </div>
          <div className="toolbar-group" role="group" aria-label="Offset selected map tiles">
            <label className="toolbar-label">X <input type="number" inputMode="numeric" aria-label="Selection horizontal tile offset"
              value={offsetX} onChange={event => setOffsetX(event.currentTarget.value)} style={{ width: "4.5em" }} /></label>
            <label className="toolbar-label">Y <input type="number" inputMode="numeric" aria-label="Selection vertical tile offset"
              value={offsetY} onChange={event => setOffsetY(event.currentTarget.value)} style={{ width: "4.5em" }} /></label>
            <button type="button" className="toolbar-btn" aria-label="Move selection by tile offset"
              disabled={!canTranslateTiles || !validOffset}
              onClick={() => onTranslateTiles(Number(offsetX), Number(offsetY), "move")}>Move offset</button>
            <button type="button" className="toolbar-btn" aria-label="Duplicate selection by tile offset"
              disabled={!canTranslateTiles || !validOffset}
              onClick={() => onTranslateTiles(Number(offsetX), Number(offsetY), "copy")}>Copy offset</button>
          </div>
          {onMirrorSelectedTiles && (
            <div className="toolbar-group" role="group" aria-label="Mirror selected tile positions">
              <button type="button" className="toolbar-btn" disabled={!canTranslateTiles}
                aria-label="Mirror selected tiles horizontally"
                onClick={() => onMirrorSelectedTiles("horizontal")}>Mirror ↔</button>
              <button type="button" className="toolbar-btn" disabled={!canTranslateTiles}
                aria-label="Mirror selected tiles vertically"
                onClick={() => onMirrorSelectedTiles("vertical")}>Mirror ↕</button>
              <button type="button" className="toolbar-btn" disabled={!canTranslateTiles}
                aria-label="Rotate selected tile positions 180 degrees"
                onClick={() => onMirrorSelectedTiles("rotate180")}>Rotate 180°</button>
            </div>
          )}
          {selectedLayer >= 0 && selectedLayer <= 2 && (
            <div className="toolbar-group" role="group" aria-label="Exchange selected map layers">
              {([0, 1, 2] as const).filter(layer => layer !== selectedLayer).map(layer => (
                <button key={layer} type="button" className="toolbar-btn"
                  disabled={!canTranslateTiles}
                  aria-label={`Swap selected layer ${selectedLayer + 1} with layer ${layer + 1}`}
                  onClick={() => onSwapSelectedLayers(layer)}>Swap L{layer + 1}</button>
              ))}
            </div>
          )}
          {onCopySelectedTilesToLayer && selectedLayer >= 0 && selectedLayer <= 2 && (
            <div className="toolbar-group" role="group" aria-label="Copy selection between map layers">
              {([0, 1, 2] as const).filter(layer => layer !== selectedLayer).map(layer => (
                <button key={layer} type="button" className="toolbar-btn"
                  disabled={!canTranslateTiles}
                  aria-label={`Copy selected tiles to layer ${layer + 1}`}
                  onClick={() => onCopySelectedTilesToLayer(layer, preserveEmptyPaste ? "preserve" : "replace")}>
                  Copy → L{layer + 1}
                </button>
              ))}
            </div>
          )}
          <button
            className="toolbar-btn"
            onClick={onPasteTiles}
            disabled={!canPasteTiles}
            aria-label="Paste tiles at cursor"
          >
            Paste
          </button>
          <label className="toolbar-check">
            <input type="checkbox" aria-label="Preserve existing tiles under empty clipboard cells"
              checked={preserveEmptyPaste}
              onChange={(event) => onPreserveEmptyPasteChange(event.currentTarget.checked)} />
            Keep underlying tiles
          </label>
          {tileClipboard && tileClipboard.width > 0 && (
            <span className="toolbar-label" role="status">
              Clipboard {tileClipboard.width}×{tileClipboard.height}
            </span>
          )}
        </div>
      )}

      {!toolsCollapsed && <div className="toolbar-separator" />}

      {!toolsCollapsed && <div className="toolbar-group">
        <label className="toolbar-check">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={(e) => setShowGrid(e.target.checked)}
          />
          Grid
        </label>
      </div>}

      {!toolsCollapsed && <label className="toolbar-check toolbar-pin-toggle">
        <input
          type="checkbox"
          aria-label="Show event pins"
          checked={showEventPins}
          onChange={(e) => setShowEventPins(e.target.checked)}
        />
        Pins
      </label>}

      {!toolsCollapsed && <label className="toolbar-check toolbar-collision-toggle">
        <input
          type="checkbox"
          aria-label="Show collision overlay"
          title="Green edges are passable; red edges are blocked"
          checked={showCollisionOverlay}
          onChange={(event) => setShowCollisionOverlay(event.target.checked)}
        />
        Collision
      </label>}

      {!toolsCollapsed && onToggleNavigator && <button type="button" className={`toolbar-btn ${navigatorVisible ? "active" : ""}`}
        aria-label="Navigate to map coordinates" aria-expanded={navigatorVisible}
        aria-controls="map-coordinate-navigator" onClick={onToggleNavigator}>Go to X,Y</button>}
      {!toolsCollapsed && <div className="toolbar-group map-toolbar-event-actions" role="group" aria-label="Map event placement">
        {!readOnly && canCreateEvent && onToggleEventPlacement && (
          <button type="button" className={`toolbar-btn ${eventPlacementMode === "create" ? "active" : ""}`}
            aria-label={eventPlacementMode === "create" ? "Cancel new event placement" : "Place new map event"}
            aria-pressed={eventPlacementMode === "create"}
            disabled={eventPlacementPending}
            onClick={() => onToggleEventPlacement("create")}
          >{eventPlacementMode === "create" ? "Cancel new" : "New event"}</button>
        )}
        {!readOnly && canPasteEvent && hasClipboardEvent && onToggleEventPlacement && (
          <button type="button" className={`toolbar-btn ${eventPlacementMode === "paste" ? "active" : ""}`}
            aria-label={eventPlacementMode === "paste" ? "Cancel copied event placement" : "Place copied map event"}
            aria-pressed={eventPlacementMode === "paste"}
            disabled={eventPlacementPending}
            onClick={() => onToggleEventPlacement("paste")}
          >{eventPlacementMode === "paste" ? "Cancel paste" : "Paste event"}</button>
        )}
      </div>}
      {eventPlacementMode && !toolsCollapsed && (
        <span className="toolbar-label map-event-placement-hint" role="status">
          {eventPlacementPending ? "Saving event…" : `Tap an empty map tile to ${eventPlacementMode === "create" ? "create" : "paste"} an event. Tap the active button to cancel.`}
        </span>
      )}
      {!toolsCollapsed && (
        <button
          className="toolbar-btn"
          aria-expanded={eventListVisible}
          aria-controls="map-event-list"
          onClick={onToggleEventList}
        >
          Events ({eventCount})
        </button>
      )}
      {!toolsCollapsed && hasClipboardEvent && (
        <span className="toolbar-label" role="status">
          Event copied; long-press a map tile to paste
        </span>
      )}
      {!toolsCollapsed && <span className="toolbar-label map-touch-hint">
        {paintTool === "rectangle" ? "Drag to preview a rectangle; release to paint. Two fingers cancel and zoom." : "Long-press a map tile for event actions"}
      </span>}

      {!toolsCollapsed && <button
        className="toolbar-btn"
        aria-pressed={paletteVisible}
        onClick={onTogglePalette}
      >
        {paletteVisible ? "Hide palette" : "Show palette"}
      </button>}

      {!toolsCollapsed && <div className="toolbar-group toolbar-right">
        <span className="toolbar-label">
          Zoom: {Math.round(zoom * 100)}%
        </span>
        {readOnly && <span className="toolbar-label">Read-only preview</span>}
        <button type="button" className="toolbar-btn toolbar-btn-sm" aria-label="Zoom out map"
          disabled={zoom <= 0.25} onClick={() => setZoom(Math.max(0.25, Math.round((zoom - 0.25) * 100) / 100))}>−</button>
        <input type="range" className="map-zoom-slider" aria-label="Map zoom"
          min="0.25" max="4" step="0.25" value={zoom}
          onChange={event => setZoom(Number(event.target.value))} />
        <button type="button" className="toolbar-btn toolbar-btn-sm" aria-label="Zoom in map"
          disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, Math.round((zoom + 0.25) * 100) / 100))}>+</button>
        <button type="button" className="toolbar-btn toolbar-btn-sm" onClick={() => setZoom(1)}
          title="Reset zoom" aria-label="Reset map zoom">1:1</button>
        {onFitMap && <button type="button" className="toolbar-btn toolbar-btn-sm"
          aria-label="Fit entire map to viewport" onClick={onFitMap}>Fit</button>}
      </div>}
    </div>
  );
}
