import { useEffect, useState } from "react";
import { loadGraphic } from "../services/projectGraphics";

/** The address of an image under Graphics: undefined while it loads, null when there is none. */
export function useGraphic(projectPath: string, path: string | null): string | null | undefined {
  const key = path && `${projectPath}\n${path}`;
  const [found, setFound] = useState<{ key: string; src: string | null } | null>(null);
  useEffect(() => {
    if (!path || !key) return;
    let current = true;
    loadGraphic(projectPath, path).then(
      (src) => { if (current) setFound({ key, src }); },
      () => { if (current) setFound({ key, src: null }); },
    );
    return () => { current = false; };
  }, [projectPath, path, key]);
  if (!key) return null;
  return found?.key === key ? found.src : undefined;
}
