import { useEffect, useRef } from "react";
import type { Pixels } from "../../services/pokemonArt";
import { cut, whole, type Area } from "../../services/workshop/pixels";

/** A drawing, or a part of one, as a small picture. */
export function Thumb({ image, area = whole(image), label }: { image: Pixels; area?: Area; label?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { x, y, width, height } = area;
  useEffect(() => {
    const piece = cut(image, { x, y, width, height });
    canvas.current?.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(piece.data), width, height), 0, 0);
  }, [image, x, y, width, height]);
  return <canvas ref={canvas} className="workshop-thumb" width={width} height={height} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}
