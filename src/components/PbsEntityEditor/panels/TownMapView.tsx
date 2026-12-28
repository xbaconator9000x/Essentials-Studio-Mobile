import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useGraphic } from "../../../hooks/useGraphic";
import { usePhoneLayout } from "../../../hooks/usePhoneLayout";
import { gridPixels, pictureName, squareAt, townGrid, type Pair, type TownRegion } from "../../../services/townMap";
import "./TownMap.css";

const ZOOMS = [1, 1.5, 2, 3];

/** A region's picture, cut into squares that can be tapped. */
export function TownMapView({ projectPath, folder, region, at, home, brush = false, label, onSquare, children }: {
  projectPath: string;
  /** Where the project keeps these pictures, under Graphics. */
  folder: string;
  region: Pick<TownRegion, "filename" | "pointSize" | "margins" | "size">;
  at: Pair | null;
  /** What to open on when nothing is chosen. */
  home?: Pair;
  /** Dragging goes over squares one after another, rather than scrolling. */
  brush?: boolean;
  label: string;
  /** `first` on the square a finger came down on. */
  onSquare: (square: Pair, first: boolean) => void;
  /** Marks for each square, in a box where one square is 1 by 1. */
  children?: (place: (square: Pair) => { left: string; top: string; width: string; height: string }) => ReactNode;
}) {
  const phone = usePhoneLayout();
  const [zoom, setZoom] = useState(phone ? 2 : 1);
  const picture = useGraphic(projectPath, region.filename ? `${folder}/${pictureName(region.filename)}.png` : null);
  const grid = townGrid(region), [width, height] = gridPixels(grid), { square, margins, size } = grid;
  const last = useRef("");
  const scroller = useRef<HTMLDivElement>(null);

  // Open on the part that has something on it.
  const [homeX, homeY] = home ?? [size[0] / 2, size[1] / 2];
  const opened = useRef(false);
  useEffect(() => {
    const view = scroller.current;
    if (!view || opened.current || !view.clientWidth) return;
    opened.current = true;
    view.scrollLeft = (margins[0] + homeX * square[0]) * ZOOMS[zoom] - view.clientWidth / 2;
    view.scrollTop = (margins[1] + homeY * square[1]) * ZOOMS[zoom] - view.clientHeight / 2;
  }, [homeX, homeY, zoom, margins, square]);
  // Keep what is chosen in sight when it moves or the picture changes size.
  const [x, y] = at ?? [-1, -1];
  useEffect(() => {
    const view = scroller.current;
    if (!view || x < 0) return;
    const left = (margins[0] + (x + 0.5) * square[0]) * ZOOMS[zoom], top = (margins[1] + (y + 0.5) * square[1]) * ZOOMS[zoom];
    if (left < view.scrollLeft + 24 || left > view.scrollLeft + view.clientWidth - 24) view.scrollLeft = left - view.clientWidth / 2;
    if (top < view.scrollTop + 24 || top > view.scrollTop + view.clientHeight - 24) view.scrollTop = top - view.clientHeight / 2;
  }, [x, y, zoom, margins, square]);

  const under = (event: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const box = event.currentTarget.getBoundingClientRect();
    return squareAt(grid, (event.clientX - box.left) * width / box.width, (event.clientY - box.top) * height / box.height);
  };
  const over = (event: PointerEvent<HTMLDivElement>, first: boolean) => {
    const found = under(event);
    if (!found || (!first && found.join() === last.current)) return;
    last.current = found.join();
    onSquare(found, first);
  };
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    onSquare([Math.min(size[0] - 1, Math.max(0, (at?.[0] ?? 0) + step[0])), Math.min(size[1] - 1, Math.max(0, (at?.[1] ?? 0) + step[1]))], true);
  };
  return (
    <div className="town-map">
      <div ref={scroller} className="town-map-scroll">
        <div className={`town-map-sheet${brush ? " is-brush" : ""}`} role="application" aria-label={label} tabIndex={0} style={{ width: width * ZOOMS[zoom], height: height * ZOOMS[zoom] }}
          onKeyDown={keys}
          onClick={brush ? undefined : (event) => { const found = under(event); if (found) onSquare(found, true); }}
          onPointerDown={brush ? (event) => { event.currentTarget.setPointerCapture?.(event.pointerId); over(event, true); } : undefined}
          onPointerMove={brush ? (event) => { if (event.buttons) over(event, false); } : undefined}>
          {picture ? <img src={picture} alt="" draggable={false} style={{ transformOrigin: "0 0", transform: `scale(${ZOOMS[zoom]})` }} />
            : <p>{picture === null ? "This picture is not in the project." : ""}</p>}
          <div className="town-map-lines" style={{
            left: margins[0] * ZOOMS[zoom], top: margins[1] * ZOOMS[zoom], right: margins[0] * ZOOMS[zoom], bottom: margins[1] * ZOOMS[zoom],
            backgroundSize: `${square[0] * ZOOMS[zoom]}px ${square[1] * ZOOMS[zoom]}px`,
          }}>
            {children?.(([left, top]) => ({ left: `${left * 100 / size[0]}%`, top: `${top * 100 / size[1]}%`, width: `${100 / size[0]}%`, height: `${100 / size[1]}%` }))}
          </div>
        </div>
      </div>
      <div className="town-map-zoom">
        <button type="button" aria-label="Smaller map" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
        <button type="button" aria-label="Larger map" disabled={zoom === ZOOMS.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
      </div>
    </div>
  );
}
