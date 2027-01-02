import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent } from "react";
import type { Pixels } from "../../services/pokemonArt";
import type { Area, Point } from "../../services/workshop/pixels";
import type { Frames } from "../../services/workshop/kinds";

export interface CanvasHandle {
  /** Show these pixels as they are now, without drawing everything again. */
  touch: (points: readonly Point[], colourOf: (x: number, y: number) => number | null) => void;
  /** Go back to the image given, after touching it. */
  renew: () => void;
  zoomBy: (by: number) => void;
  fit: () => void;
}
interface View { zoom: number; x: number; y: number }
export interface Trace { url: string; strength: number; size: number; x: number; y: number }

interface Props {
  image: Pixels;
  /** The part being worked on. */
  area: Area;
  frames: Frames;
  /** The step before, drawn faintly underneath. */
  ghost: Area | null;
  grid: boolean;
  selection: Area | null;
  mirror: { across: boolean; down: boolean };
  trace: Trace | null;
  /** Draw with a pointer the finger pushes about. */
  pointer: boolean;
  /** One finger moves the drawing about, and nothing draws. */
  moving: boolean;
  onBegin: (point: Point) => void;
  onMove: (point: Point) => void;
  onEnd: (point: Point) => void;
  onCancel: () => void;
  onPick: (point: Point) => void;
}

/** Kept clear for the buttons over the drawing. */
const TOP = 68;

/** The drawing on its paper. One finger draws, two move and zoom, holding still picks up a colour. */
export const WorkshopCanvas = forwardRef<CanvasHandle, Props>(function WorkshopCanvas(props, handle) {
  const { image, area, pointer, moving } = props;
  const holder = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLCanvasElement>(null);
  const paper = useRef<HTMLCanvasElement | null>(null);
  const tracing = useRef<HTMLImageElement | null>(null);
  const view = useRef<View>({ zoom: 1, x: 0, y: 0 });
  const spot = useRef<Point>({ x: 0, y: 0 });
  const now = useRef(props);
  now.current = props;
  const waiting = useRef(0);

  const draw = useCallback(() => {
    waiting.current = 0;
    const canvas = screen.current, context = canvas?.getContext("2d"), source = paper.current;
    if (!canvas || !context || !source) return;
    const { area, frames, ghost, grid, selection, mirror, trace, pointer, image } = now.current;
    const { zoom, x, y } = view.current;
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    const css = getComputedStyle(canvas);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    context.imageSmoothingEnabled = false;
    const place = (part: Area) => [x + part.x * zoom, y + part.y * zoom, part.width * zoom, part.height * zoom] as const;
    const [left, top, width, height] = place(area);
    // Checks behind it, always the same size on the screen.
    context.save();
    context.beginPath();
    context.rect(left, top, width, height);
    context.clip();
    context.fillStyle = css.getPropertyValue("--paper-a");
    context.fillRect(left, top, width, height);
    context.fillStyle = css.getPropertyValue("--paper-b");
    const step = 12, right = Math.min(canvas.clientWidth, left + width), bottom = Math.min(canvas.clientHeight, top + height);
    for (let row = Math.max(0, Math.floor(-top / step)); top + row * step < bottom; row++)
      for (let column = Math.max(0, Math.floor(-left / step)); left + column * step < right; column++)
        if ((row + column) % 2) context.fillRect(left + column * step, top + row * step, step, step);
    if (trace && tracing.current?.naturalWidth) {
      const { naturalWidth, naturalHeight } = tracing.current;
      const by = Math.min(area.width / naturalWidth, area.height / naturalHeight) * trace.size * zoom;
      context.globalAlpha = trace.strength;
      context.imageSmoothingEnabled = true;
      context.drawImage(tracing.current, left + width / 2 + trace.x * width - naturalWidth * by / 2, top + height + trace.y * height - naturalHeight * by, naturalWidth * by, naturalHeight * by);
      context.imageSmoothingEnabled = false;
    }
    if (ghost) {
      context.globalAlpha = 0.3;
      context.drawImage(source, ghost.x, ghost.y, ghost.width, ghost.height, left, top, width, height);
    }
    context.globalAlpha = 1;
    context.drawImage(source, area.x, area.y, area.width, area.height, left, top, width, height);
    context.restore();

    const rule = (x1: number, y1: number, x2: number, y2: number) => { context.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5); context.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5); };
    const lines = (every: number, down: number, colour: string) => {
      context.beginPath();
      for (let column = every; column < area.width; column += every) { const at = left + column * zoom; if (at > 0 && at < canvas.clientWidth) rule(at, Math.max(0, top), at, bottom); }
      for (let row = down; row < area.height; row += down) { const at = top + row * zoom; if (at > 0 && at < canvas.clientHeight) rule(Math.max(0, left), at, right, at); }
      context.strokeStyle = colour;
      context.lineWidth = 1;
      context.stroke();
    };
    if (grid && zoom >= 7) lines(1, 1, "rgba(127,127,127,.28)");
    if (grid && zoom >= 3) lines(8, 8, "rgba(127,127,127,.5)");
    if (area.width === image.width && frames.across * frames.down > 1) lines(image.width / frames.across, image.height / frames.down, "rgba(30,102,245,.7)");
    context.strokeStyle = "rgba(127,127,127,.7)";
    context.strokeRect(Math.round(left) - 0.5, Math.round(top) - 0.5, Math.round(width) + 1, Math.round(height) + 1);
    if (mirror.across || mirror.down) {
      context.beginPath();
      if (mirror.across) rule(left + width / 2, top, left + width / 2, top + height);
      if (mirror.down) rule(left, top + height / 2, left + width, top + height / 2);
      context.strokeStyle = "rgba(254,100,11,.8)";
      context.stroke();
    }
    if (selection) {
      const part = place(selection);
      context.strokeStyle = "#fff";
      context.strokeRect(...part);
      context.setLineDash([5, 5]);
      context.strokeStyle = "#1e66f5";
      context.lineWidth = 2;
      context.strokeRect(...part);
      context.setLineDash([]);
    }
    if (pointer) {
      const [px, py, size] = place({ x: Math.floor(spot.current.x), y: Math.floor(spot.current.y), width: 1, height: 1 });
      for (const [colour, thick] of [["#fff", 4], ["#111", 2]] as const) {
        context.strokeStyle = colour;
        context.lineWidth = thick;
        context.strokeRect(px, py, size, size);
        context.beginPath();
        const middle = size / 2;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          context.moveTo(px + middle + dx * (middle + 4), py + middle + dy * (middle + 4));
          context.lineTo(px + middle + dx * (middle + 14), py + middle + dy * (middle + 14));
        }
        context.stroke();
      }
    }
  }, []);
  const redraw = useCallback(() => { if (!waiting.current) waiting.current = requestAnimationFrame(draw); }, [draw]);

  const fit = useCallback(() => {
    const box = holder.current;
    if (!box) return;
    const { area } = now.current;
    const beside = Math.min((box.clientWidth - 24) / area.width, (box.clientHeight - 24) / area.height);
    // On a phone on its side the buttons are beside the drawing, not over it.
    const top = (box.clientWidth - area.width * beside) / 2 > 140 ? 12 : TOP;
    const zoom = Math.min(beside, (box.clientHeight - top - 12) / area.height);
    const tall = area.height > area.width * 3;
    const near = Math.max(0.05, tall ? (box.clientWidth - 24) / area.width : zoom);
    const ratio = window.devicePixelRatio || 1, even = near >= 2 ? Math.floor(near * ratio) / ratio : near;
    view.current = {
      zoom: even,
      x: (box.clientWidth - area.width * even) / 2 - area.x * even,
      y: top + (tall ? 0 : (box.clientHeight - top - 12 - area.height * even) / 2) - area.y * even,
    };
    spot.current = { x: area.x + area.width / 2, y: area.y + (tall ? area.width / 2 : area.height / 2) };
    redraw();
  }, [redraw]);
  /** Zoom about a place on the screen, keeping some of the drawing in sight. */
  const moveView = useCallback((zoom: number, about: Point, dx = 0, dy = 0) => {
    const box = holder.current, before = view.current;
    if (!box) return;
    const { area } = now.current;
    const next = Math.max(0.1, Math.min(80, zoom)), by = next / before.zoom;
    const hold = (value: number, start: number, size: number, room: number) => Math.max(40 - (start + size) * next, Math.min(room - 40 - start * next, value));
    view.current = {
      zoom: next,
      x: hold(about.x - (about.x - before.x) * by + dx, area.x, area.width, box.clientWidth),
      y: hold(about.y - (about.y - before.y) * by + dy, area.y, area.height, box.clientHeight),
    };
    redraw();
  }, [redraw]);
  const middle = () => ({ x: (holder.current?.clientWidth ?? 0) / 2, y: (holder.current?.clientHeight ?? 0) / 2 });

  const renew = useCallback(() => {
    const { image } = now.current;
    const canvas = paper.current ??= document.createElement("canvas");
    if (canvas.width !== image.width || canvas.height !== image.height) { canvas.width = image.width; canvas.height = image.height; }
    canvas.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
    redraw();
  }, [redraw]);
  useImperativeHandle(handle, () => ({
    touch: (points, colourOf) => {
      const context = paper.current?.getContext("2d");
      if (!context) return;
      for (const { x, y } of points) {
        const colour = colourOf(x, y);
        context.clearRect(x, y, 1, 1);
        if (colour !== null) { context.fillStyle = `#${colour.toString(16).padStart(6, "0")}`; context.fillRect(x, y, 1, 1); }
      }
      redraw();
    },
    renew,
    zoomBy: (by) => moveView(view.current.zoom * by, middle()),
    fit,
  }), [fit, moveView, redraw, renew]);

  useEffect(renew, [image, renew]);
  const traceUrl = props.trace?.url;
  useEffect(() => {
    tracing.current = null;
    if (!traceUrl) return;
    const picture = new Image();
    picture.onload = redraw;
    picture.src = traceUrl;
    tracing.current = picture;
  }, [traceUrl, redraw]);
  useEffect(redraw);
  useLayoutEffect(fit, [fit, area.x, area.y, area.width, area.height]);
  useEffect(() => {
    const box = holder.current, canvas = screen.current;
    if (!box || !canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(box.clientWidth * ratio);
      canvas.height = Math.round(box.clientHeight * ratio);
      fit();
    });
    observer.observe(box);
    // React listens passively, which cannot stop the page zooming.
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const edge = box.getBoundingClientRect();
      if (event.shiftKey || (Math.abs(event.deltaX) > Math.abs(event.deltaY))) moveView(view.current.zoom, middle(), -event.deltaX || -event.deltaY, 0);
      else moveView(view.current.zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15), { x: event.clientX - edge.left, y: event.clientY - edge.top });
    };
    box.addEventListener("wheel", wheel, { passive: false });
    return () => { observer.disconnect(); box.removeEventListener("wheel", wheel); };
  }, [fit, moveView]);
  useEffect(() => () => cancelAnimationFrame(waiting.current), []);

  // Fingers on the canvas, and what they are doing.
  const fingers = useRef(new Map<number, Point>());
  const doing = useRef<"nothing" | "drawing" | "moving" | "done">("nothing");
  const holding = useRef<{ timer: number; at: Point } | null>(null);
  const letGo = () => { if (holding.current) window.clearTimeout(holding.current.timer); holding.current = null; };
  const place = (event: { clientX: number; clientY: number }): Point => {
    const edge = holder.current!.getBoundingClientRect();
    return { x: event.clientX - edge.left, y: event.clientY - edge.top };
  };
  const pixel = (at: Point): Point => ({ x: Math.floor((at.x - view.current.x) / view.current.zoom), y: Math.floor((at.y - view.current.y) / view.current.zoom) });
  const spread = () => { const [a, b] = [...fingers.current.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };

  const down = (event: ReactPointerEvent) => {
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* A made-up press has nothing to hold on to. */ }
    const at = place(event);
    fingers.current.set(event.pointerId, at);
    if (fingers.current.size === 2) {
      if (doing.current === "drawing") props.onCancel();
      letGo();
      doing.current = "moving";
      return;
    }
    if (fingers.current.size > 2) return;
    if (event.button === 1 || (moving && event.button === 0)) { doing.current = "moving"; return; }
    if (event.button === 2 || event.altKey) { doing.current = "done"; props.onPick(pixel(at)); return; }
    if (pointer) { doing.current = "nothing"; return; }
    doing.current = "drawing";
    const point = pixel(at);
    props.onBegin(point);
    if (event.pointerType === "touch") holding.current = { at: point, timer: window.setTimeout(() => {
      if (doing.current !== "drawing") return;
      doing.current = "done";
      now.current.onCancel();
      now.current.onPick(point);
    }, 500) };
  };
  const move = (event: ReactPointerEvent) => {
    const before = fingers.current.get(event.pointerId);
    if (!before) return;
    const at = place(event);
    if (doing.current === "moving") {
      if (fingers.current.size < 2) { fingers.current.set(event.pointerId, at); if (event.buttons === 4 || (moving && event.buttons === 1)) moveView(view.current.zoom, at, at.x - before.x, at.y - before.y); return; }
      const was = spread();
      fingers.current.set(event.pointerId, at);
      const is = spread();
      moveView(view.current.zoom * is.apart / was.apart, was, is.x - was.x, is.y - was.y);
      return;
    }
    fingers.current.set(event.pointerId, at);
    if (doing.current === "drawing") {
      for (const step of event.nativeEvent.getCoalescedEvents?.() ?? []) follow(pixel(place(step)));
      follow(pixel(at));
    } else if (pointer && doing.current === "nothing") {
      const { area } = now.current;
      spot.current = {
        x: Math.max(area.x, Math.min(area.x + area.width - 0.01, spot.current.x + (at.x - before.x) / view.current.zoom)),
        y: Math.max(area.y, Math.min(area.y + area.height - 0.01, spot.current.y + (at.y - before.y) / view.current.zoom)),
      };
      if (pressing.current) props.onMove(pointed());
      redraw();
    }
  };
  const follow = (point: Point) => {
    if (holding.current && (holding.current.at.x !== point.x || holding.current.at.y !== point.y)) letGo();
    props.onMove(point);
  };
  const up = (event: ReactPointerEvent, dropped = false) => {
    if (!fingers.current.delete(event.pointerId)) return;
    letGo();
    if (doing.current === "drawing") { if (dropped) props.onCancel(); else props.onEnd(pixel(place(event))); }
    if (!fingers.current.size) doing.current = "nothing";
  };
  const pressing = useRef(false);
  const pointed = () => ({ x: Math.floor(spot.current.x), y: Math.floor(spot.current.y) });
  const release = () => { if (pressing.current) { pressing.current = false; props.onEnd(pointed()); } };

  return (
    <div className="workshop-canvas" ref={holder}>
      <canvas ref={screen} className={moving ? "is-moving" : undefined} role="application" aria-label="Drawing" onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerCancel={(event) => up(event, true)} onContextMenu={(event) => event.preventDefault()} />
      {pointer && (
        <div className="workshop-press">
          <button type="button" onClick={() => props.onPick(pointed())}>Pick up</button>
          <button type="button" className="is-main" onContextMenu={(event) => event.preventDefault()}
            onPointerDown={(event) => { event.preventDefault(); pressing.current = true; props.onBegin(pointed()); }}
            onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>Draw</button>
        </div>
      )}
    </div>
  );
});
