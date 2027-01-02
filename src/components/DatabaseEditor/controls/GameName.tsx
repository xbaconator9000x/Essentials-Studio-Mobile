import { useEffect, useState } from "react";
import { renameGame } from "../../../services/gameSwitches";
import { openProject } from "../../../services/tauriApi";
import { TextPrompt } from "../../shared/TextPrompt";

/** What the game is called, in its window and on the phone. */
export function GameName({ projectPath }: { projectPath: string }) {
  const [name, setName] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    openProject(projectPath).then((project) => { if (current) setName(project.name); }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  if (name === null) return null;
  return (
    <div className="db-section">
      <div className="db-section-title">Name of the game</div>
      <p className="db-game-name">{name}</p>
      <button type="button" className="db-wide-button" onClick={() => setRenaming(true)}>Rename the game…</button>
      <p className="db-hint" role={problem ? "alert" : undefined}>{problem ?? "Essentials keeps saved games under this name, so choose it before anyone starts playing."}</p>
      {renaming && <TextPrompt title="Rename the game" label="Name of the game" value={name} action="Rename" onClose={() => setRenaming(false)} onSubmit={(next) => {
        setRenaming(false);
        renameGame(projectPath, next).then(() => { setName(next); setProblem(null); }, (cause) => setProblem(cause instanceof Error ? cause.message : String(cause)));
      }} />}
    </div>
  );
}
