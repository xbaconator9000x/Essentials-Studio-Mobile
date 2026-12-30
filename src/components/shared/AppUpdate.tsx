import { useState, useSyncExternalStore } from "react";
import { useProjectSave } from "../../context/ProjectSaveContext";
import { APP_VERSION, applyUpdate, canUpdate, checkForUpdate, onUpdateState, updateState } from "../../services/appUpdate";
import "./AppUpdate.css";

function useUpdate() {
  const state = useSyncExternalStore(onUpdateState, updateState), { dirtyCount } = useProjectSave();
  const [error, setError] = useState<string | null>(null);
  const update = () => { setError(null); applyUpdate().catch((cause) => setError(String(cause))); };
  return { state, unsaved: dirtyCount > 0, error, update };
}

/** Says that there is a newer version. Shows nothing until there is. */
export function UpdateNotice() {
  const { state, unsaved, error, update } = useUpdate();
  if (state.stage !== "ready" && state.stage !== "updating") return null;
  const version = state.stage === "ready" ? state.version : undefined;
  return (
    <div className="app-update-notice" role="status">
      <span>
        <strong>{version ? `Version ${version} is out` : "A new version is ready"}</strong>
        <small>{error ?? (!version && unsaved ? "Save your changes first." : version ? "It installs over this one and keeps your projects." : "Your projects stay as they are.")}</small>
      </span>
      <button type="button" disabled={state.stage === "updating" || (!version && unsaved)} onClick={update}>{version ? "Download" : state.stage === "updating" ? "Updating…" : "Update"}</button>
    </div>
  );
}

/** For the settings: which version this is, and a button to look for another. */
export function UpdateSettings() {
  const { state } = useUpdate();
  if (!canUpdate()) return null;
  const told = { unknown: "", checking: "", current: "You have the latest version.", failed: "Could not check. Are you online?", updating: "", ready: "" }[state.stage];
  return (
    <>
      <h2>Updates</h2>
      <UpdateNotice />
      {state.stage !== "ready" && state.stage !== "updating" && (
        <div className="app-update-check">
          <span>Version {APP_VERSION}{told && <small role="status">{told}</small>}</span>
          <button type="button" disabled={state.stage === "checking"} onClick={() => void checkForUpdate()}>{state.stage === "checking" ? "Checking…" : "Check for updates"}</button>
        </div>
      )}
    </>
  );
}
