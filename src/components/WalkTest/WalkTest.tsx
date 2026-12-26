import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MapInfo, MapRenderData } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { camera, drawWalk } from "../../services/walkTest/draw";
import { openWalkProject, type WalkProject } from "../../services/walkTest/project";
import { WalkWorld, type Direction, type WalkNote } from "../../services/walkTest/world";
import { readBooleanPanelPreference, writeBooleanPanelPreference } from "../../services/panelPreferences";
import { BottomSheet } from "../shared/BottomSheet";
import { WalkPad } from "./WalkPad";
import { WalkState } from "./WalkState";
import { WalkTalk } from "./WalkTalk";
import "./WalkTest.css";

export type WalkStart = "beginning" | { mapId: number; x: number; y: number };

interface Props {
  projectPath: string;
  mapInfos: Record<number, MapInfo>;
  /** The map open in the editor, whose tiles may not be saved yet. */
  edited: MapRenderData | null;
  start: WalkStart;
  onEditMap: (mapId: number) => void;
  onEditEvent: (mapId: number, eventId: number, name: string) => void;
  /** Carry on in the real game from here. */
  onPlay?: (at: { mapId: number; x: number; y: number }) => void;
  onClose: () => void;
}

const KEYS: Record<string, Direction> = {
  ArrowDown: 2, ArrowLeft: 4, ArrowRight: 6, ArrowUp: 8, KeyS: 2, KeyA: 4, KeyD: 6, KeyW: 8,
};
const SOUND_PREFERENCE = "essentials-studio:walk-test:sound";
/** How many tiles across to aim for, so a phone shows about what the game does. */
const TILES_ACROSS = 13;

/** Walk around the project's maps as the player. Nothing here changes the project. */
export function WalkTest({ projectPath, mapInfos, edited, start, onEditMap, onEditEvent, onPlay, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const whereRef = useRef<HTMLSpanElement>(null);
  const [run, setRun] = useState<{ world: WalkWorld; project: WalkProject } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<"menu" | "notes" | "state" | null>(null);
  const [sound, setSound] = useState(() => readBooleanPanelPreference(SOUND_PREFERENCE) ?? true);
  const soundRef = useRef(sound);
  const [placing, setPlacing] = useState(false);
  // The world changes by itself. This only counts the changes the buttons and text need to show.
  const [, setShown] = useState("");
  const redraw = useRef(true);
  const paused = useRef(false);
  const pressed = useRef({ pad: 0 as Direction | 0, keys: [] as Direction[], tapped: 0 as Direction | 0, run: false, runKey: false });
  useBackToClose(onClose);

  // What to open is settled when the test opens. Later edits elsewhere do not restart it.
  const opening = useRef({ mapInfos, edited, start });
  useEffect(() => {
    let current = true;
    let world: WalkWorld | null = null;
    let close = () => {};
    void (async () => {
      setRun(null);
      setFailed(null);
      try {
        const { mapInfos: infos, edited: map, start: from } = opening.current;
        const project = await openWalkProject(projectPath, infos, map, () => { redraw.current = true; },
          { on: soundRef.current, onSilent: (message) => { if (current) world?.note(message, false); } });
        close = () => project.music.close();
        if (!current) { close(); return; }
        world = new WalkWorld(project.setup);
        const place = from === "beginning" ? project.start : from;
        if (!await world.enter(place.mapId, place.x, place.y)) throw new Error(`Map ${place.mapId} does not exist.`);
        if (from !== "beginning") {
          const free = world.nearestFree(place.x, place.y);
          world.player.place(free.x, free.y);
        }
        if (current) setRun({ world, project });
      } catch (cause) {
        close();
        if (current) setFailed(cause instanceof Error ? cause.message : String(cause));
      }
    })();
    return () => { current = false; close(); };
  }, [projectPath, attempt]);

  // Quiet while the app is out of sight.
  useEffect(() => {
    if (!run) return;
    const look = () => run.project.music.setAway(document.hidden);
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [run]);

  useEffect(() => { paused.current = sheet !== null; }, [sheet]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!run || !canvas || !ctx) return;
    const { world, project } = run;
    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      // A whole number of screen pixels per game pixel keeps the art sharp.
      const scale = Math.max(1, Math.round(Math.min(width, height * 1.2) * ratio / (TILES_ACROSS * 32)));
      canvas.width = Math.ceil(width * ratio / scale);
      canvas.height = Math.ceil(height * ratio / scale);
      redraw.current = true;
    };
    resize();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    const again = () => { redraw.current = true; };
    canvas.addEventListener("contextrestored", again);
    document.addEventListener("visibilitychange", again);

    let last = performance.now(), version = -1, frame = 0, moving = false, shown = "";
    let request = requestAnimationFrame(function loop(now) {
      request = requestAnimationFrame(loop);
      const { pad, keys, tapped, run: button, runKey } = pressed.current;
      // A tap can start and end between two frames, and still has to count.
      pressed.current.tapped = 0;
      world.hold(paused.current ? 0 : pad || keys.at(-1) || tapped, button || runKey);
      if (!paused.current) world.update((now - last) / 1000);
      last = now;
      const water = Math.floor(now / 250) % 8;
      if (redraw.current || world.version !== version || (moving && water !== frame)) {
        redraw.current = false;
        version = world.version;
        frame = water;
        moving = drawWalk(ctx, world, project, frame);
        if (whereRef.current) whereRef.current.textContent = `${world.player.x}, ${world.player.y}`;
      }
      const next = JSON.stringify([world.ui, world.picked, world.notes.length, world.map.id, world.loading, world.runningEvent, world.surfing]);
      if (next !== shown) { shown = next; setShown(next); }
    });
    return () => {
      cancelAnimationFrame(request);
      observer?.disconnect();
      canvas.removeEventListener("contextrestored", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [run]);

  const world = run?.world;
  const act = useCallback(() => {
    if (paused.current || !world) return;
    // The number being typed is in the form, so A presses its OK.
    if (world.ui?.kind === "number") canvasRef.current?.parentElement?.querySelector<HTMLFormElement>("form.walk-talk")?.requestSubmit();
    else world.act();
  }, [world]);

  useEffect(() => {
    const typing = (event: KeyboardEvent) => (event.target as HTMLElement | null)?.matches?.("input, textarea, select");
    const down = (event: KeyboardEvent) => {
      if (typing(event) || paused.current || event.ctrlKey || event.metaKey || event.altKey) return;
      const held = pressed.current;
      const direction = KEYS[event.code];
      if (direction) { if (!event.repeat) { held.tapped = direction; held.keys = [...held.keys.filter((key) => key !== direction), direction]; } }
      else if (event.key === "Shift" || event.code === "KeyX") held.runKey = true;
      else if (["Enter", "Space", "KeyZ", "KeyC"].includes(event.code)) {
        // Let a focused choice or button take the key itself.
        if ((event.target as HTMLElement | null)?.closest?.("button")) return;
        if (!event.repeat) act();
      } else return;
      event.preventDefault();
      event.stopPropagation();
    };
    const up = (event: KeyboardEvent) => {
      const held = pressed.current;
      const direction = KEYS[event.code];
      if (direction) held.keys = held.keys.filter((key) => key !== direction);
      if (event.key === "Shift" || event.code === "KeyX") held.runKey = false;
    };
    const release = () => { pressed.current = { pad: 0, keys: [], tapped: 0, run: false, runKey: false }; };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", release);
    };
  }, [act]);

  const tapMap = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!world || !canvas) return;
    if (!placing) { if (world.ui) act(); return; }
    const box = canvas.getBoundingClientRect();
    const view = camera(world, canvas.width, canvas.height);
    const x = Math.floor(view.x + (event.clientX - box.left) / box.width * canvas.width / 32);
    const y = Math.floor(view.y + (event.clientY - box.top) / box.height * canvas.height / 32);
    if (world.drop(x, y)) setPlacing(false);
  };

  const problems = world?.notes.filter((note) => note.problem).length ?? 0;
  const mapName = world?.map ? world.map.name : "";
  const name = (note: WalkNote) => world?.map.id === note.mapId && note.eventId ? world.eventActor(note.eventId)?.event.name : undefined;

  return createPortal(
    <div className="walk-test" role="dialog" aria-modal="true" aria-label="Walk test">
      <header>
        <button type="button" aria-label="Close walk test" onClick={onClose}>×</button>
        <div className="walk-test-where"><strong>{mapName}</strong><span ref={whereRef} /></div>
        {world && world.notes.length > 0 && (
          <button type="button" className={problems ? "walk-test-notes is-problem" : "walk-test-notes"} onClick={() => setSheet("notes")}
            aria-label={`Notes (${world.notes.length})`}>{problems ? "!" : "i"}<small>{world.notes.length}</small></button>
        )}
        {world && <button type="button" aria-label="Walk test options" onClick={() => setSheet("menu")}>⋮</button>}
      </header>
      <div className="walk-test-stage">
        <canvas ref={canvasRef} onPointerDown={tapMap} aria-label="The map" />
        {!run && !failed && <p className="walk-test-status" role="status">Opening the map…</p>}
        {failed && (
          <div className="walk-test-status" role="alert">
            <p>{failed}</p>
            <button type="button" onClick={() => setAttempt((count) => count + 1)}>Try again</button>
          </div>
        )}
        {world?.loading && <p className="walk-test-status" role="status">Changing map…</p>}
        {placing && (
          <div className="walk-test-hint" role="status">Tap where you want to stand.
            <button type="button" onClick={() => setPlacing(false)}>Cancel</button></div>
        )}
        {world?.ui && <WalkTalk projectPath={projectPath} key={JSON.stringify(world.ui)} ui={world.ui} picked={world.picked} onAnswer={(answer) => world.answer(answer)} />}
        {world && (
          <WalkPad
            onDirection={(direction) => { pressed.current.pad = direction; if (direction) pressed.current.tapped = direction; }}
            onRun={(running) => { pressed.current.run = running; }}
            onAct={act}
          />
        )}
      </div>

      {world && sheet === "menu" && (
        <BottomSheet title="Walk test" onClose={() => setSheet(null)}>
          <label className="map-sheet-switch">
            <span>Walk through anything<small>Ignores walls, water and people</small></span>
            <input type="checkbox" role="switch" aria-label="Walk through anything" checked={world.ghost}
              onChange={(event) => { world.ghost = event.target.checked; setShown(`ghost ${world.ghost}`); }} />
          </label>
          <label className="map-sheet-switch">
            <span>Wild Pokémon<small>Appear by the game's own chances</small></span>
            <input type="checkbox" role="switch" aria-label="Wild Pokémon" checked={world.wild}
              onChange={(event) => { world.wild = event.target.checked; setShown(`wild ${world.wild}`); }} />
          </label>
          <label className="map-sheet-switch">
            <span>Music and sounds</span>
            <input type="checkbox" role="switch" aria-label="Music and sounds" checked={sound}
              onChange={(event) => {
                setSound(event.target.checked);
                soundRef.current = event.target.checked;
                writeBooleanPanelPreference(SOUND_PREFERENCE, event.target.checked);
                run.project.music.setOn(event.target.checked);
              }} />
          </label>
          <div className="walk-test-menu">
            {onPlay && <button type="button" onClick={() => onPlay({ mapId: world.map.id, x: world.player.x, y: world.player.y })}>Play the real game from here</button>}
            <button type="button" disabled={world.runningEvent !== null} onClick={() => { setPlacing(true); setSheet(null); }}>Move me somewhere else</button>
            <button type="button" onClick={() => setSheet("state")}>Switches and variables</button>
            {world.runningEvent !== null && (
              <button type="button" onClick={() => { world.stopEvent(); setSheet(null); }}>Stop the event that is running</button>
            )}
            <button type="button" onClick={() => { setSheet(null); setPlacing(false); setAttempt((count) => count + 1); }}>Start again</button>
            <button type="button" onClick={() => onEditMap(world.map.id)}>Edit this map</button>
          </div>
          <p className="walk-test-about">Battles, menus and most scripts are not part of a walk test. Nothing you do here is saved.</p>
        </BottomSheet>
      )}
      {world && sheet === "notes" && (
        <BottomSheet title="Notes" onClose={() => setSheet(null)}>
          <ul className="walk-test-note-list">
            {[...world.notes].sort((a, b) => Number(b.problem) - Number(a.problem)).map((note) => (
              <li key={`${note.mapId}/${note.eventId}/${note.text}`} className={note.problem ? "is-problem" : undefined}>
                <p>{note.text}</p>
                <small>{mapInfos[note.mapId]?.name ?? `Map ${note.mapId}`}{note.eventId ? `, event ${note.eventId}${name(note) ? ` “${name(note)}”` : ""}` : ""}</small>
                {note.eventId !== undefined && (
                  <button type="button" onClick={() => onEditEvent(note.mapId, note.eventId!, name(note) ?? `Event ${note.eventId}`)}>Edit event</button>
                )}
              </li>
            ))}
          </ul>
        </BottomSheet>
      )}
      {run && sheet === "state" && <WalkState world={run.world} project={run.project} onClose={() => setSheet(null)} />}
    </div>,
    document.body,
  );
}
