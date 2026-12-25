import { useState, type CSSProperties, type ReactNode } from "react";
import { useGraphic } from "../../hooks/useGraphic";

/** An image from the project's Graphics folder. Shows `fallback`, or nothing, when the file is missing. */
export function ProjectGraphic({ projectPath, path, size, style, className, fallback = null }: {
  projectPath: string;
  /** Relative to Graphics, such as `Items/POTION.png`. */
  path: string | null;
  size?: number;
  style?: CSSProperties;
  className?: string;
  fallback?: ReactNode;
}) {
  const src = useGraphic(projectPath, path);
  const [broken, setBroken] = useState<string | null>(null);
  const box: CSSProperties = { width: size, height: size, flexShrink: 0, ...style };
  if (src === undefined) return <span className={className} style={{ display: "inline-block", ...box }} />;
  if (src === null || broken === src) return <>{fallback}</>;
  return <img src={src} alt="" className={className} draggable={false} onError={() => setBroken(src)}
    style={{ imageRendering: "pixelated", objectFit: "contain", ...box }} />;
}
