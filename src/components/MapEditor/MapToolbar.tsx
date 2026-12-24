import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PaintTool } from "../../types";
import { MapPaintDock } from "./MapPaintDock";
import type { TileClipboard } from "../../services/mapEditor";
import {
  readBooleanPanelPreference,
  writeBooleanPanelPreference,
} from "../../services/panelPreferences";

interface MapToolbarProps {
  /** Phone only: element over the canvas where the floating paint dock renders. */
  dockHost?: HTMLElement | null;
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
}

const TOOLS_COLLAPSED_PREFERENCE = "essentials-studio:map-editor:tools-collapsed";
const COMPACT_LAYOUT_QUERY = "(max-width: 900px)";
const PAINT_TOOLS: { tool: PaintTool; label: string }[] = [
  { tool: "pencil", label: "Pen" },
  { tool: "rectangle", label: "Rect" },
  { tool: "bucket", label: "Fill" },
  { tool: "eraser", label: "Erase" },
  { tool: "pick", label: "Pick" },
  { tool: "select", label: "Sel" },
  { tool: "pan", label: "Pan" },
];
const MAP_LAYERS = [
  { layer: 0, label: "L1", name: "Layer 1" },
  { layer: 1, label: "L2", name: "Layer 2" },
  { layer: 2, label: "L3", name: "Layer 3" },
  { layer: 3, label: "Ev", name: "Events layer" },
  { layer: -1, label: "All", name: "All layers" },
];

export function MapToolbar({
  dockHost = null,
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
  const previousPaintTool = useRef<PaintTool>("pencil");
  useEffect(() => {
    if (paintTool !== "pan") previousPaintTool.current = paintTool;
  }, [paintTool]);
  const togglePan = () => setPaintTool(paintTool === "pan" ? previousPaintTool.current : "pan");
  // A hidden active layer cannot be re-enabled through its disabled visibility
  // checkbox. Reveal the target before selecting it, without editing map data.
  const selectLayer = (layer: number) => {
    if (layer >= 0 && layer < 3 && !showLayers[layer]) {
      onToggleLayerVisibility(layer, true);
    }
    setSelectedLayer(layer);
  };
  const [compactPanel, setCompactPanel] = useState<"edit" | "events" | "view">("edit");
  // Event placement is a modal map interaction. Keep its cancel button and
  // instructions visible even when the user selected another mobile panel.
  useEffect(() => {
    if (eventPlacementMode !== null) setCompactPanel("events");
  }, [eventPlacementMode]);
  const [selectionActionsExpanded, setSelectionActionsExpanded] = useState(false);
  const [offsetX, setOffsetX] = useState("1");
  const [offsetY, setOffsetY] = useState("0");
  const validOffset = /^-?[0-9]+$/.test(offsetX) && /^-?[0-9]+$/.test(offsetY)
    && Number.isSafeInteger(Number(offsetX)) && Number.isSafeInteger(Number(offsetY))
    && (Number(offsetX) !== 0 || Number(offsetY) !== 0);
  const [quickToolsExpanded, setQuickToolsExpanded] = useState(false);
  const [dockMoreOpen, setDockMoreOpen] = useState(false);
  const [quickLayersExpanded, setQuickLayersExpanded] = useState(false);
  const [toolsCollapsed, setToolsCollapsed] = useState(
    () => readBooleanPanelPreference(TOOLS_COLLAPSED_PREFERENCE) ??
      (typeof window.matchMedia === "function" && window.matchMedia(COMPACT_LAYOUT_QUERY).matches),
  );
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const narrowViewport = window.matchMedia(COMPACT_LAYOUT_QUERY);
    const updateCollapsedState = (event: MediaQueryListEvent) => {
      if (readBooleanPanelPreference(TOOLS_COLLAPSED_PREFERENCE) === null) {
        setToolsCollapsed(event.matches);
      }
    };
    narrowViewport.addEventListener("change", updateCollapsedState);
    return () => narrowViewport.removeEventListener("change", updateCollapsedState);
  }, []);

  const dockActive = toolsCollapsed && !readOnly && dockHost !== null;

  return (
    <div className={`map-editor-toolbar${toolsCollapsed ? " map-editor-toolbar--compact" : ""}`}>
      {dockActive && createPortal(
        <MapPaintDock paintTool={paintTool} onSelectTool={setPaintTool} onTogglePan={togglePan}
          onUndo={onUndo} onRedo={onRedo} historyDisabled={historyDisabled}
          paletteVisible={paletteVisible} onTogglePalette={onTogglePalette}
          moreOpen={dockMoreOpen} onToggleMore={() => setDockMoreOpen(v => !v)}
          zoom={zoom} onZoom={setZoom} onFitMap={onFitMap} />,
        dockHost!,
      )}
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
      {toolsCollapsed && (
        <div className="map-toolbar-compact-tabs" role="group" aria-label="Mobile map workspace">
          {(["edit", "events", "view"] as const).map(panel => (
            <button key={panel} type="button" className={`toolbar-btn ${compactPanel === panel ? "active" : ""}`}
              aria-pressed={compactPanel === panel} onClick={() => setCompactPanel(panel)}>
              {panel === "edit" ? "Draw" : panel === "events" ? "Event tools" : "View"}
            </button>
          ))}
        </div>
      )}
      {!toolsCollapsed && !readOnly && <div className="toolbar-group">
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
        {paintTool === "select" && tileClipboard && (
          <span style={{ fontSize: 10, color: "#40a02b", marginLeft: 4 }}>
            ✓ Copied ({tileClipboard.width}×{tileClipboard.height})
          </span>
        )}
      </div>}
      {toolsCollapsed && compactPanel === "edit" && !readOnly && !dockActive && (
        <div className="toolbar-group map-toolbar-quick-tools" role="group" aria-label="Quick map tools">
          <label className="map-toolbar-native-tool-select">
            <span>Tool</span>
            <select aria-label="Select active map tool" value={paintTool}
              onChange={event => setPaintTool(event.currentTarget.value as PaintTool)}>
              {PAINT_TOOLS.map(({ tool, label }) => (
                <option key={tool} value={tool}>{label}</option>
              ))}
            </select>
          </label>
          <button type="button" className={`toolbar-btn ${paintTool === "pan" ? "active" : ""}`}
            aria-label={paintTool === "pan" ? "Return to previous drawing tool" : "Temporarily pan map"}
            aria-pressed={paintTool === "pan"} onClick={togglePan}>
            {paintTool === "pan" ? "Resume draw" : "Pan map"}
          </button>
          <button type="button" className="toolbar-btn" aria-expanded={quickToolsExpanded}
            onClick={() => setQuickToolsExpanded(value => !value)}>{quickToolsExpanded ? "Less" : "More tools"}</button>
          {quickToolsExpanded && PAINT_TOOLS.map(({ tool, label }) => (
            <button
              key={tool}
              className={`toolbar-btn ${paintTool === tool ? "active" : ""}`}
              onClick={() => setPaintTool(tool)}
              title={`${label} map tool`}
              aria-label={`Use ${label.toLowerCase()} map tool`}
              aria-pressed={paintTool === tool}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {!toolsCollapsed && <div className="toolbar-separator" />}

      {/* Touch users have no physical Ctrl/Cmd+Z/Y keyboard. Keep map history
          accessible directly and route it through the same dirty-save path. */}
      {(!toolsCollapsed || (compactPanel === "edit" && !dockActive)) && <div className="toolbar-group" aria-label="Map edit history">
        <button className="toolbar-btn" onClick={onUndo} disabled={historyDisabled || readOnly}
          title="Undo tile edit" aria-label="Undo tile edit">Undo</button>
        <button className="toolbar-btn" onClick={onRedo} disabled={historyDisabled || readOnly}
          title="Redo tile edit" aria-label="Redo tile edit">Redo</button>
      </div>}

      {!toolsCollapsed && <div className="toolbar-separator" />}

      {!toolsCollapsed && <div className="toolbar-group" role="group" aria-label="Map layers">
        <span className="toolbar-label">Layer:</span>
        {MAP_LAYERS.map(({ layer, label, name }) => (
          <button
            key={layer}
            className={`toolbar-btn ${selectedLayer === layer ? "active" : ""}`}
            onClick={() => selectLayer(layer)}
            aria-label={name}
            aria-pressed={selectedLayer === layer}
            style={layer === 3 && selectedLayer === 3 ? { borderColor: "#fe640b", color: "#fe640b" } : {}}
          >
            {label}
          </button>
        ))}
      </div>}
      {toolsCollapsed && compactPanel === "edit" && (
        <div className="toolbar-group map-toolbar-quick-layers" role="group" aria-label="Quick map layers">
          <label className="map-toolbar-native-layer-select">
            <span>Active layer</span>
            <select aria-label="Select active map layer" value={selectedLayer}
              onChange={event => selectLayer(Number(event.currentTarget.value))}>
              {MAP_LAYERS.map(({ layer, name }) => (
                <option key={layer} value={layer}>{name}</option>
              ))}
            </select>
          </label>
          <button type="button" className="toolbar-btn" aria-expanded={quickLayersExpanded}
            onClick={() => setQuickLayersExpanded(value => !value)}>{quickLayersExpanded ? "Hide layer shortcuts" : "Layer shortcuts"}</button>
          {quickLayersExpanded && MAP_LAYERS.map(({ layer, label, name }) => (
            <button
              key={layer}
              className={`toolbar-btn ${selectedLayer === layer ? "active" : ""}`}
              onClick={() => selectLayer(layer)}
              title={name}
              aria-label={name}
              aria-pressed={selectedLayer === layer}
              style={layer === 3 && selectedLayer === 3 ? { borderColor: "#fe640b", color: "#fe640b" } : {}}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {toolsCollapsed && compactPanel === "edit" && !dockActive && (
        <div className="toolbar-group" role="group" aria-label="Drawing viewport">
          <button type="button" className="toolbar-btn" aria-label="Zoom out while drawing"
            disabled={zoom <= 0.25} onClick={() => setZoom(Math.max(0.25, Math.round((zoom - 0.25) * 100) / 100))}>−</button>
          <button type="button" className="toolbar-btn" aria-label="Reset drawing zoom"
            onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="toolbar-btn" aria-label="Zoom in while drawing"
            disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, Math.round((zoom + 0.25) * 100) / 100))}>+</button>
          {onFitMap && <button type="button" className="toolbar-btn"
            aria-label="Fit map while drawing" onClick={onFitMap}>Fit</button>}
        </div>
      )}

      {toolsCollapsed && compactPanel === "edit" && (
        <div className="toolbar-group map-toolbar-paint-workflow" role="group" aria-label="Mobile paint workflow">
          {!dockActive && <button type="button" className={`toolbar-btn ${paletteVisible ? "active" : ""}`}
            aria-label={paletteVisible ? "Close tile palette" : "Open tile palette"}
            aria-pressed={paletteVisible} onClick={onTogglePalette}>
            {paletteVisible ? "Palette open" : "Choose tiles"}
          </button>}
          {selectedLayer >= 0 && selectedLayer <= 2 && (
            <>
              <button type="button" className="toolbar-btn"
                aria-label={`Isolate tile layer ${selectedLayer + 1}`}
                disabled={showLayers.every((visible, layer) => visible === (layer === selectedLayer))}
                onClick={() => ([0, 1, 2] as const).forEach(layer => {
                  const shouldShow = layer === selectedLayer;
                  if (showLayers[layer] !== shouldShow) onToggleLayerVisibility(layer, shouldShow);
                })}>Solo L{selectedLayer + 1}</button>
              <button type="button" className="toolbar-btn"
                aria-label="Reveal all tile layers while painting"
                disabled={showLayers.every(Boolean)}
                onClick={() => ([0, 1, 2] as const).forEach(layer => {
                  if (!showLayers[layer]) onToggleLayerVisibility(layer, true);
                })}>All layers</button>
            </>
          )}
        </div>
      )}

      {/* Keep visibility reachable beside the active layer on a phone. This is
          renderer state only; changing it must never mutate RMXP map tiles. */}
      {toolsCollapsed && compactPanel === "edit" && (
        <div className="toolbar-group map-layer-visibility" role="group" aria-label="Quick layer visibility while editing">
          {([0, 1, 2] as const).map(layer => (
            <label className="toolbar-check" key={layer}>
              <input type="checkbox" aria-label={`Show tile layer ${layer + 1} while editing`}
                checked={showLayers[layer]} disabled={selectedLayer === layer}
                onChange={event => onToggleLayerVisibility(layer, event.currentTarget.checked)} />
              L{layer + 1}
            </label>
          ))}
        </div>
      )}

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

      {toolsCollapsed && compactPanel === "view" && (
        <div className="toolbar-group map-layer-visibility" role="group" aria-label="Quick visible tile layers">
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

      {toolsCollapsed && compactPanel === "view" && selectedLayer >= 0 && selectedLayer <= 2 && (
        <div className="toolbar-group" role="group" aria-label="Layer visibility presets">
          <button type="button" className="toolbar-btn"
            aria-label="Show all tile layers"
            disabled={showLayers.every(Boolean)}
            onClick={() => ([0, 1, 2] as const).forEach(layer => {
              if (!showLayers[layer]) onToggleLayerVisibility(layer, true);
            })}>Show all</button>
          <button type="button" className="toolbar-btn"
            aria-label={`Show only layer ${selectedLayer + 1}`}
            disabled={showLayers.every((visible, layer) => visible === (layer === selectedLayer))}
            onClick={() => ([0, 1, 2] as const).forEach(layer => {
              const shouldShow = layer === selectedLayer;
              if (showLayers[layer] !== shouldShow) onToggleLayerVisibility(layer, shouldShow);
            })}>Solo L{selectedLayer + 1}</button>
        </div>
      )}

      {toolsCollapsed && compactPanel === "view" && (
        <label className="toolbar-check map-toolbar-quick-grid">
          <input
            type="checkbox"
            aria-label="Show map grid"
            checked={showGrid}
            onChange={(event) => setShowGrid(event.target.checked)}
          />
          Grid
        </label>
      )}

      {!readOnly && (!toolsCollapsed ? paintTool === "select" : compactPanel === "edit") && (
        <div className="toolbar-group map-toolbar-selection-actions" role="group" aria-label="Tile selection actions">
          {toolsCollapsed && <button type="button" className="toolbar-btn" aria-expanded={selectionActionsExpanded}
            onClick={() => setSelectionActionsExpanded(value => !value)}>{selectionActionsExpanded ? "Less selection" : "Selection actions"}</button>}
          {(!toolsCollapsed || selectionActionsExpanded) && <>
          <button
            className="toolbar-btn"
            onClick={onCopyTiles}
            disabled={!canCopyTiles}
            aria-label="Copy selected tiles"
          >
            Copy
          </button>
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
          </>}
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

      {(!toolsCollapsed || compactPanel === "view") && <label className="toolbar-check toolbar-pin-toggle">
        <input
          type="checkbox"
          aria-label="Show event pins"
          checked={showEventPins}
          onChange={(e) => setShowEventPins(e.target.checked)}
        />
        Pins
      </label>}

      {(!toolsCollapsed || compactPanel === "view") && <label className="toolbar-check toolbar-collision-toggle">
        <input
          type="checkbox"
          aria-label="Show collision overlay"
          title="Green edges are passable; red edges are blocked"
          checked={showCollisionOverlay}
          onChange={(event) => setShowCollisionOverlay(event.target.checked)}
        />
        Collision
      </label>}

      {(!toolsCollapsed || compactPanel === "view") && onToggleNavigator && <button type="button" className={`toolbar-btn ${navigatorVisible ? "active" : ""}`}
        aria-label="Navigate to map coordinates" aria-expanded={navigatorVisible}
        aria-controls="map-coordinate-navigator" onClick={onToggleNavigator}>Go to X,Y</button>}
      {(!toolsCollapsed || compactPanel === "events") && <div className="toolbar-group map-toolbar-event-actions" role="group" aria-label="Map event placement">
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
      {eventPlacementMode && (!toolsCollapsed || compactPanel === "events") && (
        <span className="toolbar-label map-event-placement-hint" role="status">
          {eventPlacementPending ? "Saving event…" : `Tap an empty map tile to ${eventPlacementMode === "create" ? "create" : "paste"} an event. Tap the active button to cancel.`}
        </span>
      )}
      {(!toolsCollapsed || compactPanel === "events") && (
        <button
          className="toolbar-btn"
          aria-expanded={eventListVisible}
          aria-controls="map-event-list"
          onClick={onToggleEventList}
        >
          Events ({eventCount})
        </button>
      )}
      {(!toolsCollapsed || compactPanel === "events") && hasClipboardEvent && (
        <span className="toolbar-label" role="status">
          Event copied; long-press a map tile to paste
        </span>
      )}
      {(!toolsCollapsed || compactPanel === "events") && <span className="toolbar-label map-touch-hint">
        {paintTool === "rectangle" ? "Drag to preview a rectangle; release to paint. Two fingers cancel and zoom." : "Long-press a map tile for event actions"}
      </span>}

      {!toolsCollapsed && <button
        className="toolbar-btn"
        aria-pressed={paletteVisible}
        onClick={onTogglePalette}
      >
        {paletteVisible ? "Hide palette" : "Show palette"}
      </button>}

      {(!toolsCollapsed || compactPanel === "view") && <div className="toolbar-group toolbar-right">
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
