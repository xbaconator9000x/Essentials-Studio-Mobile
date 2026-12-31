import { MapThumbnailImage } from "./MapTree/MapThumbnailImage";
import type { MapThumbnailStore } from "../services/mapThumbnails";
import { UpdateNotice } from "./shared/AppUpdate";
import "./MobileProjectHome.css";

interface Props {
  currentMapId: number | null;
  currentMapName: string | null;
  thumbnails: MapThumbnailStore | null;
  /** Plain names of everything waiting to be saved. */
  unsaved: string[];
  busy: boolean;
  onContinue: () => void;
  /** Left out where there is no app to do it with. */
  onPlay?: () => void;
  onWalkTest: () => void;
  onWorld: () => void;
  /** Left out where the app has nowhere to keep them. */
  onSavePoints?: () => void;
  onPlugins?: () => void;
  onGameText?: () => void;
  onAssets?: () => void;
  onTodo?: () => void;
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
  currentMapId, currentMapName, thumbnails, unsaved, busy, onContinue, onPlay, onWalkTest, onWorld, onSavePoints, onPlugins, onGameText, onAssets, onTodo, onSave,
  onOpenPbs, onOpenDatabase, onOpenScripts, onOpenSprites, onFind, onCheck,
}: Props) {
  const editors = [
    ["Game data", "Pokémon, trainers, items", onOpenPbs],
    ...(onGameText ? [["Game text", "Dialogue, translation", onGameText]] as const : []),
    ...(onAssets ? [["Art and sound", "Add your own files", onAssets]] as const : []),
    ["Database", "Common events, tilesets", onOpenDatabase],
    ["Sprites", "Draw and edit", onOpenSprites],
    ["Scripts", "Ruby code", onOpenScripts],
    ...(onTodo ? [["To-do list", "What your game needs", onTodo]] as const : []),
    ...(onPlugins ? [["Plugins", "Add-ons for your game", onPlugins]] as const : []),
  ] as const;
  const helpers = [["Find", onFind], ["Check", onCheck], ...(onSavePoints ? [["Save points", onSavePoints]] as const : [])] as const;
  return (
    <div className="project-home">
      <UpdateNotice />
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
      {onPlay && (
        <button type="button" className="project-home-walk project-home-real" disabled={busy} onClick={onPlay}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>
          <span><strong>Play the game</strong><small>The real thing, from any place</small></span>
        </button>
      )}
      <div className="project-home-play">
        <button type="button" className="project-home-walk" disabled={busy} onClick={onWalkTest}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v4H9zM8 8h8v6h-2v7h-1.5v-6h-1v6H10v-7H8z" /></svg>
          <span><strong>Walk test</strong><small>Quick look around</small></span>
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
      <div className="project-home-helpers">
        {helpers.map(([name, open]) => <button key={name} type="button" disabled={busy} onClick={open}>{name}</button>)}
      </div>
    </div>
  );
}
