import { useCallback, useEffect, useMemo, useState } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { saveTownMap } from "../../../services/pbsDistributor";
import { loadPbsKinds } from "../../../services/pbsFiles";
import { isAtLeast, projectVersion } from "../../../services/projectVersion";
import { loadSystemData } from "../../../services/tauriApi";
import { nextRegionId, pictureName, placeAt, readTownMap, townGrid, type Pair, type TownPlace, type TownRegion } from "../../../services/townMap";
import { Check, Choice, Row } from "../../EventMaker/fields";
import { MapPositionSheet } from "../../EventEditor/MapPositionSheet";
import { AssetSheet } from "../../shared/AssetSheet";
import { SearchSheet } from "../../shared/SearchSheet";
import { usePbsEntityContext } from "../PbsEntityContext";
import { EntityListPanel } from "../shared/EntityListPanel";
import { TownMapView } from "./TownMapView";
import { useTownMapFolder } from "./useTownMapFolder";

const getId = (region: TownRegion) => region.id;

const middle = (places: readonly TownPlace[]): Pair | undefined => {
  if (!places.length) return undefined;
  const half = (sides: number[]) => (Math.min(...sides) + Math.max(...sides) + 1) / 2;
  return [half(places.map(({ x }) => x)), half(places.map(({ y }) => y))];
};

/** Two numbers side by side, such as a width and height. */
function Two({ label, names, value, least, onChange }: { label: string; names: Pair | [string, string]; value: Pair; least: number; onChange: (value: Pair) => void }) {
  const set = (part: 0 | 1, text: string) => {
    const next: Pair = [...value];
    next[part] = Math.max(least, Math.round(Number(text)) || 0);
    onChange(next);
  };
  return (
    <Row label={label}>
      <div className="town-map-two">
        {([0, 1] as const).map((part) => (
          <label key={part}><span>{names[part]}</span><input type="number" inputMode="numeric" value={value[part]} onChange={(event) => set(part, event.target.value)} /></label>
        ))}
      </div>
    </Row>
  );
}

export function TownMapPanel() {
  const { projectPath, mapNames } = usePbsEntityContext();
  const load = useCallback(async () => readTownMap((await loadPbsKinds(projectPath, "town_map"))[0]), [projectPath]);
  const save = useCallback((regions: TownRegion[]) => saveTownMap(projectPath, regions), [projectPath]);
  const { items, selectedId, selected, loading, error, select, update, add, remove } = useEntityEditor("pbs-town", getId, load, save);
  const { folder, names } = useTownMapFolder(projectPath);
  const [modern, setModern] = useState(false);
  const [switches, setSwitches] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    void projectVersion(projectPath).then((version) => { if (current) setModern(isAtLeast(version, "22")); });
    loadSystemData(projectPath).then((system) => { if (current) setSwitches(system.switches ?? []); }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  const choose = (id: string) => { setAt(null); setDoing(null); select(id); };

  const [at, setAt] = useState<Pair | null>(null);
  const [doing, setDoing] = useState<"move" | "copy" | "erase" | null>(null);
  const [picking, setPicking] = useState<"picture" | "image" | "fly" | "switch" | null>(null);
  const infos = useMemo(() => Object.fromEntries([...mapNames].map(([id, name]) => [id, { name }])), [mapNames]);

  const index = selected && at ? placeAt(selected, at) : -1;
  const place = index >= 0 ? selected!.places[index] : null;
  const setPlaces = (places: TownPlace[]) => update(selected!.id, { places });
  const change = (patch: Partial<TownPlace>) =>
    setPlaces(selected!.places.map((one, i) => i === index ? { ...one, ...patch, oneLine: one.oneLine || !modern || undefined } : one));
  const setRegion = (patch: Partial<TownRegion>) => update(selected!.id, patch);

  const onSquare = (square: Pair, first: boolean) => {
    if (!selected) return;
    const there = placeAt(selected, square), [x, y] = square;
    if (doing === "move" && place) {
      if (there < 0) { change({ x, y }); setAt(square); setDoing(null); }
      return;
    }
    if (doing === "copy" && place) {
      // Only the name goes along a route. What is said about one square is about that square.
      if (there < 0) setPlaces([...selected.places, { x, y, name: place.name, oneLine: !modern || undefined }]);
      return;
    }
    if (doing === "erase") {
      if (there >= 0) setPlaces(selected.places.filter((_, i) => i !== there));
      return;
    }
    if (first) setAt(square);
  };
  const about = doing === "move" ? "Tap an empty square to move it there."
    : doing === "copy" ? `Drag over empty squares to call them “${place?.name}” too.`
      : doing === "erase" ? "Drag over squares to take their places away."
        : null;

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel items={items} selectedId={selectedId} getId={getId} loading={loading}
        getLabel={(region) => `${region.id} — ${region.name || "Unnamed"}`} onSelect={choose} onDelete={remove}
        addLabel="+ Add region" onAdd={() => { setAt(null); add({ id: nextRegionId(items), name: "New region", filename: modern ? names[0] ?? "mapRegion0" : `${names[0] ?? "mapRegion0"}.png`, places: [] }); }} />
      <div className="town-map-panel">
        {error && <p role="alert" className="town-map-error">{error}</p>}
        {!selected && !loading && !error && <p>Add a region to begin.</p>}
        {selected && (
          <>
            <TownMapView projectPath={projectPath} folder={folder} key={selected.id} region={selected} at={at} home={middle(selected.places)} brush={doing === "copy" || doing === "erase"}
              label={`Map of ${selected.name}. Arrow keys move between squares.`} onSquare={onSquare}>
              {(box) => (
                <>
                  {selected.places.map((one, i) => (
                    <span key={i} title={one.name} className={`town-map-place${one.fly ? " is-fly" : ""}${place && one.name === place.name ? " is-same" : ""}`} style={box([one.x, one.y])} />
                  ))}
                  {at && <span className="town-map-at" style={box(at)} />}
                </>
              )}
            </TownMapView>

            {doing ? (
              <div className="town-map-doing" role="status">
                <span>{about}</span>
                <button type="button" onClick={() => setDoing(null)}>{doing === "move" ? "Cancel" : "Done"}</button>
              </div>
            ) : (
              <div className="town-map-key"><span className="town-map-place is-fly" /> can be flown to <span className="town-map-place" /> has a name
                {selected.places.length > 0 && <button type="button" onClick={() => setDoing("erase")}>Eraser</button>}</div>
            )}

            {!doing && !at && <p className="town-map-hint">Tap a square to say what is there.</p>}
            {!doing && at && !place && (
              <div className="town-map-empty">
                <span>Nothing at {at[0]}, {at[1]}.</span>
                <button type="button" onClick={() => setPlaces([...selected.places, { x: at[0], y: at[1], name: "New place", oneLine: !modern || undefined }])}>Name this square</button>
              </div>
            )}
            {!doing && place && (
              <section className="town-map-form" aria-label={`Square ${place.x}, ${place.y}`}>
                <Row label="Name"><input value={place.name} aria-label="Name" onFocus={(event) => event.target.select()} onChange={(event) => change({ name: event.target.value })} /></Row>
                <div className="town-map-buttons">
                  <button type="button" onClick={() => setDoing("copy")}>Same name on more squares</button>
                  <button type="button" onClick={() => setDoing("move")}>Move</button>
                  <button type="button" className="is-danger" onClick={() => setPlaces(selected.places.filter((_, i) => i !== index))}>Remove</button>
                </div>
                <Row label={modern ? "What is here" : "Point of interest"} hint={modern && !place.oneLine ? "Each line is a line in the game." : undefined}>
                  {modern && !place.oneLine
                    ? <textarea rows={3} aria-label="What is here" value={(place.description ?? "").replace(/\\n/g, "\n")} onChange={(event) => change({ description: event.target.value.replace(/\n/g, "\\n") || undefined })} />
                    : <input aria-label="Point of interest" value={place.description ?? ""} onChange={(event) => change({ description: event.target.value || undefined })} />}
                </Row>
                <Row label="Fly takes you to">
                  <div className="town-map-pick">
                    <Choice value={place.fly ? `${mapNames.get(place.fly[0]) ?? `Map ${place.fly[0]}`} (${place.fly[1]}, ${place.fly[2]})` : ""} empty="Cannot fly here" onClick={() => setPicking("fly")} />
                    {place.fly && <button type="button" aria-label="Cannot fly here" onClick={() => change({ fly: undefined, hideFlyIcon: undefined, flyIconOffset: undefined })}>×</button>}
                  </div>
                </Row>
                {modern && place.fly && (
                  <>
                    <Check label="Hide its Fly marker" hint="For the other squares of a big city, so it has one marker." checked={!!place.hideFlyIcon} onChange={(hideFlyIcon) => change({ hideFlyIcon: hideFlyIcon || undefined })} />
                    {!place.hideFlyIcon && (
                      <Two label="Nudge its Fly marker" names={["Right", "Down"]} value={place.flyIconOffset ?? [0, 0]} least={-512}
                        onChange={(offset) => change({ flyIconOffset: offset[0] || offset[1] ? offset : undefined })} />
                    )}
                  </>
                )}
                {modern && (
                  <Row label="Picture of it">
                    <div className="town-map-pick">
                      <Choice value={place.image ?? ""} empty="None" onClick={() => setPicking("image")} />
                      {place.image && <button type="button" aria-label="No picture" onClick={() => change({ image: undefined })}>×</button>}
                    </div>
                  </Row>
                )}
                <Row label="Only shown when a switch is on">
                  <div className="town-map-pick">
                    <Choice value={place.switchId ? `${place.switchId}: ${switches[place.switchId] || "unnamed"}` : ""} empty="Always shown" onClick={() => setPicking("switch")} />
                    {place.switchId && <button type="button" aria-label="Always shown" onClick={() => change({ switchId: undefined })}>×</button>}
                  </div>
                </Row>
              </section>
            )}

            <details className="town-map-region">
              <summary>Region settings</summary>
              <Row label="Region name"><input aria-label="Region name" value={selected.name} onChange={(event) => setRegion({ name: event.target.value })} /></Row>
              <Row label="Map picture" hint={`Add one under Pictures and sounds, in ${folder}.`}><Choice value={pictureName(selected.filename)} empty="Choose a picture" onClick={() => setPicking("picture")} /></Row>
              {modern && (
                <>
                  <Two label="Size of a square, in pixels" names={["Wide", "High"]} value={townGrid(selected).square} least={1} onChange={(pointSize) => setRegion({ pointSize })} />
                  <Two label="Squares" names={["Across", "Down"]} value={townGrid(selected).size} least={1} onChange={(size) => setRegion({ size })} />
                  <Two label="Border around them, in pixels" names={["Sides", "Top and bottom"]} value={townGrid(selected).margins} least={0} onChange={(margins) => setRegion({ margins: margins[0] || margins[1] ? margins : undefined })} />
                </>
              )}
            </details>
          </>
        )}
      </div>

      {selected && (picking === "picture" || picking === "image") && (
        <AssetSheet title={picking === "picture" ? "Map picture" : "Picture of this place"} projectPath={projectPath} names={names} source={{ folder }}
          value={pictureName((picking === "picture" ? selected.filename : place?.image) ?? "")} onClose={() => setPicking(null)}
          onPick={(name) => {
            if (picking === "image") change({ image: name });
            // Before v22 the file name has its ending written out.
            else setRegion({ filename: modern && !/\.\w+$/.test(selected.filename) ? name : `${name}.png` });
            setPicking(null);
          }} />
      )}
      {place && picking === "fly" && (
        <MapPositionSheet projectPath={projectPath} mapInfos={infos} onClose={() => setPicking(null)}
          start={place.fly ? { mapId: place.fly[0], x: place.fly[1], y: place.fly[2] } : { mapId: [...mapNames].find(([, name]) => name === place.name)?.[0] ?? Math.min(...mapNames.keys()), x: 0, y: 0 }}
          onPick={({ mapId, x, y }) => { change({ fly: [mapId, x, y] }); setPicking(null); }} />
      )}
      {place && picking === "switch" && (
        <SearchSheet title="Choose a switch" items={switches.map((name, id) => ({ id, name })).slice(1)} value={place.switchId ?? 0}
          onClose={() => setPicking(null)} onPick={(switchId) => { change({ switchId }); setPicking(null); }} />
      )}
    </div>
  );
}
