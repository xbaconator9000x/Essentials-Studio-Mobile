import "./MobileWorkspaceBar.css";

export type MobileWorkspaceSection = "projects" | "maps" | "sprites" | "settings";

interface Props {
  section: MobileWorkspaceSection;
  projectName: string;
  mapName?: string | null;
  mapSize?: { width: number; height: number } | null;
  dirtyCount: number;
  busy: boolean;
  editingEnabled: boolean;
  onShowProjects: () => void;
  onToggleEditing: () => void;
  onSaveAll: () => void;
  onExportZip: () => void;
}

/** The strip along the top of a phone: what is open, whether it is saved, and Save and Export. */
export function MobileWorkspaceBar({
  section, projectName, mapName, mapSize = null, dirtyCount, busy, editingEnabled,
  onShowProjects, onToggleEditing, onSaveAll, onExportZip,
}: Props) {
  const onMap = section === "maps";
  const title = onMap ? mapName || "Select a map" : projectName;
  const status = (
    <span className="app-mobile-workspace-status">
      <span className={dirtyCount ? "app-mobile-workspace-dirty" : "app-mobile-workspace-clean"}
        role="status" aria-live="polite" aria-atomic="true">
        {dirtyCount ? `${dirtyCount} unsaved` : "Saved"}
      </span>
      {onMap && mapSize && <span> · {`${mapSize.width} × ${mapSize.height} tiles`}</span>}
    </span>
  );
  return (
    <div className="app-mobile-workspace-bar" aria-label="Mobile workspace actions" aria-busy={busy}>
      <div className="app-mobile-workspace-identity">
        {onMap ? (
          <button type="button" className="app-mobile-workspace-name" aria-label="Choose another map"
            title={title} disabled={busy} onClick={onShowProjects}>
            <span>{title}</span> <span aria-hidden="true">▾</span>
          </button>
        ) : <span className="app-mobile-workspace-name" title={title}>{title}</span>}
        {status}
      </div>
      {onMap && (
        <button type="button" className="app-mobile-workspace-edit" aria-pressed={editingEnabled}
          aria-label={editingEnabled ? "Switch map to view mode" : "Enable map editing"}
          disabled={busy} onClick={onToggleEditing}>
          {editingEnabled ? "Done" : "Edit"}
        </button>
      )}
      <div className="app-mobile-workspace-actions" role="group" aria-label="Project save and export">
        <button type="button" className="app-mobile-workspace-primary" aria-label="Save all changes"
          disabled={busy} onClick={onSaveAll}>Save{dirtyCount > 0 ? " •" : ""}</button>
        <button type="button" aria-label="Export project ZIP" disabled={busy}
          onClick={onExportZip}>Export ZIP</button>
      </div>
    </div>
  );
}
