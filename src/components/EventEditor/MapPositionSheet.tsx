import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MapInfo, MapRenderData } from "../../types";
import { loadMap, loadTileset } from "../../services/tauriApi";
import { loadAllTilesetImages } from "../../services/imageLoader";
import { drawMapThumbnail } from "../../services/mapThumbnails";
import { useBackToClose } from "../../hooks/useBackToClose";
import { SearchSheet } from "../shared/SearchSheet";
import "./MapPositionSheet.css";

export interface MapPosition { mapId: number; x: number; y: number }

interface Props {
  projectPath: string;
  mapInfos?: Record<number, Pick<MapInfo, "name">>;
  start: MapPosition;
  /** Only positions on the starting map make sense, as for moving an event. */
  fixedMap?: boolean;
  onPick: (position: MapPosition) => void;
  onClose: () => void;
}

const ZOOMS = [8, 16, 24, 32, 48];
/** Stay well under what an Android WebView can hold in one canvas. */
const MAX_CANVAS_PIXELS = 12_000_000;

/** Choose a destination by tapping the map itself. */
export function MapPositionSheet({ projectPath, mapInfos, start, fixedMap = false, onPick, onClose }: Props) {
  const [position, setPosition] = useState(start);
  const [map, setMap] = useState<MapRenderData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(2);
  const [choosingMap, setChoosingMap] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useBackToClose(onClose);

  const { mapId, x, y } = position;
  const tile = ZOOMS[zoom];
  const name = mapInfos?.[mapId]?.name ?? `Map ${mapId}`;
  const maps = useMemo(() => Object.entries(mapInfos ?? {})
    .map(([id, info]) => ({ id: Number(id), name: info.name })).sort((a, b) => a.id - b.id), [mapInfos]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await loadMap(projectPath, mapId);
        const tileset = await loadTileset(projectPath, loaded.tileset_id);
        const images = await loadAllTilesetImages(projectPath, tileset.tileset_name, tileset.autotile_names);
        const canvas = canvasRef.current;
        if (cancelled || !canvas) return;
        const pixels = Math.min(32, Math.max(1, Math.floor(Math.sqrt(MAX_CANVAS_PIXELS / (loaded.width * loaded.height)))));
        canvas.width = loaded.width * pixels;
        canvas.height = loaded.height * pixels;
        const context = canvas.getContext("2d");
        if (context) drawMapThumbnail(context, loaded, images, pixels);
        setError(null);
        setMap(loaded);
      } catch (cause) {
        if (!cancelled) setError(`Could not open this map: ${String(cause)}`);
      }
    })();
    return () => { cancelled = true; };
  }, [projectPath, mapId]);

  // Keep the marker in the middle when the map opens or the zoom changes.
  const markerRef = useRef({ x, y });
  useEffect(() => { markerRef.current = { x, y }; }, [x, y]);
  useLayoutEffect(() => {
    const view = scrollRef.current;
    if (!view || !map) return;
    view.scrollLeft = (markerRef.current.x + 0.5) * tile - view.clientWidth / 2;
    view.scrollTop = (markerRef.current.y + 0.5) * tile - view.clientHeight / 2;
  }, [map, tile]);

  const ready = map?.id === mapId;
  const inside = ready && x < map.width && y < map.height;

  return createPortal(
    <div className="map-position" role="dialog" aria-modal="true" aria-label="Choose a position on the map">
      <header>
        <button type="button" onClick={onClose}>Cancel</button>
        {fixedMap ? <strong>{name}</strong> : (
          <button type="button" className="map-position-map" aria-label={`Map: ${name}. Choose another map`}
            onClick={() => setChoosingMap(true)}>{name} ▾</button>
        )}
        <button type="button" className="map-position-done" disabled={!inside} onClick={() => onPick(position)}>Use</button>
      </header>
      <div ref={scrollRef} className="map-position-view">
        <div className="map-position-map-area" style={map ? { width: map.width * tile, height: map.height * tile } : undefined}
          onClick={(event) => {
            if (!ready) return;
            const box = event.currentTarget.getBoundingClientRect();
            setPosition({
              mapId,
              x: Math.min(map.width - 1, Math.max(0, Math.floor((event.clientX - box.left) / tile))),
              y: Math.min(map.height - 1, Math.max(0, Math.floor((event.clientY - box.top) / tile))),
            });
          }}>
          <canvas ref={canvasRef} />
          {ready && map.events.map((event) => (
            <span key={event.id} className="map-position-event" title={event.name}
              style={{ left: event.x * tile, top: event.y * tile, width: tile, height: tile }} />
          ))}
          {inside && (
            <span className="map-position-marker" style={{ left: x * tile, top: y * tile, width: tile, height: tile }} />
          )}
        </div>
      </div>
      <footer>
        <span role="status">{error ?? (ready ? `Tile ${x}, ${y}${inside ? "" : " is off this map"}` : "Loading map…")}</span>
        <button type="button" aria-label="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
        <button type="button" aria-label="Zoom in" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
      </footer>
      {choosingMap && (
        <SearchSheet title="Choose map" items={maps} value={mapId} digits={3} onClose={() => setChoosingMap(false)}
          onPick={(id) => {
            setChoosingMap(false);
            if (id !== mapId) setPosition({ mapId: id, x: 0, y: 0 });
          }} />
      )}
    </div>,
    document.body,
  );
}
