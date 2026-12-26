import { useEffect, useRef, type CSSProperties } from "react";
import { FIRST_REGULAR_TILE, TILE_SIZE } from "../../types";
import { renderAutotilePattern } from "../../services/autotileData";

type Pictures = { tilesetImage: HTMLImageElement | null; autotileImages: (HTMLImageElement | null)[] };

function drawTile(context: CanvasRenderingContext2D, tileId: number, { tilesetImage, autotileImages }: Pictures, x: number, y: number) {
  if (tileId >= FIRST_REGULAR_TILE) {
    const index = tileId - FIRST_REGULAR_TILE;
    if (tilesetImage) context.drawImage(tilesetImage, (index % 8) * TILE_SIZE, Math.floor(index / 8) * TILE_SIZE,
      TILE_SIZE, TILE_SIZE, x, y, TILE_SIZE, TILE_SIZE);
  } else if (tileId >= 48) {
    const image = autotileImages[Math.floor(tileId / 48) - 1];
    if (image) renderAutotilePattern(context, image, tileId % 48, x, y);
  }
}

/** Several tiles with all their layers. Style it with `className`. */
export function PieceThumb({ piece, className, style, ...pictures }: Pictures & {
  piece: { width: number; height: number; layers: number[][] }; className?: string; style?: CSSProperties;
}) {
  const { tilesetImage, autotileImages } = pictures;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    context.imageSmoothingEnabled = false;
    for (const layer of piece.layers) layer.forEach((tile, index) =>
      drawTile(context, tile, { tilesetImage, autotileImages }, (index % piece.width) * TILE_SIZE, Math.floor(index / piece.width) * TILE_SIZE));
  }, [piece, tilesetImage, autotileImages]);
  return <canvas ref={canvasRef} className={className} style={style} width={piece.width * TILE_SIZE} height={piece.height * TILE_SIZE} aria-hidden="true" />;
}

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
    drawTile(context, tileId, { tilesetImage, autotileImages }, 0, 0);
  }, [tileId, tilesetImage, autotileImages]);
  return <canvas ref={canvasRef} className={className} width={TILE_SIZE} height={TILE_SIZE} aria-hidden="true" />;
}
