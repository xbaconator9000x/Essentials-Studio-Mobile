import { useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import type { WalkProject } from "../../services/walkTest/project";
import type { WalkWorld } from "../../services/walkTest/world";
import "../shared/SearchSheet.css";

const MOST = 60;

/** Look at and change switches and variables part way through a walk test. */
export function WalkState({ world, project, onClose }: { world: WalkWorld; project: WalkProject; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [, setVersion] = useState(0);
  useBackToClose(onClose);
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const pick = (names: readonly string[], used: (id: number) => boolean) => names
    .map((name, id) => ({ id, name: (name ?? "").trim() }))
    .filter(({ id, name }) => id > 0 && (words.length
      ? words.every((word) => `${String(id).padStart(4, "0")} ${name}`.toLocaleLowerCase().includes(word))
      : used(id) || name !== ""))
    // What this test has changed is what is most likely wanted.
    .sort((a, b) => Number(used(b.id)) - Number(used(a.id)) || a.id - b.id);
  const switches = pick(project.switchNames, (id) => world.switches.has(id));
  const variables = pick(project.variableNames, (id) => world.variables.has(id));
  const label = (id: number, name: string) => <span><small>{String(id).padStart(4, "0")}</small> {name || "Not named"}</span>;

  return createPortal(
    <div className="search-sheet walk-state" role="dialog" aria-modal="true" aria-label="Switches and variables">
      <header>
        <h2>Switches and variables</h2>
        <button type="button" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <input type="search" aria-label="Search" placeholder="Search by name or number" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="search-sheet-list">
        <h3>Switches</h3>
        {switches.slice(0, MOST).map(({ id, name }) => (
          <label key={id}>{label(id, name)}
            {name.startsWith("s:") ? <em>Script</em> : (
              <input type="checkbox" role="switch" aria-label={`Switch ${id} ${name}`} checked={world.getSwitch(id)}
                onChange={(event) => { world.setSwitch(id, event.target.checked); setVersion((n) => n + 1); }} />
            )}
          </label>
        ))}
        {switches.length > MOST && <p>{switches.length - MOST} more. Search to find them.</p>}
        <h3>Variables</h3>
        {variables.slice(0, MOST).map(({ id, name }) => (
          <label key={id}>{label(id, name)}
            <input type="number" aria-label={`Variable ${id} ${name}`} value={world.numberOf(id)}
              onChange={(event) => { world.setVariable(id, Math.trunc(Number(event.target.value)) || 0); setVersion((n) => n + 1); }} />
          </label>
        ))}
        {variables.length > MOST && <p>{variables.length - MOST} more. Search to find them.</p>}
        {switches.length + variables.length === 0 && <p role="status">{query ? `Nothing matches “${query}”.` : "None have names yet. Search by number."}</p>}
      </div>
    </div>,
    document.body,
  );
}
