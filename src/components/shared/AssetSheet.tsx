import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { isAudioPlaying, previewAudio, stopAudio } from "../../services/tauriApi";
import { ProjectGraphic } from "./ProjectGraphic";
import "./SearchSheet.css";
import "./AssetSheet.css";

interface Props {
  title: string;
  projectPath: string;
  names: readonly string[];
  value: string;
  /** The folder under Graphics to show pictures from, or the kind of sound to play. */
  source: { folder: string } | { sound: string };
  noneLabel?: string;
  onPick: (name: string) => void;
  onClose: () => void;
}

const SOUND_ROW = 56;
const PICTURE_ROW = 132;

/** Full-screen picker for a project's pictures and sounds, where each can be seen or heard first. */
export function AssetSheet({ title, projectPath, names, value, source, noneLabel, onPick, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [view, setView] = useState({ top: 0, height: 1000, width: 360 });
  const [playing, setPlaying] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useBackToClose(onClose);
  const sound = "sound" in source ? source.sound : null;
  const folder = "folder" in source ? source.folder : null;

  const matches = useMemo(() => {
    const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    return names.filter((name) => words.every((word) => name.toLocaleLowerCase().includes(word)));
  }, [names, query]);

  const columns = sound ? 1 : Math.max(2, Math.floor(view.width / 118));
  const rowHeight = sound ? SOUND_ROW : PICTURE_ROW;
  const rows = Math.ceil(matches.length / columns);
  const first = Math.max(0, Math.floor(view.top / rowHeight) - 2);
  const last = Math.min(rows, Math.ceil((view.top + view.height) / rowHeight) + 2);

  const measure = () => {
    const list = listRef.current;
    if (list) setView({ top: list.scrollTop, height: list.clientHeight || 1000, width: list.clientWidth || 360 });
  };
  // Open at the current choice, and go back to the top for each new search.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const across = sound ? 1 : Math.max(2, Math.floor((list.clientWidth || 360) / 118));
    const row = query ? 0 : Math.floor(Math.max(0, names.indexOf(value)) / across);
    list.scrollTop = Math.max(0, row * rowHeight - list.clientHeight / 2 + rowHeight / 2);
    measure();
  }, [names, value, query, sound, rowHeight]);

  useEffect(() => () => { stopAudio().catch(() => {}); }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      isAudioPlaying().then((still) => { if (!still) setPlaying(null); }, () => setPlaying(null));
    }, 400);
    return () => clearInterval(timer);
  }, [playing]);
  const play = async (name: string) => {
    setError(null);
    try {
      if (playing === name) { setPlaying(null); await stopAudio(); return; }
      await previewAudio(projectPath, sound!, name);
      setPlaying(name);
    } catch (cause) {
      setPlaying(null);
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  return createPortal(
    <div className="search-sheet asset-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <input type="search" aria-label="Search" placeholder="Search" value={query}
        onChange={(event) => setQuery(event.target.value)} />
      {error && <p role="alert" className="asset-sheet-error">{error}</p>}
      <div ref={listRef} className="search-sheet-list" onScroll={measure}>
        {noneLabel && !query && (
          <button type="button" className="asset-sheet-none" aria-current={value === "" || undefined}
            onClick={() => onPick("")}>{noneLabel}</button>
        )}
        {matches.length === 0 && <p role="status">{names.length ? `Nothing matches “${query}”.` : "The project has none of these."}</p>}
        <div style={{ height: rows * rowHeight, position: "relative" }}>
          {matches.slice(first * columns, last * columns).map((name, index) => {
            const at = first * columns + index;
            const place = { top: Math.floor(at / columns) * rowHeight, height: rowHeight,
              left: `${(at % columns) * 100 / columns}%`, width: `${100 / columns}%` };
            return sound ? (
              <div key={name} className="asset-sheet-sound" style={place}>
                <button type="button" aria-current={name === value || undefined} onClick={() => onPick(name)}>{name}</button>
                <button type="button" className="asset-sheet-play" aria-pressed={playing === name}
                  aria-label={`${playing === name ? "Stop" : "Play"} ${name}`} onClick={() => void play(name)}>
                  {playing === name ? "■" : "▶"}</button>
              </div>
            ) : (
              <button key={name} type="button" className="asset-sheet-picture" style={place}
                aria-label={name} aria-current={name === value || undefined} onClick={() => onPick(name)}>
                <span className={folder === "Characters" ? "asset-sheet-frame is-character" : "asset-sheet-frame"}>
                  <ProjectGraphic projectPath={projectPath} path={`${folder}/${name}.png`} />
                </span>
                <span className="asset-sheet-name">{name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
