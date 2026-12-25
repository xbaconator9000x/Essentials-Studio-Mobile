import { useEffect, useRef } from "react";
import { loadCharacterImage } from "../../services/imageLoader";

const ROWS: Record<number, number> = { 2: 0, 4: 1, 6: 2, 8: 3 };

/** One standing frame of a character's walking picture. */
export function CharacterFrame({ projectPath, name, facing = 2, size }: {
  projectPath: string; name: string; facing?: number; size: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let current = true;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (name) void loadCharacterImage(projectPath, name).then((image) => {
      if (!current || !image) return;
      const width = image.width / 4, height = image.height / 4, scale = Math.min(canvas.width / width, canvas.height / height);
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, (ROWS[facing] ?? 0) * height, width, height,
        (canvas.width - width * scale) / 2, canvas.height - height * scale, width * scale, height * scale);
    }, () => {});
    return () => { current = false; };
  }, [projectPath, name, facing]);
  return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size, flexShrink: 0 }} aria-hidden="true" />;
}
