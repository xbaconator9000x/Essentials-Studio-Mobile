import { useEffect, useState } from "react";
import { listAssets } from "../../../services/assets";

/** The pictures and sounds a project has for its battle animations. */
export function useAnimationFiles(projectPath: string): { pictures: string[]; sounds: string[] } {
  const [found, setFound] = useState<{ pictures: string[]; sounds: string[] }>({ pictures: [], sounds: [] });
  useEffect(() => {
    let current = true;
    listAssets(projectPath).then((assets) => {
      const inside = (folder: string) => assets.filter(({ path }) => path.startsWith(folder)).map(({ path }) => path.slice(folder.length).replace(/\.\w+$/, ""));
      if (current) setFound({ pictures: inside("Graphics/Battle animations/"), sounds: inside("Audio/SE/").filter((name) => name.startsWith("Anim/")) });
    }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  return found;
}
