import { useEffect, useMemo, useState } from "react";
import type { MapInfo, MapRenderData } from "../../types";
import type { TileClipboard } from "../../services/mapEditor";
import { findPieces, makePiece, readStamps, standsOnGround, writeStamps, type Stamp } from "../../services/stamps";
import { loadMap } from "../../services/tauriApi";
import { BottomSheet } from "../shared/BottomSheet";
import { PieceThumb } from "../shared/TileThumb";
import "./StampSheet.css";

interface Pictures { tilesetImage: HTMLImageElement | null; autotileImages: (HTMLImageElement | null)[] }

/** Enough maps to meet a tileset's usual trees and houses without reading a whole region. */
const MAPS_TO_SEARCH = 40;

/** Choose a stamp to put on the map. */
export function StampSheet({ stampsKey, map, projectPath, mapInfos, onPick, onSelectOnMap, onClose, ...pictures }: Pictures & {
  stampsKey: string; map: MapRenderData; projectPath?: string; mapInfos: Record<number, MapInfo>;
  onPick: (piece: TileClipboard) => void; onSelectOnMap: () => void; onClose: () => void;
}) {
  const [stamps, setStamps] = useState(() => readStamps(stampsKey));
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [maps, setMaps] = useState<MapRenderData[]>([map]);
  const [searching, setSearching] = useState(Boolean(projectPath));

  // Look through other maps drawn with this tileset, a few at a time.
  useEffect(() => {
    if (!projectPath) return;
    let current = true;
    const { id, tileset_id: tileset } = map;
    void (async () => {
      const others = Object.keys(mapInfos).map(Number).filter((other) => other !== id)
        .sort((a, b) => Math.abs(a - id) - Math.abs(b - id)).slice(0, MAPS_TO_SEARCH);
      for (let i = 0; i < others.length && current; i += 4) {
        const loaded = await Promise.all(others.slice(i, i + 4).map((other) => loadMap(projectPath, other).catch(() => null)));
        const same = loaded.filter((one): one is MapRenderData => one?.tileset_id === tileset);
        if (current && same.length) setMaps((before) => [...before, ...same]);
      }
      if (current) setSearching(false);
    })();
    return () => { current = false; };
  }, [projectPath, map, mapInfos]);
  const found = useMemo(() => findPieces(maps), [maps]);

  const change = (next: Stamp[]) => {
    if (writeStamps(stampsKey, next)) setStamps(next);
    else setProblem("This device has no room to keep that change.");
  };

  return (
    <BottomSheet title="Stamps" onClose={onClose}>
      <p className="stamps-about">Pick one, then tap the map. Its bottom goes on the tile you tap.</p>
      <div className="stamps-heading">
        <h3>Yours</h3>
        {stamps.length > 0 && <button type="button" aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Done" : "Edit"}</button>}
      </div>
      {problem && <p role="alert" className="stamps-problem">{problem}</p>}
      <div className="stamps-grid">
        {stamps.map((stamp) => (
          <div key={stamp.id} className="stamps-item">
            <button type="button" className="stamps-pick" aria-label={`Use ${stamp.name}`} disabled={editing} onClick={() => onPick(stamp)}>
              <PieceThumb piece={stamp} {...pictures} />
            </button>
            {editing ? (
              <>
                <input aria-label={`Name of ${stamp.name}`} defaultValue={stamp.name} maxLength={40} onBlur={(event) => {
                  const name = event.target.value.trim();
                  if (name && name !== stamp.name) change(stamps.map((one) => one.id === stamp.id ? { ...one, name } : one));
                }} />
                <button type="button" className="stamps-delete" aria-label={`Delete ${stamp.name}`} onClick={() => change(stamps.filter(({ id }) => id !== stamp.id))}>Delete</button>
              </>
            ) : <span>{stamp.name}</span>}
          </div>
        ))}
        {!editing && (
          <button type="button" className="stamps-new" onClick={onSelectOnMap}><span aria-hidden="true">+</span>From this map</button>
        )}
      </div>
      <div className="stamps-heading"><h3>Found on your maps</h3></div>
      {found.length > 0 ? (
        <div className="stamps-grid">
          {found.map((piece, index) => (
            <button key={index} type="button" className="stamps-pick" aria-label={`Use found piece ${index + 1}, ${piece.width} by ${piece.height} tiles`} onClick={() => onPick(piece)}>
              <PieceThumb piece={piece} {...pictures} />
            </button>
          ))}
        </div>
      ) : <p className="stamps-about" role="status">{searching ? "Looking through maps with this tileset…"
        : "Nothing yet. Trees, houses and anything else that repeats on layers 2 and 3 shows up here."}</p>}
    </BottomSheet>
  );
}

/** Name what was selected and keep it. */
export function SaveStampSheet({ copied, stampsKey, onSaved, onClose, ...pictures }: Pictures & {
  copied: TileClipboard; stampsKey: string; onSaved: (piece: TileClipboard) => void; onClose: () => void;
}) {
  const stands = useMemo(() => standsOnGround(copied), [copied]);
  const [ground, setGround] = useState(!stands);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const piece = useMemo(() => makePiece(copied, ground), [copied, ground]);
  const save = () => {
    if (!piece) return;
    if (piece.width > 64 || piece.height > 64) { setProblem("A stamp can be up to 64 tiles each way."); return; }
    const stamps = readStamps(stampsKey);
    const stamp: Stamp = { ...piece, id: `${Date.now().toString(36)}${stamps.length}`, name: name.trim() || `Stamp ${stamps.length + 1}` };
    if (writeStamps(stampsKey, [...stamps, stamp])) onSaved(stamp);
    else setProblem("This device has no room to keep another stamp.");
  };
  return (
    <BottomSheet title="Save as a stamp" onClose={onClose}>
      <div className="stamps-preview">{piece ? <PieceThumb piece={piece} {...pictures} /> : <span>There is nothing here to keep.</span>}</div>
      {stands && (
        <label className="map-sheet-switch">
          <span>With the ground under it<small>Layer 1 of the map</small></span>
          <input type="checkbox" role="switch" aria-label="With the ground under it" checked={ground} onChange={(event) => setGround(event.target.checked)} />
        </label>
      )}
      <form className="stamps-save" onSubmit={(event) => { event.preventDefault(); save(); }}>
        <input aria-label="Name" placeholder="Name, such as Big tree" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={!piece}>Save stamp</button>
      </form>
      {problem && <p role="alert" className="stamps-problem">{problem}</p>}
    </BottomSheet>
  );
}
