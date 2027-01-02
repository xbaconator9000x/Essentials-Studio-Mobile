import { useCallback, useEffect, useState } from "react";
import { changeEffects, listFonts, loadEffects, type FontFile } from "../../../services/effects";

/** The font the game writes its messages and menus in, out of those in its Fonts folder. */
export function GameFont({ projectPath }: { projectPath: string }) {
  const [fonts, setFonts] = useState<FontFile[]>([]);
  const [font, setFont] = useState<readonly string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const read = useCallback(() => Promise.all([listFonts(projectPath), loadEffects(projectPath)]), [projectPath]);
  useEffect(() => {
    let current = true;
    read().then(([files, effects]) => { if (current) { setFonts(files); setFont(effects.font); } }, () => {});
    return () => { current = false; };
  }, [read]);
  const choose = (names: readonly string[]) => changeEffects(projectPath, () => ({ font: names }))
    .then(() => { setFont(names); setProblem(null); }, (cause) => setProblem(cause instanceof Error ? cause.message : String(cause)));
  const chosen = font[0] ?? "";
  return (
    <div className="db-section">
      <div className="db-section-title">Font</div>
      <div className="db-field"><span className="db-field-label wide">Messages and menus</span>
        <select aria-label="Font for messages and menus" value={chosen} onChange={(event) => void choose(fonts.find(({ names }) => names[0] === event.target.value)?.names ?? [])}>
          <option value="">The one it came with</option>
          {chosen && !fonts.some(({ names }) => names[0] === chosen) && <option value={chosen}>{chosen} (missing)</option>}
          {fonts.map(({ file, names }) => <option key={file} value={names[0]}>{names[0]}</option>)}
        </select>
      </div>
      <p className="db-hint" role={problem ? "alert" : undefined}>{problem ?? "Add your own under Art and sound, in Fonts. It is saved straight away."}</p>
    </div>
  );
}
