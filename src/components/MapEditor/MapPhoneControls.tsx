import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { PaintTool } from "../../types";
import { BottomSheet } from "../shared/BottomSheet";
import { TileThumb } from "../shared/TileThumb";
import { DockButton, Icon, MapPaintDock, STAMP_ICON } from "./MapPaintDock";
import { MAP_LAYERS } from "./mapLayers";
import type { MapToolbarProps } from "./MapToolbar";
import "./MapPhoneControls.css";

interface Props extends MapToolbarProps {
  /** Where the dock renders: below the map, or beside it when the phone is on its side. */
  dockHost: HTMLElement | null;
  selectedTileId: number;
  tilesetImage: HTMLImageElement | null;
  autotileImages: (HTMLImageElement | null)[];
  message: string | null;
  onStartEditing?: () => void;
  onSelectAll: () => void;
  onDeselect: () => void;
}

/** Map controls on phones: a row of layers above the map, and a dock for the task in hand. */
export function MapPhoneControls(props: Props) {
  const {
    dockHost, readOnly = false, paintTool, setPaintTool, selectedLayer, setSelectedLayer, showLayers,
    onToggleLayerVisibility, eventCount, eventListVisible, onToggleEventList, eventPlacementMode = null,
    message, onStartEditing,
  } = props;
  const previousTool = useRef<PaintTool>("pencil");
  useEffect(() => { if (paintTool !== "pan") previousTool.current = paintTool; }, [paintTool]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [sheet, setSheet] = useState<"view" | "selection" | null>(null);

  const selectLayer = (layer: number) => {
    if (layer >= 0 && layer < 3 && !showLayers[layer]) onToggleLayerVisibility(layer, true);
    setSelectedLayer(layer);
  };

  let dock;
  if (readOnly) {
    dock = (
      <div className="map-paint-dock map-view-dock" role="group" aria-label="View only">
        <span>View only</span>
        {onStartEditing && <button type="button" onClick={onStartEditing}>Edit map</button>}
      </div>
    );
  } else if (selectedLayer === 3) {
    dock = <EventDock {...props} />;
  } else {
    dock = (
      <MapPaintDock paintTool={paintTool} canPaint={selectedLayer !== -1}
        onSelectTool={(tool) => { setPaintTool(tool); setMoreOpen(false); }}
        onTogglePan={() => setPaintTool(paintTool === "pan" ? previousTool.current : "pan")}
        onUndo={props.onUndo} onRedo={props.onRedo} historyDisabled={props.historyDisabled ?? false}
        paletteVisible={props.paletteVisible} onTogglePalette={props.onTogglePalette}
        tilePreview={<TileThumb className="paint-dock-tile" tileId={props.selectedTileId}
          tilesetImage={props.tilesetImage} autotileImages={props.autotileImages} />}
        moreOpen={moreOpen} onToggleMore={() => setMoreOpen((open) => !open)}
        zoom={props.zoom} onZoom={props.setZoom} onFitMap={props.onFitMap}
        onStamps={props.onStamps && (() => { setMoreOpen(false); props.onStamps!(); })}>
        {paintTool === "select" && <SelectionRow {...props} onMore={() => setSheet("selection")} />}
        {paintTool === "stamp" && (
          <div className="paint-dock-row paint-dock-extra paint-dock-hint">
            <span className="map-stamp-hint">{props.stampPreview}Tap or drag to put it down.</span>
            <button type="button" onClick={props.onStamps}>Change</button>
          </div>
        )}
      </MapPaintDock>
    );
  }

  const hint = message
    ?? (eventPlacementMode ? props.eventPlacementPending ? "Saving event…"
      : `Tap an empty tile to ${eventPlacementMode === "create" ? "place the new event" : "paste the event"}.`
      : selectedLayer === -1 && !readOnly && paintTool !== "select" && paintTool !== "stamp" ? "Pick layer 1, 2 or 3 to paint." : null);

  return (
    <div className="map-phone-bar">
      <div className="map-phone-layers" role="group" aria-label="Map layers">
        {MAP_LAYERS.map(({ layer, name }) => (
          <button key={layer} type="button" aria-label={name} aria-pressed={selectedLayer === layer}
            className={layer >= 0 && layer < 3 && !showLayers[layer] ? "is-hidden-layer" : undefined}
            onClick={() => selectLayer(layer)}>
            {layer === 3 ? "Events" : layer === -1 ? "All" : layer + 1}
          </button>
        ))}
      </div>
      <button type="button" className="map-phone-icon" aria-label={`Events (${eventCount})`} title="Event list"
        aria-expanded={eventListVisible} aria-controls="map-event-list" onClick={onToggleEventList}>
        <Icon><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></Icon>
      </button>
      {props.onWalkTest && (
        <button type="button" className="map-phone-icon" aria-label="Walk test" title="Walk test" onClick={props.onWalkTest}>
          <Icon><path d="M7 4.5v15l12-7.5z" /></Icon>
        </button>
      )}
      <button type="button" className="map-phone-icon" aria-label="View options" title="View options"
        aria-haspopup="dialog" onClick={() => setSheet("view")}>
        <Icon><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></Icon>
      </button>
      {dockHost && createPortal(
        <>
          {hint && <p className="map-phone-message" role="status">{hint}</p>}
          {dock}
        </>, dockHost)}
      {sheet && createPortal(
        sheet === "view"
          ? <ViewSheet {...props} onClose={() => setSheet(null)} />
          : <SelectionSheet {...props} onClose={() => setSheet(null)} />,
        document.body)}
    </div>
  );
}

function EventDock({
  canCreateEvent, canPasteEvent, hasClipboardEvent, eventPlacementMode, eventPlacementPending,
  onToggleEventPlacement, eventListVisible, onToggleEventList,
}: Props) {
  const placing = eventPlacementMode === "create";
  const pasting = eventPlacementMode === "paste";
  return (
    <div className="map-paint-dock" role="group" aria-label="Event tools">
      <div className="paint-dock-row paint-dock-primary">
        <DockButton label={placing ? "Cancel new event placement" : "Place new map event"}
          text={placing ? "Cancel" : "New event"} active={placing}
          disabled={!canCreateEvent || eventPlacementPending} onClick={() => onToggleEventPlacement?.("create")}
          icon={placing ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M12 5v14M5 12h14" />} />
        <DockButton label={pasting ? "Cancel copied event placement" : "Place copied map event"}
          text={pasting ? "Cancel" : "Paste"} active={pasting}
          disabled={!canPasteEvent || !hasClipboardEvent || eventPlacementPending}
          onClick={() => onToggleEventPlacement?.("paste")}
          icon={pasting ? <path d="M6 6l12 12M18 6L6 18" />
            : <><rect x="6" y="5" width="12" height="16" rx="2" /><path d="M9 5V3h6v2" /></>} />
        <DockButton label="Browse map events" text="List" active={eventListVisible} onClick={onToggleEventList}
          icon={<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />} />
      </div>
    </div>
  );
}

function SelectionRow({
  canCopyTiles, canPasteTiles, canClearTiles, canTranslateTiles, onCopyTiles, onPasteTiles, onClearTiles,
  onTranslateTiles, onSelectAll, onMore, onSaveStamp,
}: Props & { onMore: () => void }) {
  if (!canCopyTiles && !canPasteTiles) {
    return (
      <div className="paint-dock-row paint-dock-extra paint-dock-hint">
        <span>Drag across the map to select tiles.</span>
        <button type="button" onClick={onSelectAll}>Select all</button>
      </div>
    );
  }
  const arrow = (dx: number, dy: number, name: string, path: string) => (
    <DockButton label={`Move selected tiles ${name}`} text={name} disabled={!canTranslateTiles}
      onClick={() => onTranslateTiles(dx, dy, "move")} icon={<path d={path} />} />
  );
  return (
    <div className="paint-dock-row paint-dock-extra" role="group" aria-label="Tile selection actions">
      <DockButton label="Copy selected tiles" text="Copy" disabled={!canCopyTiles} onClick={onCopyTiles}
        icon={<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 012-2h8" /></>} />
      <DockButton label="Paste tiles at cursor" text="Paste" disabled={!canPasteTiles} onClick={onPasteTiles}
        icon={<><rect x="6" y="5" width="12" height="16" rx="2" /><path d="M9 5V3h6v2" /></>} />
      {onSaveStamp && <DockButton label="Save selection as a stamp" text="Stamp" disabled={!canCopyTiles} onClick={onSaveStamp} icon={STAMP_ICON} />}
      <DockButton label="Clear selected map tiles" text="Clear" disabled={!canClearTiles} onClick={onClearTiles}
        icon={<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />} />
      {arrow(-1, 0, "left", "M19 12H5M11 6l-6 6 6 6")}
      {arrow(0, -1, "up", "M12 19V5M6 11l6-6 6 6")}
      {arrow(0, 1, "down", "M12 5v14M6 13l6 6 6-6")}
      {arrow(1, 0, "right", "M5 12h14M13 6l6 6-6 6")}
      <DockButton label="More selection actions" text="More" onClick={onMore}
        icon={<path d="M5 12h.01M12 12h.01M19 12h.01" />} />
    </div>
  );
}

function SelectionSheet({
  onClose, canTranslateTiles, onTranslateTiles, onMirrorSelectedTiles, onSwapSelectedLayers,
  onCopySelectedTilesToLayer, selectedLayer, preserveEmptyPaste, onPreserveEmptyPasteChange, tileClipboard,
  onSelectAll, onDeselect,
}: Props & { onClose: () => void }) {
  const [x, setX] = useState("1");
  const [y, setY] = useState("0");
  const whole = (text: string) => /^-?\d{1,4}$/.test(text);
  const validOffset = whole(x) && whole(y) && (Number(x) !== 0 || Number(y) !== 0);
  const others = ([0, 1, 2] as const).filter((layer) => layer !== selectedLayer);
  const act = (action: () => void) => () => { action(); onClose(); };
  return (
    <BottomSheet title="Selection" onClose={onClose}>
      <div className="map-sheet-buttons">
        <button type="button" onClick={act(onSelectAll)}>Select all</button>
        <button type="button" onClick={act(onDeselect)}>Deselect</button>
      </div>
      <h3>Flip</h3>
      <div className="map-sheet-buttons" role="group" aria-label="Mirror selected tile positions">
        {([["horizontal", "Left to right"], ["vertical", "Top to bottom"], ["rotate180", "Rotate 180°"]] as const).map(([axis, text]) => (
          <button key={axis} type="button" disabled={!canTranslateTiles || !onMirrorSelectedTiles}
            onClick={act(() => onMirrorSelectedTiles?.(axis))}>{text}</button>
        ))}
      </div>
      <h3>Move or duplicate by tiles</h3>
      <div className="map-sheet-offset">
        <label>Across <input inputMode="text" aria-label="Selection horizontal tile offset" value={x}
          onChange={(event) => setX(event.target.value.trim())} /></label>
        <label>Down <input inputMode="text" aria-label="Selection vertical tile offset" value={y}
          onChange={(event) => setY(event.target.value.trim())} /></label>
      </div>
      <div className="map-sheet-buttons">
        <button type="button" disabled={!canTranslateTiles || !validOffset}
          onClick={act(() => onTranslateTiles(Number(x), Number(y), "move"))}>Move</button>
        <button type="button" disabled={!canTranslateTiles || !validOffset}
          onClick={act(() => onTranslateTiles(Number(x), Number(y), "copy"))}>Duplicate</button>
      </div>
      <h3>Other layers</h3>
      <div className="map-sheet-buttons">
        {others.map((layer) => (
          <button key={`copy${layer}`} type="button" disabled={!canTranslateTiles || !onCopySelectedTilesToLayer}
            onClick={act(() => onCopySelectedTilesToLayer?.(layer, preserveEmptyPaste ? "preserve" : "replace"))}>
            Copy to layer {layer + 1}</button>
        ))}
        {others.map((layer) => (
          <button key={`swap${layer}`} type="button" disabled={!canTranslateTiles}
            onClick={act(() => onSwapSelectedLayers(layer))}>Swap with layer {layer + 1}</button>
        ))}
      </div>
      <SheetSwitch label="Empty tiles leave the map as it is"
        note={tileClipboard ? `Copied: ${tileClipboard.width} × ${tileClipboard.height} tiles` : "Applies when pasting or copying between layers"}
        checked={preserveEmptyPaste} onChange={onPreserveEmptyPasteChange} />
    </BottomSheet>
  );
}

function ViewSheet({
  onClose, showLayers, selectedLayer, onToggleLayerVisibility, showGrid, setShowGrid, showEventPins,
  setShowEventPins, showCollisionOverlay, setShowCollisionOverlay, zoom, setZoom, onFitMap, onToggleNavigator,
}: Props & { onClose: () => void }) {
  return (
    <BottomSheet title="View options" onClose={onClose}>
      {([0, 1, 2] as const).map((layer) => (
        <SheetSwitch key={layer} label={`Layer ${layer + 1}`}
          note={layer === selectedLayer ? "The layer you are on always shows" : undefined}
          checked={showLayers[layer]} disabled={layer === selectedLayer}
          onChange={(visible) => onToggleLayerVisibility(layer, visible)} />
      ))}
      <SheetSwitch label="Grid" checked={showGrid} onChange={setShowGrid} />
      <SheetSwitch label="Events" checked={showEventPins} onChange={setShowEventPins} />
      <SheetSwitch label="Collision" note="Red edges block the player" checked={showCollisionOverlay}
        onChange={setShowCollisionOverlay} />
      <h3>Zoom</h3>
      <div className="map-sheet-zoom">
        <input type="range" aria-label="Map zoom" min="0.25" max="4" step="0.25" value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))} />
        <output>{Math.round(zoom * 100)}%</output>
      </div>
      <div className="map-sheet-buttons">
        <button type="button" onClick={() => setZoom(1)}>Actual size</button>
        {onFitMap && <button type="button" onClick={() => { onFitMap(); onClose(); }}>Fit whole map</button>}
        {onToggleNavigator && (
          <button type="button" onClick={() => { onClose(); onToggleNavigator(); }}>Go to tile…</button>
        )}
      </div>
    </BottomSheet>
  );
}

function SheetSwitch({ label, note, checked, disabled, onChange }: {
  label: string; note?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void;
}) {
  return (
    <label className="map-sheet-switch">
      <span>{label}{note && <small>{note}</small>}</span>
      <input type="checkbox" role="switch" aria-label={label} checked={checked} disabled={disabled}
        onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
