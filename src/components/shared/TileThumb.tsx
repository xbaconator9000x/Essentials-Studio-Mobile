import { useEffect, useRef } from "react";
import { FIRST_REGULAR_TILE, TILE_SIZE } from "../../types";
import { renderAutotilePattern } from "../../services/autotileData";

/** One tile, drawn at its own size. Style it with `className`. */
export function TileThumb({ tileId, tilesetImage, autotileImages, className }: {
  tileId: number; tilesetImage: HTMLImageElement | null; autotileImages: (HTMLImageElement | null)[]; className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, TILE_SIZE, TILE_SIZE);
    context.imageSmoothingEnabled = false;
    if (tileId >= FIRST_REGULAR_TILE) {
      const index = tileId - FIRST_REGULAR_TILE;
      if (tilesetImage) context.drawImage(tilesetImage, (index % 8) * TILE_SIZE, Math.floor(index / 8) * TILE_SIZE,
        TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
    } else if (tileId >= 48) {
      const image = autotileImages[Math.floor(tileId / 48) - 1];
      if (image) renderAutotilePattern(context, image, tileId % 48, 0, 0);
    }
  }, [tileId, tilesetImage, autotileImages]);
  return <canvas ref={canvasRef} className={className} width={TILE_SIZE} height={TILE_SIZE} aria-hidden="true" />;
}
