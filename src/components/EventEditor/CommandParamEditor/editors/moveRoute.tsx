import type { EditorProps } from "../types";
import { CharacterSelect, EditorShell, num } from "../shared";
import { MoveRoutePanel } from "../../MoveRouteEditor";
import { useCommandEditing } from "../../commandContext";
import { isMoveRoute } from "../../../../services/moveRoutes";
import { getDefaultCommandParams } from "../../../../services/eventCommandDefaults";
import type { MoveRoute } from "../../../../types";

// --- Set Move Route (209) ---
// params: [character, RPG::MoveRoute]
export function SetMoveRouteEditor({ params, onChange, onDone }: EditorProps) {
  const { projectPath } = useCommandEditing();
  const route = isMoveRoute(params[1]) ? params[1] : getDefaultCommandParams(209)[1] as MoveRoute;
  return (
    <EditorShell title="Set Move Route" onDone={onDone}>
      <div className="cmd-param-row">
        <CharacterSelect label="Who moves:" value={num(params[0])} onChange={(v) => onChange(0, v)} />
      </div>
      <MoveRoutePanel projectPath={projectPath ?? ""} moveRoute={route} onChange={(next) => onChange(1, next)} />
    </EditorShell>
  );
}
