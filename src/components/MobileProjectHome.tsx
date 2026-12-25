import { MapThumbnailImage } from "./MapTree/MapThumbnailImage";
import type { MapThumbnailStore } from "../services/mapThumbnails";
import "./MobileProjectHome.css";

interface Props {
  currentMapId: number | null;
  currentMapName: string | null;
  thumbnails: MapThumbnailStore | null;
  /** Plain names of everything waiting to be saved. */
  unsaved: string[];
  busy: boolean;
  onContinue: () => void;
  onWalkTest: () => void;
  onWorld: () => void;
  /** Left out where the app has nowhere to keep them. */
  onSavePoints?: () => void;
  onPlugins?: () => void;
  onSave: () => void;
  onOpenPbs: () => void;
  onOpenDatabase: () => void;
  onOpenScripts: () => void;
  onOpenSprites: () => void;
  onFind: () => void;
  onCheck: () => void;
}

/** Top of the phone project screen: back to work, and what is not saved yet. */
export function MobileProjectHome({
  currentMapId, currentMapName, thumbnails, unsaved, busy, onContinue, onWalkTest, onWorld, onSavePoints, onPlugins, onSave,
  onOpenPbs, onOpenDatabase, onOpenScripts, onOpenSprites, onFind, onCheck,
}: Props) {
  const editors = [
    ["Game data", "Pokémon, trainers, items", onOpenPbs],
    ["Database", "Common events, tilesets", onOpenDatabase],
    ["Scripts", "Ruby code", onOpenScripts],
    ["Sprites", "Draw and edit", onOpenSprites],
    ["Find", "Text, switches, variables", onFind],
    ["Check", "Look for broken links", onCheck],
  ] as const;
  return (
    <div className="project-home">
      {currentMapId !== null && (
        <button type="button" className="project-home-continue" disabled={busy}
          aria-label={`Continue editing map ${currentMapId}`} onClick={onContinue}>
          {thumbnails && <MapThumbnailImage store={thumbnails} mapId={currentMapId} />}
          <span className="project-home-continue-text">
            <span>Continue editing</span>
            <strong>{currentMapName ?? `Map ${currentMapId}`}</strong>
          </span>
        </button>
      )}
      <div className="project-home-play">
        <button type="button" className="project-home-walk" disabled={busy} onClick={onWalkTest}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>
          <span><strong>Walk test</strong><small>From the start</small></span>
        </button>
        <button type="button" className="project-home-walk" disabled={busy} onClick={onWorld}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h8v9H3zM13 8h8v6h-8zM5 15h9v5H5z" /></svg>
          <span><strong>World</strong><small>All joined together</small></span>
        </button>
      </div>
      {unsaved.length > 0 && (
        <div className="project-home-unsaved" role="group" aria-label="Edits not saved yet">
          <div>
            <strong>Not saved yet</strong>
            <ul>{unsaved.map((name) => <li key={name}>{name}</li>)}</ul>
          </div>
          <button type="button" disabled={busy} onClick={onSave}>Save now</button>
        </div>
      )}
      <div className="project-home-editors" role="group" aria-label="Project editors">
        {editors.map(([name, about, open]) => (
          <button key={name} type="button" disabled={busy} onClick={open}>
            <strong>{name}</strong>
            <span>{about}</span>
          </button>
        ))}
      </div>
      {onSavePoints && onPlugins && (
        <div className="project-home-play">
          <button type="button" className="project-home-row" disabled={busy} onClick={onSavePoints}>
            Save points <span aria-hidden="true">›</span>
          </button>
          <button type="button" className="project-home-row" disabled={busy} onClick={onPlugins}>
            Plugins <span aria-hidden="true">›</span>
          </button>
        </div>
      )}
    </div>
  );
}
