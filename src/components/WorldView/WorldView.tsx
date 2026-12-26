import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MapInfo } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { mergeConnections, parseConnections } from "../../services/mapConnections";
import type { MapThumbnailStore } from "../../services/mapThumbnails";
import { readPbsFiles, type PbsFileText } from "../../services/pbsFiles";
import { getMapProperties, writeRawPbsFile } from "../../services/tauriApi";
import { boundedAsyncMap } from "../../services/boundedAsyncMap";
import {
  bounds, covered, layOut, linksAt, moveMap, snap, type Size, type Spot, type WorldLink,
} from "../../services/worldLayout";
import { MapThumbnailImage } from "../MapTree/MapThumbnailImage";
import { SearchSheet } from "../shared/SearchSheet";
import "./WorldView.css";

interface Props {
  projectPath: string;
  mapInfos: Record<number, MapInfo>;
  thumbnails: MapThumbnailStore;
  currentMapId: number | null;
  onEditMap: (mapId: number) => void;
  onWalk: (mapId: number, x: number, y: number) => void;
  onClose: () => void;
}

interface View { x: number; y: number; zoom: number }
interface Moving { id: number; at: Spot; added: boolean }

const MAIN_FILE = "map_connections.txt";
const LEAST_ZOOM = 0.6, MOST_ZOOM = 24;
const clampZoom = (zoom: number) => Math.min(MOST_ZOOM, Math.max(LEAST_ZOOM, zoom));
const readLinks = (files: readonly PbsFileText[]): WorldLink[] =>
  files.flatMap(({ filename, text }) => parseConnections(text).map((link) => ({ ...link, file: filename })));

/** Every connected map in its place, to move between and join up. */
export function WorldView({ projectPath, mapInfos, thumbnails, currentMapId, onEditMap, onWalk, onClose }: Props) {
  const [files, setFiles] = useState<PbsFileText[] | null>(null);
  const [sizes, setSizes] = useState<ReadonlyMap<number, Size>>(new Map());
  const [spots, setSpots] = useState<ReadonlyMap<number, Spot>>(new Map());
  const [faults, setFaults] = useState<WorldLink[]>([]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [moving, setMoving] = useState<Moving | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [showFaults, setShowFaults] = useState(false);
  const [history, setHistory] = useState<PbsFileText[][]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, zoom: 4 });
  useBackToClose(() => { if (busy) return; if (moving) setMoving(null); else onClose(); });

  const links = useMemo(() => files ? readLinks(files) : [], [files]);
  const name = (id: number) => mapInfos[id]?.name ?? `Map ${id}`;

  const apply = useCallback(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const { x, y, zoom } = view.current;
    // Moving and zooming are separate layers, so a drag never redraws the maps.
    layer.parentElement!.style.transform = `translate(${x}px, ${y}px)`;
    if (layer.dataset.zoom === `${zoom}/${layer.childElementCount}`) return;
    layer.dataset.zoom = `${zoom}/${layer.childElementCount}`;
    layer.style.transform = `scale(${zoom})`;
    layer.style.setProperty("--zoom", String(zoom));
    // A name needs room to be worth reading.
    for (const map of layer.children) map.toggleAttribute("data-small", (map as HTMLElement).offsetWidth * zoom < 52);
  }, []);
  // Maps added since the last zoom need their names settled too.
  useLayoutEffect(apply);
  /** Zoom about a point on the stage. */
  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    const now = view.current, zoom = clampZoom(now.zoom * factor), by = zoom / now.zoom;
    view.current = { zoom, x: px - (px - now.x) * by, y: py - (py - now.y) * by };
    apply();
  }, [apply]);
  const show = useCallback((box: (Spot & Size) | null, most: number) => {
    const stage = stageRef.current;
    if (!stage || !box) return;
    const { clientWidth: width, clientHeight: height } = stage;
    const zoom = Math.min(most, clampZoom(Math.min((width - 24) / box.width, (height - 24) / box.height)));
    view.current = { zoom, x: (width - box.width * zoom) / 2 - box.x * zoom, y: (height - box.height * zoom) / 2 - box.y * zoom };
    apply();
  }, [apply]);

  const measure = useCallback(async (ids: Iterable<number>, known: ReadonlyMap<number, Size>) => {
    const missing = [...new Set(ids)].filter((id) => !known.has(id) && mapInfos[id]);
    const found = await boundedAsyncMap(missing, 4, async (id) => {
      const properties = await getMapProperties(projectPath, id).catch(() => null);
      return properties && [id, { width: properties.width, height: properties.height }] as const;
    });
    return new Map([...known, ...found.filter((one) => one !== null)]);
  }, [projectPath, mapInfos]);

  const opening = useRef(currentMapId);
  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        // A project with no connections yet may not have the file at all.
        const [read] = await readPbsFiles(projectPath, ["map_connections"]).catch(() => [[{ filename: MAIN_FILE, text: "" }]]);
        const all = readLinks(read);
        const measured = await measure(all.flatMap(({ map1, map2 }) => [map1, map2]), new Map());
        if (!current) return;
        const world = layOut(all, measured);
        setSizes(measured);
        setSpots(world.spots);
        setFaults(world.faults);
        setFiles(read);
        const here = opening.current;
        if (here !== null && world.spots.has(here)) setChosen(here);
      } catch (cause) {
        if (current) setProblem(`Could not open the world: ${String(cause)}`);
      }
    })();
    return () => { current = false; };
  }, [projectPath, measure]);

  // Start with everything in view, or around the open map in a very large world.
  const shown = useRef(false);
  useLayoutEffect(() => {
    if (!files || shown.current) return;
    shown.current = true;
    show(bounds(spots, sizes), 8);
    const here = opening.current, at = here === null ? undefined : spots.get(here), stage = stageRef.current;
    if (view.current.zoom < 1.5 && at && stage) {
      const size = sizes.get(here!)!;
      view.current = { zoom: 3, x: stage.clientWidth / 2 - (at.x + size.width / 2) * 3, y: stage.clientHeight / 2 - (at.y + size.height / 2) * 3 };
      apply();
    }
  }, [files, spots, sizes, show, apply]);

  const others = useMemo(() => {
    if (!moving) return spots;
    const rest = new Map(spots);
    rest.delete(moving.id);
    return rest;
  }, [spots, moving]);
  const blocked = moving ? covered(moving.id, moving.at, others, sizes) : [];
  const joins = useMemo(() => {
    const id = moving?.id ?? chosen, at = moving?.at ?? (chosen === null ? undefined : spots.get(chosen));
    return id === null || !at ? [] : linksAt(id, at, others, sizes);
  }, [moving, chosen, spots, others, sizes]);

  /** Write the connections, and remember what the files said before. */
  const save = async (next: WorldLink[], keep: ReadonlyMap<number, Spot>) => {
    if (!files) return;
    setBusy(true);
    setProblem(null);
    try {
      const [disk] = await readPbsFiles(projectPath, ["map_connections"]).catch(() => [files]);
      if (disk.some(({ filename, text }) => text !== files.find((file) => file.filename === filename)?.text)) {
        throw new Error("The connections were changed somewhere else. Close the world and open it again.");
      }
      const written = files.map(({ filename, text }) =>
        ({ filename, text: mergeConnections(text, next.filter(({ file = MAIN_FILE }) => file === filename)) }));
      for (const [index, file] of written.entries()) if (file.text !== files[index].text) await writeRawPbsFile(projectPath, file.filename, file.text);
      const world = layOut(readLinks(written), sizes, keep);
      setHistory((past) => [...past, files]);
      setFiles(written);
      setSpots(world.spots);
      setFaults(world.faults);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
      throw cause;
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    const before = history.at(-1);
    if (!before || !files) return;
    setBusy(true);
    setProblem(null);
    try {
      for (const [index, file] of before.entries()) if (file.text !== files[index].text) await writeRawPbsFile(projectPath, file.filename, file.text);
      const world = layOut(readLinks(before), sizes, spots);
      setHistory(history.slice(0, -1));
      setFiles(before);
      setSpots(world.spots);
      setFaults(world.faults);
      if (chosen !== null && !world.spots.has(chosen)) setChosen(null);
    } catch (cause) {
      setProblem(String(cause));
    } finally {
      setBusy(false);
    }
  };

  const finishMove = async () => {
    if (!moving || blocked.length || !joins.length) return;
    const wanted = joins.map((link) => ({ ...link, file: MAIN_FILE }));
    try {
      await save(moveMap(links, moving.id, wanted, sizes), new Map([...others, [moving.id, moving.at]]));
      setChosen(moving.id);
      setMoving(null);
    } catch { /* The message is on screen, and the map stays where it was put. */ }
  };
  const detach = async () => {
    if (chosen === null) return;
    const rest = new Map(spots);
    rest.delete(chosen);
    try { await save(moveMap(links, chosen, [], sizes), rest); setChosen(null); } catch { /* Shown on screen. */ }
  };

  const add = async (id: number) => {
    setAdding(false);
    const measured = await measure([id], sizes);
    const size = measured.get(id);
    if (!size) { setProblem(`${name(id)} could not be opened.`); return; }
    setSizes(measured);
    // Beside the chosen map, or in the middle of the view, and never on top of another.
    const stage = stageRef.current!, { x, y, zoom } = view.current;
    const beside = chosen === null ? undefined : spots.get(chosen);
    const at = beside ? { x: beside.x + measured.get(chosen!)!.width, y: beside.y }
      : { x: Math.round((stage.clientWidth / 2 - x) / zoom - size.width / 2), y: Math.round((stage.clientHeight / 2 - y) / zoom - size.height / 2) };
    for (let tries = 0; tries < 200 && covered(id, at, spots, measured).length; tries++) {
      const other = covered(id, at, spots, measured)[0];
      at.x = spots.get(other)!.x + measured.get(other)!.width;
    }
    setMoving({ id, at, added: true });
    // Once the buttons for moving have taken their room, show the map with its neighbour.
    const near = new Map<number, Spot>([[id, at], ...(beside ? [[chosen!, beside] as const] : [])]);
    requestAnimationFrame(() => requestAnimationFrame(() => show(bounds(near, measured), zoom)));
  };

  const nudge = useCallback((dx: number, dy: number) =>
    setMoving((now) => now && { ...now, at: { x: now.at.x + dx, y: now.at.y + dy } }), []);

  // Fingers and mouse: one drags the view or the map being moved, two zoom.
  const pointers = useRef(new Map<number, Spot>());
  const gesture = useRef<{ map: Spot | null; from: Spot; travelled: number; tapped: number | null }>({ map: null, from: { x: 0, y: 0 }, travelled: 0, tapped: null });
  const local = (event: { clientX: number; clientY: number }): Spot => {
    const box = stageRef.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const down = (event: React.PointerEvent) => {
    if (event.button > 0 || (event.target as HTMLElement).closest(".world-zoom")) return;
    const at = local(event);
    pointers.current.set(event.pointerId, at);
    stageRef.current!.setPointerCapture(event.pointerId);
    const map = (event.target as HTMLElement).closest<HTMLElement>("[data-map]");
    const id = map ? Number(map.dataset.map) : null;
    if (pointers.current.size === 1) gesture.current = { map: moving && id === moving.id ? { ...moving.at } : null, from: at, travelled: 0, tapped: id };
    else gesture.current = { ...gesture.current, map: null, tapped: null };
  };
  const drag = (event: React.PointerEvent) => {
    const before = pointers.current.get(event.pointerId);
    if (!before) return;
    const at = local(event), now = gesture.current;
    if (pointers.current.size >= 2) {
      const [other] = [...pointers.current].filter(([id]) => id !== event.pointerId).map(([, spot]) => spot);
      const was = Math.hypot(before.x - other.x, before.y - other.y), is = Math.hypot(at.x - other.x, at.y - other.y);
      view.current.x += (at.x - before.x) / 2;
      view.current.y += (at.y - before.y) / 2;
      zoomAt(was > 0 ? is / was : 1, (at.x + other.x) / 2, (at.y + other.y) / 2);
    } else {
      now.travelled = Math.max(now.travelled, Math.hypot(at.x - now.from.x, at.y - now.from.y));
      if (now.map && moving) {
        const { zoom } = view.current;
        const free = { x: now.map.x + (at.x - now.from.x) / zoom, y: now.map.y + (at.y - now.from.y) / zoom };
        // About a fingertip of pull, however far out the view is.
        const next = snap(moving.id, free, others, sizes, 14 / zoom);
        if (next.x !== moving.at.x || next.y !== moving.at.y) setMoving({ ...moving, at: next });
      } else {
        view.current.x += at.x - before.x;
        view.current.y += at.y - before.y;
        apply();
      }
    }
    pointers.current.set(event.pointerId, at);
  };
  const up = (event: React.PointerEvent) => {
    if (!pointers.current.delete(event.pointerId) || event.type !== "pointerup") return;
    const { travelled, tapped, map } = gesture.current;
    if (!moving && !map && travelled < 8 && pointers.current.size === 0) setChosen(tapped);
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = stage.getBoundingClientRect();
      zoomAt(Math.exp(-event.deltaY * 0.0015), event.clientX - box.left, event.clientY - box.top);
    };
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => stage.removeEventListener("wheel", wheel);
  }, [zoomAt]);
  useEffect(() => {
    if (!moving) return;
    const steps: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const key = (event: KeyboardEvent) => { const by = steps[event.key]; if (by) { event.preventDefault(); nudge(...by); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [moving, nudge]);

  const drawn = moving ? [...others, [moving.id, moving.at] as const] : [...spots];
  const joinedNames = [...new Set(joins.map(({ map2 }) => name(map2)))];
  const free = useMemo(() => Object.entries(mapInfos).map(([id, info]) => ({ id: Number(id), name: info.name }))
    .filter(({ id }) => !spots.has(id)).sort((a, b) => a.id - b.id), [mapInfos, spots]);
  const list = (words: string[]) => words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

  return createPortal(
    <div className="world-view" role="dialog" aria-modal="true" aria-label="World view">
      <header>
        <button type="button" className="world-close" aria-label="Close world view" disabled={busy} onClick={onClose}>×</button>
        <h2>World</h2>
        {history.length > 0 && !moving && <button type="button" disabled={busy} onClick={() => void undo()}>Undo</button>}
        <button type="button" disabled={!files || busy || moving !== null} onClick={() => setAdding(true)}>+ Add a map</button>
      </header>
      {faults.length > 0 && !moving && (
        <div className="world-faults" role="status">
          <button type="button" aria-expanded={showFaults} onClick={() => setShowFaults(!showFaults)}>
            {faults.length === 1 ? "1 connection does not work" : `${faults.length} connections do not work`} <span aria-hidden="true">{showFaults ? "▴" : "▾"}</span>
          </button>
          {showFaults && (
            <ul>
              {faults.map((link, index) => {
                const lost = [link.map1, link.map2].find((id) => !mapInfos[id]);
                return (
                  <li key={index}>
                    <span>{lost ? `Map ${lost} does not exist, but ${name(lost === link.map1 ? link.map2 : link.map1)} connects to it.`
                      : `${name(link.map1)} and ${name(link.map2)} do not line up with the maps around them.`}</span>
                    <button type="button" disabled={busy} onClick={() => void save(links.filter((one) => one !== link && !(one.line === link.line && one.file === link.file)), spots).catch(() => {})}>Remove</button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      <div ref={stageRef} className="world-stage" onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up}
        onDoubleClick={() => { if (chosen !== null && !moving) onEditMap(chosen); }}>
        <div className="world-pan"><div ref={layerRef} className="world-layer">
          {drawn.map(([id, { x, y }]) => {
            const { width, height } = sizes.get(id)!;
            const active = id === (moving?.id ?? chosen);
            return (
              <button key={id} type="button" data-map={id} aria-label={name(id)} aria-pressed={active}
                className={`world-map${active ? " is-chosen" : ""}${moving?.id === id ? blocked.length ? " is-blocked" : " is-moving" : ""}`}
                style={{ left: x, top: y, width, height }} onClick={(event) => { if (event.detail === 0 && !moving) setChosen(id); }}>
                <MapThumbnailImage store={thumbnails} mapId={id} />
                <span className="world-map-name" style={{ maxWidth: `calc(${width}px * var(--zoom, 4) - 6px)` }}>{name(id)}</span>
              </button>
            );
          })}
        </div></div>
        {!files && !problem && <p className="world-status" role="status">Laying out the maps…</p>}
        {files && drawn.length === 0 && <p className="world-status">No maps are joined up yet. Add two maps and put their edges together, and the player can walk from one to the other.</p>}
        <div className="world-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => zoomAt(1.5, stageRef.current!.clientWidth / 2, stageRef.current!.clientHeight / 2)}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.5, stageRef.current!.clientWidth / 2, stageRef.current!.clientHeight / 2)}>−</button>
          <button type="button" aria-label="Show everything" onClick={() => show(bounds(new Map(drawn), sizes), 8)}>⤢</button>
        </div>
      </div>
      {(moving || chosen !== null || problem) && (
        <footer>
          {problem && <p className="is-problem" role="alert">{problem}</p>}
          {moving ? (
            <>
              <div className="world-about">
                <strong>{name(moving.id)}</strong>
                <span role="status">{blocked.length ? `On top of ${list(blocked.map(name))}`
                  : joinedNames.length ? `Joins ${list(joinedNames)}` : "Drag it until its edge touches another map"}</span>
              </div>
              <div className="world-actions">
                <div className="world-nudge" role="group" aria-label="Move one tile">
                  <button type="button" aria-label="Left one tile" onClick={() => nudge(-1, 0)}>←</button>
                  <button type="button" aria-label="Up one tile" onClick={() => nudge(0, -1)}>↑</button>
                  <button type="button" aria-label="Down one tile" onClick={() => nudge(0, 1)}>↓</button>
                  <button type="button" aria-label="Right one tile" onClick={() => nudge(1, 0)}>→</button>
                </div>
                <button type="button" disabled={busy} onClick={() => { setMoving(null); setProblem(null); }}>Cancel</button>
                <button type="button" className="is-main" disabled={busy || blocked.length > 0 || joins.length === 0} onClick={() => void finishMove()}>{busy ? "Saving…" : "Put here"}</button>
              </div>
            </>
          ) : chosen !== null && spots.has(chosen) && (
            <>
              <div className="world-about"><strong>{name(chosen)}</strong>
                <span>Map {chosen}, {sizes.get(chosen)!.width} × {sizes.get(chosen)!.height}{joinedNames.length ? `. Joins ${list(joinedNames)}` : ""}</span></div>
              <div className="world-actions">
                <button type="button" className="is-main" disabled={busy} onClick={() => onEditMap(chosen)}>Edit map</button>
                <button type="button" disabled={busy} onClick={() => onWalk(chosen, Math.floor(sizes.get(chosen)!.width / 2), Math.floor(sizes.get(chosen)!.height / 2))}>Walk here</button>
                <button type="button" disabled={busy} onClick={() => setMoving({ id: chosen, at: { ...spots.get(chosen)! }, added: false })}>Move</button>
                <button type="button" disabled={busy} onClick={() => void detach()}>Take out</button>
              </div>
            </>
          )}
        </footer>
      )}
      {adding && <SearchSheet title="Add a map" items={free} value={-1} digits={3} onPick={(id) => void add(id)} onClose={() => setAdding(false)} />}
    </div>,
    document.body,
  );
}
