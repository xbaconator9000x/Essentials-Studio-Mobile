import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useEditorRegistration } from "../../context/ProjectSaveContext";
import { useBackToClose } from "../../hooks/useBackToClose";
import { useStep } from "../../hooks/useStep";
import { cleanName, listAssets } from "../../services/assets";
import { confirmEditor } from "../../services/editorDialog";
import { blank, contents, resize, toPng, type Pixels } from "../../services/pokemonArt";
import { exportSpritePng } from "../../services/spriteExport";
import { adjust, coloursIn, consoleColour, fitLimit, LIMITS, light, shaded, strays, swapColours } from "../../services/workshop/colours";
import { forgetDraft, keepDraft } from "../../services/workshop/drafts";
import { nearestShiny, readFrom, savePicture, type Opened } from "../../services/workshop/files";
import { frameArea, frameName, framesOf, kindOf, shinyPath } from "../../services/workshop/kinds";
import { activeLayer, addLayer, flat, Steps, toFile, withEvery, withLayer, type Picture } from "../../services/workshop/picture";
import { areaBetween, box, brushed, clear, colourAt, copyOf, cut, hex, inside, lay, line, outline, oval, put, resizeCanvas, sameColour, shift, turn, whole, type Area, type Point } from "../../services/workshop/pixels";
import { keepSettings, readSettings, type Settings } from "../../services/workshop/settings";
import { BottomSheet } from "../shared/BottomSheet";
import { TextPrompt } from "../shared/TextPrompt";
import { ColourSheet, ShinySheet } from "./ColourSheet";
import { Icon, type IconName } from "./icons";
import { Moving, PreviewSheet } from "./PreviewSheet";
import { EditSheet, FileSheet, FrameSheet, GuideSheet, LayerSheet, SizeSheet, type Change, type Tint } from "./Sheets";
import { Thumb } from "./Thumb";
import { WorkshopCanvas, type CanvasHandle, type Trace } from "./WorkshopCanvas";

type Tool = "pencil" | "eraser" | "fill" | "shape" | "shade" | "select";
type Shape = "line" | "box" | "oval";
type Sheet = "colours" | "layers" | "shiny" | "edit" | "guides" | "preview" | "size" | "file" | "copy" | "leaving" | "odd" | "frames";
const TOOLS: readonly [Tool, string, string][] = [["pencil", "Pencil", "b"], ["eraser", "Eraser", "e"], ["fill", "Fill", "g"], ["shape", "Shape", "u"], ["shade", "Shade", "s"], ["select", "Select", "m"]];
/** Lifted off the drawing, to be put down somewhere. */
interface Lifted { piece: Pixels; x: number; y: number; under: Pixels }
/** Between pictures as well, so that one can be copied into another. */
let clipboard: Pixels | null = null;

interface Stroke { before: Pixels; live: Pixels; points: Point[]; done: Set<number>; start: Point; last: Point; palette: number[] }

/** Drawing one picture. */
export function WorkshopEditor({ projectPath, path, opened, exists, onLeave, onSaved, onCopied, onUse }: {
  projectPath: string;
  /** Under Graphics. */
  path: string;
  opened: Opened;
  /** Whether the game has this file yet. */
  exists: boolean;
  onLeave: () => void;
  onSaved: () => void;
  onCopied: (path: string) => void;
  /** Take the drawing instead of saving it into the game. */
  onUse?: (image: Pixels, shiny: Pixels | null) => void;
}) {
  const kind = kindOf(path), name = path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
  const [picture, setPicture] = useState(opened.picture);
  const [scale, setScale] = useState(opened.scale);
  const [dirty, setDirty] = useState(opened.dirty);
  const [settings, setSettings] = useState<Settings>(() => ({ ...readSettings(), ...(opened.limit ? { limit: opened.limit } : {}) }));
  const [tool, setTool] = useState<Tool>("pencil");
  const [moving, setMoving] = useState(false);
  /** The next tap picks up a colour. The tool underneath stays as it was. */
  const [picking, setPicking] = useState(false);
  const [size, setSize] = useState(1);
  const [shape, setShape] = useState<Shape>("line");
  const [filled, setFilled] = useState(false);
  const [darker, setDarker] = useState(true);
  const [everywhere, setEverywhere] = useState(false);
  const [mirror, setMirror] = useState({ across: false, down: false });
  const [frame, setFrame] = useState<number | null>(null);
  const [showShiny, setShowShiny] = useState(false);
  const [odd, setOdd] = useState(opened.oddShiny);
  const [selection, setSelection] = useState<Area | null>(null);
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [tint, setTint] = useState<Tint | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [kept, setKept] = useState<number[]>([]);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [inGame, setInGame] = useState(exists);
  const [steps] = useState(() => new Steps());
  const canvas = useRef<CanvasHandle>(null);
  const stroke = useRef<Stroke | null>(null);
  const drag = useRef<{ from: Point; at: Point | null } | null>(null);
  const base = useRef(opened.base);

  const limit = LIMITS.find(({ id }) => id === settings.limit) ?? LIMITS[LIMITS.length - 1];
  const frames = useMemo(() => framesOf(path, picture.width, picture.height), [path, picture.width, picture.height]);
  const many = frames.across * frames.down;
  const area = useMemo(() => frame === null || frame >= many ? whole({ width: picture.width, height: picture.height }) : frameArea(frame, frames, picture.width, picture.height), [frame, frames, many, picture.width, picture.height]);
  const layer = activeLayer(picture);
  const together = useMemo(() => flat(picture), [picture]);
  const used = useMemo(() => coloursIn(together), [together]);
  /** For one tap: what is drawn with most, when there are more than fit. */
  const palette = useMemo(() => {
    const most = used.length > 64 ? [...used].sort((a, b) => b.count - a.count).slice(0, 64) : used;
    return [...new Set([...most.map((one) => one.colour), ...kept])].sort((a, b) => light(a) - light(b));
  }, [used, kept]);
  const slips = useMemo(() => strays(used), [used]);
  const [colour, setColour] = useState(() => used.length ? used.reduce((most, one) => one.count > most.count ? one : most).colour : 0x202028);
  const shiny = picture.shiny;
  const shinyFile = shinyPath(path);

  /** The active layer with whatever is lifted, or being tried out, in place. */
  const trying = useMemo(() => {
    if (lifted) { const next = copyOf(lifted.under); lay(tint ? adjust(lifted.piece, whole(lifted.piece), tint) : lifted.piece, next, lifted.x, lifted.y, area); return next; }
    return tint ? adjust(layer.image, selection ?? area, tint) : null;
  }, [lifted, tint, layer.image, selection, area]);
  const shown = useMemo(() => {
    const image = trying ? flat(picture, trying) : together;
    return showShiny && shiny ? swapColours(image, shiny) : image;
  }, [trying, together, picture, showShiny, shiny]);

  /** Several changes can follow each other before the screen is drawn again. */
  const current = useRef(picture);
  const change = useCallback((next: Picture) => {
    if (next === current.current) return;
    steps.keep(current.current);
    current.current = next;
    setPicture(next);
    setDirty(true);
    setNote(null);
  }, [steps]);
  /** Put down what is lifted. Returns the picture with it in. */
  const settle = () => {
    if (!lifted || !trying) return picture;
    const next = withLayer(picture, trying);
    change(next);
    setLifted(null);
    setSelection(null);
    return next;
  };
  const goTo = (next: Picture | null) => {
    if (!next) return;
    current.current = next;
    setPicture(next);
    setDirty(true);
    if (!next.shiny) setShowShiny(false);
  };
  const undo = () => { if (stroke.current) return; if (lifted) { setLifted(null); setSelection(null); return; } setSelection(null); goTo(steps.back(picture)); };
  const redo = () => { if (stroke.current || lifted) return; setSelection(null); goTo(steps.forward(picture)); };
  const chooseTool = (next: Tool) => { settle(); setSelection(null); setMoving(false); setPicking(false); setTool(next); };
  const choosePick = () => { settle(); setMoving(false); setPicking(!picking); };
  /** The step before or after, going round at the ends. */
  const turnFrame = (by: number) => chooseFrame(frame === null ? (by > 0 ? 0 : many - 1) : (frame + by + many) % many);
  const chooseFrame = (next: number | null) => { settle(); setSelection(null); setFrame(next); };
  const choose = (next: number) => setColour(limit.console ? consoleColour(next) : next);
  const configure = (next: Settings) => { setSettings(next); keepSettings(next); };

  // A phone may close the app at any time, so what is drawn is put away as it goes.
  const latest = useRef({ picture, scale, limit: limit.id, dirty });
  latest.current = { picture, scale, limit: limit.id, dirty };
  const thrownAway = useRef(false);
  const putAway = useCallback(async () => {
    const { picture, scale, limit, dirty } = latest.current;
    if (dirty && !onUse && !thrownAway.current) return keepDraft(projectPath, path, { picture, scale, limit, base: base.current, saved: false });
  }, [projectPath, path, onUse]);
  useEffect(() => { const timer = window.setTimeout(() => void putAway(), 700); return () => window.clearTimeout(timer); }, [picture, scale, putAway]);
  useEffect(() => {
    const hidden = () => { if (document.visibilityState === "hidden") void putAway(); };
    document.addEventListener("visibilitychange", hidden);
    return () => { document.removeEventListener("visibilitychange", hidden); void putAway(); };
  }, [putAway]);

  const save = async (): Promise<boolean> => {
    if (busy) return false;
    const now = settle();
    if (onUse) {
      const image = toFile(flat(now), scale);
      onUse(image, now.shiny && now.shiny.size ? swapColours(image, now.shiny) : null);
      return true;
    }
    setBusy(true);
    try {
      base.current = await savePicture(projectPath, path, now, scale, limit.id);
      setDirty(false);
      setInGame(true);
      if (now.shiny) setOdd(0);
      setNote({ text: now.shiny && shinyFile ? "Saved into the game, with its shiny." : "Saved into the game." });
      onSaved();
      return true;
    } catch (cause) {
      setNote({ text: `It could not be saved. ${cause instanceof Error ? cause.message : String(cause)}`, bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const throwAway = () => { thrownAway.current = true; return forgetDraft(projectPath, path); };
  useEditorRegistration(`workshop:${path}`, async () => { if (!await save()) throw new Error(`${name} could not be saved`); }, () => { void throwAway(); }, dirty && !onUse);
  const leave = () => {
    if (busy) return;
    if (!dirty && !lifted) onLeave();
    else setSheet("leaving");
  };
  useBackToClose(() => { if (lifted || selection) { settle(); setSelection(null); } else leave(); }, sheet === null);

  /** Colour of a pixel with every layer on, while drawing. */
  const liveColour = (live: Pixels) => {
    const images = picture.layers.filter(({ visible }) => visible).map((one) => one.id === layer.id ? live : one.image).reverse();
    return (x: number, y: number) => {
      for (const image of images) { const found = colourAt(image, x, y); if (found !== null) return showShiny && shiny ? shiny.get(found) ?? found : found; }
      return null;
    };
  };
  const pick = (point: Point) => {
    if (!inside(area, point.x, point.y)) return;
    const found = colourAt(together, point.x, point.y);
    if (found === null) return;
    setColour(found);
    setPicking(false);
    if (tool !== "pencil" && tool !== "fill" && tool !== "shape") setTool("pencil");
    setNote({ text: `Picked up ${hex(found)}.` });
  };
  const paint = (points: readonly Point[]) => {
    const now = stroke.current!;
    const ink = brushed(points, size, area, mirror);
    for (const { x, y } of ink) {
      if (tool === "eraser") put(now.live, x, y, null);
      else if (tool === "pencil") put(now.live, x, y, colour);
      else {
        const at = y * now.live.width + x, old = colourAt(now.live, x, y);
        if (old === null || now.done.has(at)) continue;
        now.done.add(at);
        put(now.live, x, y, shaded(old, now.palette, darker));
      }
    }
    canvas.current?.touch(ink, liveColour(now.live));
  };
  const drawShape = (to: Point) => {
    const now = stroke.current!;
    const make = shape === "line" ? line(now.start, to) : shape === "box" ? box(now.start, to, filled) : oval(now.start, to, filled);
    const old = now.points;
    for (const { x, y } of old) put(now.live, x, y, null);
    for (const { x, y } of old) now.live.data.set(now.before.data.subarray((y * now.before.width + x) * 4, (y * now.before.width + x) * 4 + 4), (y * now.live.width + x) * 4);
    now.points = brushed(make, size, area, mirror);
    for (const { x, y } of now.points) put(now.live, x, y, colour);
    canvas.current?.touch([...old, ...now.points], liveColour(now.live));
  };
  const hold = (point: Point): Point => ({ x: Math.max(area.x, Math.min(area.x + area.width - 1, point.x)), y: Math.max(area.y, Math.min(area.y + area.height - 1, point.y)) });

  const begin = (point: Point) => {
    if (busy) return;
    setNote(null);
    if (tool === "select") {
      const held = lifted ? { x: lifted.x, y: lifted.y, width: lifted.piece.width, height: lifted.piece.height } : selection;
      if (held && inside(held, point.x, point.y)) { drag.current = { from: point, at: { x: held.x, y: held.y } }; return; }
      settle();
      setSelection(null);
      drag.current = { from: hold(point), at: null };
      return;
    }
    if (!layer.visible) { setNote({ text: `${layer.name} is hidden. Show it under Layers to draw on it.`, bad: true }); return; }
    const live = copyOf(layer.image);
    stroke.current = { before: layer.image, live, points: [], done: new Set(), start: point, last: point, palette: used.map((one) => one.colour) };
    if (tool === "fill") return;
    if (tool === "shape") drawShape(point);
    else paint([point]);
  };
  const move = (point: Point) => {
    if (drag.current) {
      const { from, at } = drag.current;
      if (!at) { setSelection(areaBetween(from, hold(point))); return; }
      const x = at.x + point.x - from.x, y = at.y + point.y - from.y;
      if (lifted) setLifted({ ...lifted, x, y });
      else if (selection && (x !== selection.x || y !== selection.y)) lift(selection, x, y);
      return;
    }
    const now = stroke.current;
    if (!now || (point.x === now.last.x && point.y === now.last.y)) return;
    if (tool === "shape") drawShape(point);
    else if (tool !== "fill") paint(line(now.last, point).slice(1));
    now.last = point;
  };
  const end = (point: Point) => {
    if (drag.current) { drag.current = null; return; }
    const now = stroke.current;
    if (!now) return;
    if (tool === "fill") {
      for (const { x, y } of sameColour(layer.image, point, area, !everywhere)) put(now.live, x, y, colour);
    }
    stroke.current = null;
    change(withLayer(picture, now.live));
  };
  const cancel = () => {
    drag.current = null;
    const now = stroke.current;
    stroke.current = null;
    if (now) canvas.current?.renew();
  };

  const lift = (part: Area, x = part.x, y = part.y) => {
    const under = copyOf(layer.image);
    clear(under, part);
    setLifted({ piece: cut(layer.image, part), x, y, under });
    setSelection(part);
  };
  /** What the changes in the Edit sheet are made to. */
  const part = useMemo(() => {
    if (!lifted) return selection ?? area;
    const x = Math.max(area.x, lifted.x), y = Math.max(area.y, lifted.y);
    const width = Math.min(area.x + area.width, lifted.x + lifted.piece.width) - x, height = Math.min(area.y + area.height, lifted.y + lifted.piece.height) - y;
    return width > 0 && height > 0 ? { x, y, width, height } : area;
  }, [lifted, selection, area]);
  const where = lifted || selection ? "the selection" : frame === null ? many > 1 ? "every step" : name : frameName(frame, frames);
  const turnPiece = (how: "across" | "down" | "right" | "left") => {
    if (lifted || (selection && (how === "right" || how === "left"))) {
      const from = lifted ?? { piece: cut(layer.image, part), x: part.x, y: part.y, under: (() => { const next = copyOf(layer.image); clear(next, part); return next; })() };
      const piece = turn(from.piece, how);
      setLifted({ ...from, piece, x: from.x + Math.floor((from.piece.width - piece.width) / 2), y: from.y + Math.floor((from.piece.height - piece.height) / 2) });
      setSelection(part);
      return;
    }
    const next = copyOf(layer.image);
    // Every step is turned where it is: flipping a whole sheet would walk backwards.
    const parts = selection || frame !== null || many === 1 ? [part] : Array.from({ length: many }, (_, index) => frameArea(index, frames, picture.width, picture.height));
    for (const one of parts) { const piece = turn(cut(layer.image, one), how); clear(next, one); lay(piece, next, one.x, one.y); }
    change(withLayer(picture, next));
  };
  const edit = (what: Change) => {
    if (what === "across" || what === "down" || what === "right" || what === "left") { turnPiece(what); return; }
    if (what === "copy") { clipboard = lifted?.piece ?? cut(selection || picture.layers.length > 1 ? layer.image : together, part); setNote({ text: "Copied." }); setSheet(null); return; }
    if (what === "paste") {
      if (!clipboard) return;
      const now = activeLayer(settle()).image;
      setTool("select");
      const at = { x: area.x + Math.floor((area.width - clipboard.width) / 2), y: area.y + Math.max(0, Math.floor((area.height - clipboard.height) / 2)) };
      setLifted({ piece: clipboard, ...at, under: copyOf(now) });
      setSelection({ ...at, width: clipboard.width, height: clipboard.height });
      setSheet(null);
      setNote({ text: "Drag it into place, then tap beside it." });
      return;
    }
    if (what === "clear" && lifted) { change(withLayer(picture, lifted.under)); setLifted(null); setSelection(null); return; }
    const now = lifted ? settle() : picture, from = activeLayer(now).image;
    const parts = selection || frame !== null || many === 1 ? [part] : Array.from({ length: many }, (_, index) => frameArea(index, frames, now.width, now.height));
    let next = copyOf(from);
    const nudge = { "nudge-left": [-1, 0], "nudge-right": [1, 0], "nudge-up": [0, -1], "nudge-down": [0, 1] }[what as string];
    if (nudge) for (const one of parts) next = shift(next, one, nudge[0], nudge[1]);
    else if (what === "outline") for (const one of parts) next = outline(next, one, colour);
    else if (what === "clear") clear(next, part);
    else if (what === "before" && frame !== null) {
      const row = Math.floor(frame / frames.across) * frames.across;
      const piece = cut(from, frameArea(row + (frame - row + frames.across - 1) % frames.across, frames, now.width, now.height));
      clear(next, area);
      lay(piece, next, area.x, area.y);
    } else if (what === "mirror-left") for (let step = 0; step < 4; step++) {
      const to = frameArea(8 + step, frames, now.width, now.height);
      clear(next, to);
      lay(turn(cut(from, frameArea(4 + step, frames, now.width, now.height)), "across"), next, to.x, to.y);
    }
    change(withLayer(now, next));
  };
  const recolour = (table: ReadonlyMap<number, number>, shinyToo = (to: number) => to) => {
    if (!table.size) return;
    const next = withEvery(settle(), (image) => swapColours(image, table));
    let swaps = next.shiny;
    if (swaps) {
      // A colour joined to another takes on that one's shiny. A colour changed for a new one brings its own.
      const moved = new Map<number, number>(), stays = new Set(used.map((one) => one.colour).filter((one) => !table.has(one)));
      swaps.forEach((to, from) => { const now = table.get(from) ?? from; if (from === now || !(stays.has(now) || moved.has(now))) moved.set(now, shinyToo(to)); });
      swaps = moved;
    }
    change({ ...next, shiny: swaps });
    if (table.has(colour)) setColour(table.get(colour)!);
    setKept(kept.filter((one) => !table.has(one)));
  };
  const joinShiny = async () => {
    const swaps = await nearestShiny(projectPath, path, together, scale);
    change({ ...picture, shiny: swaps });
    setOdd(0);
    setShowShiny(true);
    setSheet("shiny");
  };
  const openShiny = () => {
    settle();
    if (shiny) { if (showShiny) setShowShiny(false); else { setShowShiny(true); setSheet("shiny"); } }
    else if (odd) setSheet("odd");
    else void joinShiny();
  };
  const addPicture = async (file: File) => {
    try {
      const image = await readFrom(file, area);
      const now = settle(), sheetSized = blank(now.width, now.height);
      const at = { x: area.x + Math.floor((area.width - image.width) / 2), y: area.y + area.height - image.height };
      change(addLayer(now, sheetSized));
      setTool("select");
      setLifted({ piece: image, ...at, under: sheetSized });
      setSelection({ ...at, width: image.width, height: image.height });
      setSheet(null);
      setNote({ text: "It is on a layer of its own. Drag it into place, then tap beside it." });
    } catch (cause) { setNote({ text: (cause as Error).message, bad: true }); setSheet(null); }
  };
  const resizeTo = (width: number, height: number, by: number) => {
    const next = withEvery(settle(), (image) => {
      const same = by === scale ? image : resize(image, Math.max(1, Math.round(image.width * scale / by)), Math.max(1, Math.round(image.height * scale / by)));
      return same.width === width && same.height === height ? same : resizeCanvas(same, width, height);
    });
    if (by !== scale) {
      // Going back would leave the drawing at the wrong size, so this cannot be gone back from.
      steps.forget();
      setScale(by);
      current.current = next;
      setPicture(next);
      setDirty(true);
    } else change(next);
    setFrame(null);
    setSelection(null);
    setSheet(null);
  };
  const saveCopy = async (typed: string) => {
    setSheet(null);
    const called = cleanName(typed.replace(/\.png$/i, "")), to = `${path.slice(0, path.lastIndexOf("/"))}/${called}.png`;
    if (!called) return;
    setBusy(true);
    try {
      const there = (await listAssets(projectPath)).some((asset) => asset.path.toLowerCase().replace(/\.[^.]+$/, "") === `graphics/${to}`.toLowerCase().replace(/\.png$/, ""));
      if (there && !await confirmEditor(`Replace ${called}? This cannot be undone.`)) return;
      await savePicture(projectPath, to, settle(), scale, limit.id);
      onSaved();
      // The work went into the copy, so the first one stays as the game has it.
      if (dirty) await throwAway();
      onCopied(to);
    } catch (cause) {
      setNote({ text: String(cause instanceof Error ? cause.message : cause), bad: true });
    } finally { setBusy(false); }
  };
  const send = async () => {
    setSheet(null);
    try {
      const how = await exportSpritePng(toPng(toFile(flat(settle()), scale)), name);
      if (how !== "cancelled") setNote({ text: how === "saved" ? "Saved to your files." : "Check your downloads." });
    } catch (cause) { setNote({ text: String(cause instanceof Error ? cause.message : cause), bad: true }); }
  };

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (sheet || (event.target as HTMLElement).closest?.("input,select,textarea")) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.metaKey) {
        if (key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
        else if (key === "y") { event.preventDefault(); redo(); }
        else if (key === "s") { event.preventDefault(); void save(); }
        else if (key === "c") edit("copy");
        else if (key === "v" && clipboard) edit("paste");
        return;
      }
      const found = TOOLS.find(([, , letter]) => letter === key);
      if (found) chooseTool(found[0]);
      else if (key === "+" || key === "=") canvas.current?.zoomBy(1.25);
      else if (key === "-") canvas.current?.zoomBy(0.8);
      else if (key === "0") canvas.current?.fit();
      else if (key === "h") { setPicking(false); setMoving(!moving); }
      else if (key === "i") choosePick();
      else if (key === "[") setSize(Math.max(1, size - 1));
      else if (key === "]") setSize(Math.min(8, size + 1));
      else if ((key === "delete" || key === "backspace") && (selection || lifted)) edit("clear");
      else if (key === "enter" && lifted) settle();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  const row = frame === null ? 0 : Math.floor(frame / frames.across);
  const step = useStep(200, many > 1);
  const ghost = settings.ghost && frame !== null && frames.across > 1 ? frameArea(row * frames.across + (frame - row * frames.across + frames.across - 1) % frames.across, frames, picture.width, picture.height) : null;
  const little = Math.max(0.02, Math.min(2, 48 / Math.max(picture.width / frames.across, picture.height / frames.down)));
  const sized = tool === "pencil" || tool === "eraser" || tool === "shape" || tool === "shade";
  const over = used.length > limit.colours;
  const actions: [Sheet, IconName, string][] = [["layers", "layers", "Layers"], ["edit", "edit", "Edit"], ["guides", "guides", "Guides"]];

  return (
    <div className="workshop-editor">
      <header>
        <button type="button" className="workshop-close" aria-label="Leave this picture" onClick={leave}>‹</button>
        <button type="button" className="workshop-name" aria-label={`${name}, options`} onClick={() => setSheet("file")}><strong>{name}</strong><small>{dirty ? "Not saved" : kind.name}</small></button>
        <button type="button" aria-label="Undo" disabled={!steps.canGoBack && !lifted} onClick={undo}><Icon name="undo" /></button>
        <button type="button" aria-label="Redo" disabled={!steps.canGoForward} onClick={redo}><Icon name="redo" /></button>
        <button type="button" className="is-main" disabled={busy || (!onUse && !dirty && !lifted && inGame)} onClick={() => void save()}>{busy ? "Saving…" : onUse ? "Use it" : "Save"}</button>
      </header>

      <div className="workshop-stage">
        <WorkshopCanvas ref={canvas} image={shown} area={area} frames={frames} ghost={ghost} grid={settings.grid} trace={trace} mirror={mirror} pointer={settings.pointer} moving={moving}
          selection={lifted ? { x: lifted.x, y: lifted.y, width: lifted.piece.width, height: lifted.piece.height } : selection}
          onBegin={picking ? () => setNote(null) : begin} onMove={move} onEnd={picking ? pick : end} onCancel={cancel} onPick={pick} />
        <div className="workshop-over">
          <div className="workshop-zoom"><button type="button" aria-label="Zoom out" onClick={() => canvas.current?.zoomBy(0.67)}>−</button><button type="button" aria-label="Fit to the screen" onClick={() => canvas.current?.fit()}>Fit</button><button type="button" aria-label="Zoom in" onClick={() => canvas.current?.zoomBy(1.5)}>+</button><button type="button" aria-label="Move" title="Move the drawing with one finger" aria-pressed={moving} onClick={() => { setPicking(false); setMoving(!moving); }}><Icon name="move" /></button></div>
          {showShiny && <span className="workshop-badge">Shiny</span>}
          <button type="button" className="workshop-little" aria-label="Preview" onClick={() => { settle(); setSheet("preview"); }}><Moving image={shown} frames={frames} row={row} step={many > 1 ? step : 0} scale={little} /></button>
        </div>
        {note && <p className={`workshop-note${note.bad ? " is-problem" : ""}`} role={note.bad ? "alert" : "status"}>{note.text}</p>}
      </div>

      <div className="workshop-controls">
        {many > 1 && (
          <div className="workshop-frames" role="group" aria-label="Steps">
            <button type="button" aria-pressed={frame === null} onClick={() => chooseFrame(null)}>All</button>
            {Array.from({ length: many }, (_, index) => <button key={index} type="button" aria-pressed={frame === index} aria-label={frameName(index, frames)} onClick={() => chooseFrame(index)}><Thumb image={shown} area={frameArea(index, frames, picture.width, picture.height)} /></button>)}
          </div>
        )}
        <div className="workshop-bar">
        {many > 1 && (
          <div className="workshop-pose" role="group" aria-label="Step">
            <button type="button" aria-label="Step before" onClick={() => turnFrame(-1)}>‹</button>
            <button type="button" className="workshop-pose-now" aria-label={`Choose a step, now ${frame === null ? "all" : frameName(frame, frames)}`} onClick={() => { settle(); setSheet("frames"); }}>{frame === null ? "All" : <Thumb image={shown} area={frameArea(frame, frames, picture.width, picture.height)} />}</button>
            <button type="button" aria-label="Next step" onClick={() => turnFrame(1)}>›</button>
          </div>
        )}
        <div className="workshop-choices" role="group" aria-label="Tool options">
          {tool === "shape" && (["line", "box", "oval"] as const).map((one) => <button key={one} type="button" aria-pressed={shape === one} onClick={() => setShape(one)}>{one[0].toUpperCase() + one.slice(1)}</button>)}
          {tool === "shape" && shape !== "line" && <button type="button" aria-pressed={filled} onClick={() => setFilled(!filled)}>Filled</button>}
          {tool === "shade" && [true, false].map((one) => <button key={String(one)} type="button" aria-pressed={darker === one} onClick={() => setDarker(one)}>{one ? "Darker" : "Lighter"}</button>)}
          {tool === "fill" && [false, true].map((one) => <button key={String(one)} type="button" aria-pressed={everywhere === one} onClick={() => setEverywhere(one)}>{one ? "Everywhere" : "Joined"}</button>)}
          {tool === "select" && (selection || lifted ? <>
            <button type="button" onClick={() => edit("across")}>Flip</button><button type="button" onClick={() => edit("right")}>Turn</button>
            <button type="button" onClick={() => edit("copy")}>Copy</button><button type="button" onClick={() => edit("clear")}>Clear</button>
            <button type="button" className="is-main" onClick={() => { settle(); setSelection(null); }}>Done</button></>
            : <><span>Drag a box round something</span>{clipboard && <button type="button" onClick={() => edit("paste")}>Paste</button>}</>)}
          {sized && <label className="workshop-size"><span>Size {size}</span><input type="range" aria-label="Brush size" min={1} max={8} value={size} onChange={(event) => setSize(Number(event.target.value))} /></label>}
        </div>
        </div>
        <div className="workshop-colours">
          <button type="button" className="workshop-now" aria-label={`Colours, now ${hex(colour)}`} style={{ background: hex(showShiny ? shiny?.get(colour) ?? colour : colour) }} onClick={() => setSheet(showShiny ? "shiny" : "colours")}>{over && <b>{used.length > 99 ? "99+" : used.length}</b>}</button>
          <div role="group" aria-label="Palette">
            {palette.map((one) => <button key={one} type="button" aria-label={`Draw with ${hex(one)}`} aria-pressed={one === colour} style={{ background: hex(showShiny ? shiny?.get(one) ?? one : one) }} onClick={() => { setColour(one); setMoving(false); setPicking(false); if (tool === "eraser") setTool("pencil"); }} />)}
            {!palette.length && <span>Tap the big square to pick a colour.</span>}
          </div>
        </div>
        <div className="workshop-tools" role="toolbar" aria-label="Tools">
          {TOOLS.map(([id, label]) => <button key={id} type="button" aria-pressed={tool === id && !moving && !picking} onClick={() => chooseTool(id)}><Icon name={id} /><span>{label}</span></button>)}
          <button type="button" title="Tap the drawing to pick up its colour" aria-pressed={picking} onClick={choosePick}><Icon name="pick" /><span>Pick</span></button>
        </div>
        <div className="workshop-actions">
          {actions.map(([id, icon, label]) => <button key={id} type="button" onClick={() => { if (id === "layers") settle(); setSheet(id); }}><Icon name={icon} />{label}</button>)}
          {shinyFile && <button type="button" aria-pressed={showShiny} onClick={openShiny}><Icon name="star" />Shiny</button>}
        </div>
      </div>

      {sheet === "colours" && <ColourSheet colour={colour} used={used} kept={kept} limit={limit} slips={slips.size} onColour={choose} onClose={() => setSheet(null)} onKept={setKept}
        onChangeEverywhere={(from, to) => recolour(new Map([[from, to]]))} onTidy={() => recolour(slips)} onFit={() => recolour(fitLimit(used, limit), limit.console ? consoleColour : undefined)}
        onLimit={(id) => configure({ ...settings, limit: id })} />}
      {sheet === "shiny" && shiny && <ShinySheet used={used} swaps={shiny} limit={limit} onChange={(swaps) => change({ ...picture, shiny: swaps })} onClose={() => setSheet(null)} />}
      {sheet === "frames" && <FrameSheet image={shown} frames={frames} frame={frame} onChoose={(next) => { chooseFrame(next); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === "layers" && <LayerSheet picture={picture} onChange={change} onFile={(file) => void addPicture(file)} onClose={() => setSheet(null)} />}
      {sheet === "guides" && <GuideSheet settings={settings} mirror={mirror} trace={trace} hasFrames={frames.across > 1} onSettings={configure} onMirror={setMirror} onTrace={setTrace} onClose={() => setSheet(null)}
        onTraceFile={(file) => { const reader = new FileReader(); reader.onload = () => setTrace({ url: String(reader.result), strength: 0.4, size: 1, x: 0, y: 0 }); reader.readAsDataURL(file); }} />}
      {sheet === "edit" && <EditSheet where={where} square={area.width === area.height || selection !== null || lifted !== null} hasFrames={frame !== null && frames.across > 1} walking={frames.down === 4 && frames.across === 4}
        canPaste={clipboard !== null} onDo={edit} onSize={() => { settle(); setSheet("size"); }} onClose={() => setSheet(null)}
        onTint={(next, done) => { if (done && next) { if (lifted) settle(); else change(withLayer(picture, adjust(layer.image, part, next))); setTint(null); } else setTint(next); }} />}
      {sheet === "preview" && <PreviewSheet projectPath={projectPath} path={path} kind={kind} frames={frames} image={together} scale={scale} shiny={shiny} onClose={() => setSheet(null)} />}
      {sheet === "size" && <SizeSheet picture={picture} scale={scale} kind={kind} needs={contents(together)} onUse={resizeTo} onClose={() => setSheet(null)} />}
      {sheet === "file" && <FileSheet path={path} busy={busy} onClose={() => setSheet(null)} onSend={() => void send()} onCopy={onUse ? undefined : () => setSheet("copy")}
        about={`Graphics/${path}. ${picture.width} by ${picture.height}${scale === 2 ? `, ${picture.width * 2} by ${picture.height * 2} in the game` : ""}.`}
        onReload={dirty && inGame && !onUse ? () => { setSheet(null); void throwAway().then(() => onCopied(path)); } : undefined} />}
      {sheet === "copy" && <TextPrompt title="Save a copy" label="Name" value={`${name}_copy`} action="Save" allowSame onSubmit={(text) => void saveCopy(text)} onClose={() => setSheet(null)} />}
      {sheet === "odd" && (
        <BottomSheet title="Its shiny is drawn separately" onClose={() => setSheet(null)}>
          <p className="workshop-about">{odd.toLocaleString()} {odd === 1 ? "pixel differs" : "pixels differ"} by more than a change of colour. You can draw the shiny as a picture of its own, or join the two, which makes the shiny again from this one.</p>
          <div className="workshop-pair"><button type="button" onClick={() => void joinShiny()}>Join them</button><button type="button" className="is-main" onClick={() => setSheet(null)}>Leave it separate</button></div>
        </BottomSheet>
      )}
      {sheet === "leaving" && (
        <BottomSheet title={onUse ? "Leave this drawing?" : `Save ${name}?`} onClose={() => setSheet(null)}>
          {!onUse && <p className="workshop-about">Your drawing is kept on this device either way, unless you throw it away.</p>}
          <div className="workshop-stack">
            <button type="button" className="is-main" disabled={busy} onClick={() => { setSheet(null); void save().then((done) => { if (done && !onUse) onLeave(); }); }}>{onUse ? "Use it" : "Save into the game"}</button>
            {!onUse && <button type="button" onClick={() => { latest.current = { ...latest.current, picture: settle(), dirty: true }; void putAway().then(onLeave); }}>Finish it later</button>}
            <button type="button" className="is-danger" onClick={() => void throwAway().then(onLeave)}>{inGame ? "Throw away my changes" : "Throw it away"}</button>
          </div>
        </BottomSheet>
      )}
    </div>
  );
}
