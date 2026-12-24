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
  onSave: () => void;
}

/** Top of the phone project screen: back to work, and what is not saved yet. */
export function MobileProjectHome({
  currentMapId, currentMapName, thumbnails, unsaved, busy, onContinue, onSave,
}: Props) {
  if (currentMapId === null && unsaved.length === 0) return null;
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
      {unsaved.length > 0 && (
        <div className="project-home-unsaved" role="group" aria-label="Edits not saved yet">
          <div>
            <strong>Not saved yet</strong>
            <ul>{unsaved.map((name) => <li key={name}>{name}</li>)}</ul>
          </div>
          <button type="button" disabled={busy} onClick={onSave}>Save now</button>
        </div>
      )}
    </div>
  );
}
