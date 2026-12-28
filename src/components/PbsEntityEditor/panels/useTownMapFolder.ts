import { useEffect, useState } from "react";
import { listAssets } from "../../../services/assets";

/** Where a project keeps its region pictures, and which there are. v20 has them in with everything else. */
export function useTownMapFolder(projectPath: string): { folder: string; names: string[] } {
  const [found, setFound] = useState<{ folder: string; names: string[] }>({ folder: "UI/Town Map", names: [] });
  useEffect(() => {
    let current = true;
    listAssets(projectPath).then((assets) => {
      if (!current) return;
      const inside = (folder: string) => assets.map(({ path }) => path).filter((path) => path.startsWith(`Graphics/${folder}/`))
        .map((path) => path.slice(folder.length + 10)).filter((name) => !name.includes("/")).map((name) => name.replace(/\.\w+$/, ""));
      const now = inside("UI/Town Map"), old = inside("Pictures");
      setFound(now.length || !old.some((name) => /^mapRegion/i.test(name)) ? { folder: "UI/Town Map", names: now } : { folder: "Pictures", names: old });
    }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  return found;
}
