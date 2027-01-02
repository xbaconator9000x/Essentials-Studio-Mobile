/**
 * World panel (Map Metadata)
 * - Left: list of maps
 * - Right: Properties, where each map is on the Town Map, and Connections
 */
import { useCallback, useMemo, useState, useRef, useEffect } from "react";
import { useEntityEditor } from "../../../hooks/useEntityEditor";
import { useEditorRegistration } from "../../../context/ProjectSaveContext";
import { loadMapMeta } from "../../../services/pbsUnified";
import { saveMapMeta } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import type { MapMetaEntry } from "../../../types/pbsEntityTypes";
import { mergeConnections, parseConnections } from "../../../services/mapConnections";
import type { MapConnection } from "../../../services/mapConnections";
import { ENVIRONMENTS, WEATHERS } from "../../../services/pbsOptions";
import { listAssets } from "../../../services/assets";
import { Choice, Row } from "../../EventMaker/fields";
import { MapPositionSheet } from "../../EventEditor/MapPositionSheet";
import { AssetPicker } from "../../shared/AssetPicker";
import { CheckField, Field, IdInput, OptionSelect, inp } from "../shared/form";
import { EntityListPanel } from "../shared/EntityListPanel";
import { ChipListEditor } from "../shared/ChipListEditor";
import { readRawPbsFile, writeRawPbsFile } from "../../../services/tauriApi";
import { loadPbsKinds } from "../../../services/pbsFiles";
import { placeAt, readTownMap, type Pair, type TownRegion } from "../../../services/townMap";
import { TownMapView } from "./TownMapView";
import { useTownMapFolder } from "./useTownMapFolder";

const MAP_FLAG_OPTIONS = ["DisableBoxLink", "HideEncountersInPokedex", "MossRock", "IceRock", "Magnetic", "DistortionWorld", "BugContest", "BugContestReception", "ScaleWildEncounterLevels"];

const getId = (m: MapMetaEntry) => String(m.mapId);

// ── Main panel ─────────────────────────────────────────────────────────────────

export function WorldPanel() {
  const { projectPath, mapNames } = usePbsEntityContext();
  const [tab, setTab] = useState<"props" | "pins" | "connections">("props");
  const [regionIndex, setRegionIndex] = useState(0);
  const { folder } = useTownMapFolder(projectPath);
  const [regions, setRegions] = useState<TownRegion[]>([]);
  // Read again on each visit, as the Town map section may have changed them.
  useEffect(() => {
    if (tab !== "pins") return;
    let current = true;
    loadPbsKinds(projectPath, "town_map").then(([sections]) => { if (current) setRegions(readTownMap(sections)); }, () => { if (current) setRegions([]); });
    return () => { current = false; };
  }, [projectPath, tab]);
  const region = regions.find(({ id }) => Number(id) === regionIndex) ?? { id: String(regionIndex), name: "", filename: `mapRegion${regionIndex}`, places: [] };

  const loadFn = useCallback(() => loadMapMeta(projectPath, mapNames), [projectPath, mapNames]);
  const saveFn = useCallback((items: MapMetaEntry[]) => saveMapMeta(projectPath, items), [projectPath]);

  const { items, selectedId, selected, loading, error, select, update, add, remove } =
    useEntityEditor("pbs-world", getId, loadFn, saveFn);

  const pins = items.filter((entry) => entry.mapPosition && (entry.region ?? 0) === regionIndex);
  const [placing, setPlacing] = useState(false);
  const infos = useMemo(() => Object.fromEntries([...mapNames].map(([id, name]) => [id, { name }])), [mapNames]);
  const [backs, setBacks] = useState<string[]>([]);
  useEffect(() => {
    let current = true;
    listAssets(projectPath).then((assets) => {
      if (current) setBacks([...new Set(assets.flatMap(({ path }) => path.match(/^Graphics\/Battlebacks\/(.+)_bg\.\w+$/)?.[1] ?? []))]);
    }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  const [newMap, setNewMap] = useState("");
  const freeMaps = [...mapNames].filter(([id]) => !items.some((entry) => entry.mapId === id)).sort(([a], [b]) => a - b);
  const handleAdd = () => {
    const mapId = Number(newMap) || freeMaps[0]?.[0];
    if (!mapId) return;
    add({ mapId, mapName: mapNames.get(mapId) ?? `Map ${mapId}` });
    setNewMap("");
  };

  const updatePin = (mapId: number, pos: [number, number]) => {
    const entry = items.find((m) => m.mapId === mapId);
    if (entry) update(String(mapId), { mapPosition: pos, region: regionIndex });
  };

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
      <EntityListPanel
        items={items}
        selectedId={selectedId}
        getId={getId}
        getLabel={(m) => `${m.mapId} — ${m.mapName}`}
        onSelect={select}
        onAdd={handleAdd}
        onDelete={remove}
        loading={loading}
        addLabel="+ Add Map"
        addControl={freeMaps.length > 0 && (
          <select aria-label="Map to add" value={newMap} onChange={(e) => setNewMap(e.target.value)} style={inp}>
            {freeMaps.map(([id, name]) => <option key={id} value={id}>{id} — {name}</option>)}
          </select>
        )}
      />

      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {/* Tab bar */}
        <div className="pbs-tabs" style={{ display: "flex", borderBottom: "1px solid var(--color-surface0)", padding: "4px 12px 0", background: "var(--color-crust)", flexShrink: 0 }}>
          {(["props", "pins", "connections"] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: "4px 12px", fontSize: 11, background: tab === t ? "var(--color-base)" : "transparent",
              border: "1px solid", borderColor: tab === t ? "var(--color-surface0)" : "transparent",
              borderBottom: tab === t ? "1px solid var(--color-base)" : "1px solid transparent",
              borderRadius: "4px 4px 0 0", cursor: "pointer",
              color: tab === t ? "var(--color-text)" : "var(--color-overlay0)", fontWeight: tab === t ? 600 : 400,
            }}>
              {t === "props" ? "Properties" : t === "pins" ? "Region Map" : "Connections"}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
          {error && <div style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 8 }}>{error}</div>}

          {tab === "pins" && (
            <div>
              <div className="pbs-regions" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <span style={{ fontSize: 11, color: "var(--color-subtext1)", fontWeight: 600 }}>Region:</span>
                {(regions.length ? regions.map(({ id }) => Number(id)) : [0]).map((i) => (
                  <button key={i} aria-label={`Region ${i}`} aria-pressed={regionIndex === i} onClick={() => setRegionIndex(i)} style={{
                    padding: "2px 8px", fontSize: 11, borderRadius: 3, cursor: "pointer",
                    background: regionIndex === i ? "var(--color-blue)" : "var(--color-crust)",
                    color: regionIndex === i ? "#fff" : "var(--color-text)",
                    border: "1px solid", borderColor: regionIndex === i ? "var(--color-blue)" : "var(--color-surface0)",
                  }}>{regions.find(({ id }) => Number(id) === i)?.name || i}</button>
                ))}
              </div>
              <p className="pbs-map-hint" style={{ fontSize: 13, color: "var(--color-subtext0)", margin: "0 0 8px" }}>
                {selected ? `Tap a square to put ${selected.mapName} there. This is where the game shows the player.` : "Choose a map first."}
              </p>
              <TownMapView projectPath={projectPath} folder={folder} region={region} label="Town map. Arrow keys move the chosen map."
                at={selected?.mapPosition && (selected.region ?? 0) === regionIndex ? selected.mapPosition : null}
                onSquare={(square: Pair) => { if (selected) updatePin(selected.mapId, square); }}>
                {(box) => (
                  <>
                    {region.places.map((one, i) => <span key={`named-${i}`} title={one.name} className="town-map-named" style={box([one.x, one.y])} />)}
                    {pins.map((entry) => (
                      <span key={entry.mapId} title={`${entry.mapId} — ${entry.mapName}`} style={box(entry.mapPosition!)}
                        className={entry.mapId === selected?.mapId ? "town-map-at" : "town-map-place"} />
                    ))}
                  </>
                )}
              </TownMapView>
              {selected?.mapPosition && (selected.region ?? 0) === regionIndex && (
                <p style={{ fontSize: 13, margin: "8px 0 0" }}>{selected.mapPosition.join(", ")}{(() => {
                  const place = region.places[placeAt(region, selected.mapPosition!)];
                  return place ? `: ${place.name}` : "";
                })()}</p>
              )}
            </div>
          )}

          {tab === "connections" && (
            <ConnectionsEditor projectPath={projectPath} mapNames={mapNames} entries={items} />
          )}

          {tab === "props" && (
            <>
              {!selected && !loading && <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Select a map.</div>}
              {selected && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 480 }}>
                  <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8 }}>
                    Map {selected.mapId} — {selected.mapName}
                  </div>

                  <Field label="Name shown in game">
                    <input value={selected.mapName} onChange={(e) => update(getId(selected), { mapName: e.target.value })} style={inp} />
                  </Field>

                  <div className="pbs-check-list" style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                    {([
                      ["outdoor", "Outdoors"],
                      ["showArea", "Show area name on entry"],
                      ["canBicycle", "Bicycle allowed"],
                      ["bicycleAlways", "Bicycle forced"],
                      ["darkMap", "Dark (needs Flash)"],
                      ["safariMap", "Safari Zone"],
                      ["dungeon", "Random dungeon"],
                      ["snapEdges", "Stop camera at map edges"],
                      ["noReflections", "No reflections"],
                      ["stillReflections", "Still reflections"],
                    ] as [keyof MapMetaEntry, string][]).map(([key, label]) => (
                      <CheckField key={key} label={label} checked={!!selected[key]}
                        onChange={(checked) => update(getId(selected), { [key]: checked || undefined })} />
                    ))}
                  </div>

                  <div className="pbs-field-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    <Field label="Environment">
                      <OptionSelect value={selected.environment} options={ENVIRONMENTS} blank="Decided by terrain"
                        onChange={(v) => update(getId(selected), { environment: v || undefined })} />
                    </Field>
                    <Field label="Battle Background">
                      <IdInput label="Battle Background" options={backs} value={selected.battleBack} placeholder="Decided by the game" style={inp}
                        onChange={(name) => update(getId(selected), { battleBack: name || undefined })} />
                    </Field>
                    <Field label="Weather">
                      <OptionSelect value={selected.weather} options={WEATHERS} blank="None"
                        onChange={(v) => update(getId(selected), { weather: v || undefined, weatherChance: v ? selected.weatherChance ?? 100 : undefined })} />
                    </Field>
                    {selected.weather && (
                      <Field label="Weather chance (%)">
                        <input type="number" min={0} max={100} value={selected.weatherChance ?? 100} style={inp}
                          onChange={(e) => update(getId(selected), { weatherChance: parseInt(e.target.value, 10) || 0 })} />
                      </Field>
                    )}
                  </div>

                  <Row label="Where Teleport takes you" hint="Set this on the map inside a Pokémon Center. Choose the tile outside its door.">
                    <div className="town-map-pick">
                      <Choice empty="Not a Pokémon Center" onClick={() => setPlacing(true)}
                        value={selected.healingSpot ? `${mapNames.get(selected.healingSpot[0]) ?? `Map ${selected.healingSpot[0]}`} (${selected.healingSpot[1]}, ${selected.healingSpot[2]})` : ""} />
                      {selected.healingSpot && <button type="button" aria-label="Not a Pokémon Center" onClick={() => update(getId(selected), { healingSpot: undefined })}>×</button>}
                    </div>
                  </Row>
                  {placing && (
                    <MapPositionSheet projectPath={projectPath} mapInfos={infos} onClose={() => setPlacing(false)}
                      start={selected.healingSpot ? { mapId: selected.healingSpot[0], x: selected.healingSpot[1], y: selected.healingSpot[2] } : { mapId: selected.mapId, x: 0, y: 0 }}
                      onPick={({ mapId, x, y }) => { update(getId(selected), { healingSpot: [mapId, x, y] }); setPlacing(false); }} />
                  )}

                  <div className="pbs-field-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    {(["Town map number", "Town map X (square)", "Town map Y (square)"] as const).map((label, part) => (
                      <Field key={label} label={label}>
                        <input type="number" min={0} style={inp}
                          value={selected.mapPosition ? [selected.region ?? 0, ...selected.mapPosition][part] : ""}
                          onChange={(e) => {
                            const next = [selected.region ?? 0, ...(selected.mapPosition ?? [0, 0])];
                            next[part] = parseInt(e.target.value, 10) || 0;
                            update(getId(selected), { region: next[0], mapPosition: [next[1], next[2]] });
                          }} />
                      </Field>
                    ))}
                    <Field label="Dive map">
                      <OptionSelect value={selected.diveMap ? String(selected.diveMap) : undefined} blank="None"
                        options={[...mapNames].sort(([a], [b]) => a - b).map(([id, name]) => [String(id), `${id} — ${name}`] as const)}
                        onChange={(v) => update(getId(selected), { diveMap: Number(v) || undefined })} />
                    </Field>
                  </div>

                  <div className="pbs-field-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                    {([
                      ["wildBattleBGM", "Wild battle music"],
                      ["trainerBattleBGM", "Trainer battle music"],
                      ["wildVictoryBGM", "Wild victory music"],
                      ["trainerVictoryBGM", "Trainer victory music"],
                    ] as [keyof MapMetaEntry, string][]).map(([key, label]) => (
                      <Field key={key} label={label}>
                        <AssetPicker projectPath={projectPath} assetType="bgm" label={label} noneLabel="Game default" selectStyle={inp}
                          value={(selected[key] as string | undefined) ?? ""} onChange={(name) => update(getId(selected), { [key]: name || undefined })} />
                      </Field>
                    ))}
                  </div>

                  <Field label="Map Flags">
                    <ChipListEditor
                      values={selected.mapFlags ?? []}
                      options={MAP_FLAG_OPTIONS}
                      onChange={(v) => update(getId(selected), { mapFlags: v.length ? v : undefined })}
                      placeholder="e.g. DisableBoxLink…"
                    />
                  </Field>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Map Connections Editor ────────────────────────────────────────────────────

const DIRS = ["N", "S", "E", "W"] as const;
const OPPOSITE: Record<string, string> = { N: "S", S: "N", E: "W", W: "E" };

// ── Connections: visual canvas diagram ───────────────────────────────────────

function ConnectionsDiagram({
  connections,
  mapNames,
  entries,
}: {
  connections: MapConnection[];
  mapNames: Map<number, string>;
  entries: MapMetaEntry[];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#eff1f5";
    ctx.fillRect(0, 0, W, H);

    if (connections.length === 0) {
      ctx.fillStyle = "#8c8fa1";
      ctx.font = "12px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("No connections defined", W / 2, H / 2);
      return;
    }

    // Build layout: BFS from first map, place connected maps in N/S/E/W grid
    const DIR_DELTA: Record<string, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
    const gridPos = new Map<number, [number, number]>();
    const allIds = new Set<number>();
    connections.forEach((c) => { allIds.add(c.map1); allIds.add(c.map2); });

    // Try to use mapPosition from entries for layout
    let useGeo = false;
    const geoPos = new Map<number, [number, number]>();
    for (const id of allIds) {
      const entry = entries.find((e) => e.mapId === id);
      if (entry?.mapPosition) geoPos.set(id, entry.mapPosition);
    }
    if (geoPos.size >= allIds.size * 0.6) useGeo = true;

    if (useGeo) {
      // Normalize geographic positions to canvas space
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [, [gx, gy]] of geoPos) {
        minX = Math.min(minX, gx); maxX = Math.max(maxX, gx);
        minY = Math.min(minY, gy); maxY = Math.max(maxY, gy);
      }
      const pad = 60;
      const rx = maxX === minX ? 1 : (W - pad * 2) / (maxX - minX);
      const ry = maxY === minY ? 1 : (H - pad * 2) / (maxY - minY);
      for (const [id, [gx, gy]] of geoPos) {
        gridPos.set(id, [pad + (gx - minX) * rx, pad + (gy - minY) * ry]);
      }
      // Place remaining maps (no geo pos) in a row at bottom
      let xOff = pad;
      for (const id of allIds) {
        if (!gridPos.has(id)) { gridPos.set(id, [xOff, H - pad]); xOff += 100; }
      }
    } else {
      // BFS layout
      const BOX_W = 100, BOX_H = 36, GAP_X = 40, GAP_Y = 30;
      const STEP_X = BOX_W + GAP_X, STEP_Y = BOX_H + GAP_Y;
      const firstId = connections[0].map1;
      gridPos.set(firstId, [0, 0]);
      const queue = [firstId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        const [gx, gy] = gridPos.get(cur)!;
        for (const conn of connections) {
          let neighbor: number | null = null, delta: [number, number] | null = null;
          if (conn.map1 === cur) { neighbor = conn.map2; delta = DIR_DELTA[conn.dir1]; }
          else if (conn.map2 === cur) { neighbor = conn.map1; delta = DIR_DELTA[conn.dir2]; }
          if (neighbor == null || delta == null || gridPos.has(neighbor)) continue;
          gridPos.set(neighbor, [gx + delta[0], gy + delta[1]]);
          queue.push(neighbor);
        }
      }
      // Place disconnected maps
      let xi = 0;
      for (const id of allIds) {
        if (!gridPos.has(id)) { gridPos.set(id, [xi++, 3]); }
      }
      // Convert grid units to pixels, centering in canvas
      let minGx = Infinity, maxGx = -Infinity, minGy = Infinity, maxGy = -Infinity;
      for (const [, [gx, gy]] of gridPos) {
        minGx = Math.min(minGx, gx); maxGx = Math.max(maxGx, gx);
        minGy = Math.min(minGy, gy); maxGy = Math.max(maxGy, gy);
      }
      const gridW = (maxGx - minGx + 1) * STEP_X;
      const gridH = (maxGy - minGy + 1) * STEP_Y;
      const offX = (W - gridW) / 2 + BOX_W / 2;
      const offY = (H - gridH) / 2 + BOX_H / 2;
      for (const [id, [gx, gy]] of gridPos) {
        gridPos.set(id, [offX + (gx - minGx) * STEP_X, offY + (gy - minGy) * STEP_Y]);
      }
    }

    const BOX_W = useGeo ? 0 : 100, BOX_H = useGeo ? 0 : 36;

    // Draw connections (arrows)
    ctx.strokeStyle = "#7287fd";
    ctx.lineWidth = 2;
    for (const conn of connections) {
      const a = gridPos.get(conn.map1), b = gridPos.get(conn.map2);
      if (!a || !b) continue;
      const [ax, ay] = a, [bx, by] = b;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      // Arrow head toward b
      const angle = Math.atan2(by - ay, bx - ax);
      const ah = 8;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - ah * Math.cos(angle - 0.4), by - ah * Math.sin(angle - 0.4));
      ctx.lineTo(bx - ah * Math.cos(angle + 0.4), by - ah * Math.sin(angle + 0.4));
      ctx.closePath();
      ctx.fillStyle = "#7287fd";
      ctx.fill();
      // Direction label
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      ctx.fillStyle = "#4c4f69";
      ctx.font = "9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${conn.dir1}↔${conn.dir2}`, mx, my - 4);
    }

    // Draw map boxes
    for (const id of allIds) {
      const pos = gridPos.get(id);
      if (!pos) continue;
      const [px, py] = pos;
      const name = mapNames.get(id) ?? "";
      const label = `${id}`;
      const sublabel = name.length > 12 ? name.slice(0, 10) + "…" : name;

      if (!useGeo) {
        ctx.fillStyle = "#1e66f5";
        ctx.beginPath();
        ctx.roundRect(px - BOX_W / 2, py - BOX_H / 2, BOX_W, BOX_H, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 11px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, px, py - 4);
        ctx.font = "9px sans-serif";
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.fillText(sublabel, px, py + 8);
      } else {
        // Geo mode: just draw a pin + label
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#1e66f5";
        ctx.fill();
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#4c4f69";
        ctx.font = "9px sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`${label} ${sublabel}`, px + 9, py + 3);
      }
    }
  }, [connections, mapNames, entries]);

  return (
    <canvas
      ref={canvasRef}
      width={640}
      height={400}
      style={{ border: "1px solid var(--color-surface0)", borderRadius: 4, display: "block", maxWidth: "100%", background: "var(--color-base)" }}
    />
  );
}

function ConnectionsEditor({ projectPath, mapNames, entries }: { projectPath: string; mapNames: Map<number, string>; entries: MapMetaEntry[] }) {
  const [connections, setConnections] = useState<MapConnection[]>([]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "visual">("table");
  const snapshotRef = useRef<MapConnection[]>([]);
  const loadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadedRef.current = false;
    readRawPbsFile(projectPath, "map_connections.txt")
      .then((raw) => {
        if (cancelled) return;
        const parsed = parseConnections(raw);
        setConnections(parsed);
        snapshotRef.current = parsed;
        loadedRef.current = true;
        setDirty(false);
      })
      .catch((e) => { if (!cancelled) setError(String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [projectPath]);

  const save = async () => {
    if (!loadedRef.current) {
      const msg = "Cannot save connections: the file failed to load.";
      setError(msg);
      throw new Error(msg);
    }
    try {
      const text = await readRawPbsFile(projectPath, "map_connections.txt");
      const merged = mergeConnections(text, connections);
      if (merged !== text) await writeRawPbsFile(projectPath, "map_connections.txt", merged);
      // Line numbers move when rows are added or removed, so read them again.
      const saved = parseConnections(merged);
      setConnections(saved);
      snapshotRef.current = saved;
      setDirty(false);
    } catch (e) { setError(String(e)); throw e; }
  };

  // Register with the global save context so the PBS dirty badge / Apply / OK
  // and the unsaved-changes guard cover connections too.
  useEditorRegistration(
    "pbs-connections",
    save,
    () => { setConnections(snapshotRef.current); setDirty(false); },
    dirty
  );

  const update = (idx: number, patch: Partial<MapConnection>) => {
    setConnections((prev) => prev.map((c, i) => i === idx ? { ...c, ...patch } : c));
    setDirty(true);
  };

  const add = () => {
    const ids = Array.from(mapNames.keys()).sort((a, b) => a - b);
    const m1 = ids[0] ?? 1, m2 = ids[1] ?? 2;
    setConnections((prev) => [...prev, { map1: m1, dir1: "N", offset1: 0, map2: m2, dir2: "S", offset2: 0 }]);
    setDirty(true);
  };

  const remove = (idx: number) => { setConnections((prev) => prev.filter((_, i) => i !== idx)); setDirty(true); };

  const mapLabel = (id: number) => mapNames.has(id) ? `${id} — ${mapNames.get(id)}` : String(id);

  const mapIds = Array.from(mapNames.keys()).sort((a, b) => a - b);

  if (loading) return <div style={{ color: "var(--color-overlay0)", fontSize: 12 }}>Loading...</div>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {error && <div style={{ color: "var(--color-red)", fontSize: 12 }}>{error}</div>}
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-text)" }}>Map Connections ({connections.length})</span>
        <button className="pbs-add-button" onClick={add} style={{ fontSize: 11, padding: "3px 10px", background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>+ Add</button>
        {dirty && <button onClick={save} style={{ fontSize: 11, padding: "3px 10px", background: "var(--color-green)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>Save</button>}
        <div style={{ marginLeft: "auto", display: "flex", gap: 4 }}>
          {(["table", "visual"] as const).map((mode) => (
            <button key={mode} onClick={() => setViewMode(mode)} style={{
              fontSize: 10, padding: "2px 8px", borderRadius: 3, cursor: "pointer",
              background: viewMode === mode ? "var(--color-text)" : "var(--color-crust)",
              color: viewMode === mode ? "#fff" : "var(--color-subtext1)",
              border: "1px solid", borderColor: viewMode === mode ? "var(--color-text)" : "var(--color-surface0)",
            }}>{mode === "table" ? "Table" : "Visual"}</button>
          ))}
        </div>
      </div>

      {viewMode === "visual" ? (
        <ConnectionsDiagram connections={connections} mapNames={mapNames} entries={entries} />
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="pbs-connections" style={{ borderCollapse: "collapse", fontSize: 11, width: "100%" }}>
            <thead>
              <tr style={{ background: "var(--color-crust)" }}>
                {["Map A", "Dir", "Offset", "Map B", "Dir", "Offset", ""].map((h, i) => (
                  <th key={i} style={{ padding: "4px 8px", textAlign: "left", fontWeight: 600, color: "var(--color-subtext1)", borderBottom: "1px solid var(--color-surface0)", whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {connections.map((c, i) => (
                <tr key={i} style={{ background: i % 2 === 0 ? "var(--color-base)" : "var(--color-card)" }}>
                  <td style={{ padding: "3px 6px" }}>
                    <select aria-label="First map" value={c.map1} onChange={(e) => update(i, { map1: parseInt(e.target.value, 10) })} style={cellSel}>
                      {mapIds.map((id) => <option key={id} value={id}>{mapLabel(id)}</option>)}
                      {!mapNames.has(c.map1) && <option value={c.map1}>{c.map1}</option>}
                    </select>
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <select aria-label="Side of first map" value={c.dir1} onChange={(e) => { const d = e.target.value; update(i, { dir1: d, dir2: OPPOSITE[d] ?? c.dir2 }); }} style={{ ...cellSel, width: 52 }}>
                      {DIRS.map((d) => <option key={d}>{d}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <input type="number" aria-label="First map offset" value={c.offset1} onChange={(e) => update(i, { offset1: parseInt(e.target.value, 10) || 0 })} style={{ ...cellSel, width: 60 }} />
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <select aria-label="Second map" value={c.map2} onChange={(e) => update(i, { map2: parseInt(e.target.value, 10) })} style={cellSel}>
                      {mapIds.map((id) => <option key={id} value={id}>{mapLabel(id)}</option>)}
                      {!mapNames.has(c.map2) && <option value={c.map2}>{c.map2}</option>}
                    </select>
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <select aria-label="Side of second map" value={c.dir2} onChange={(e) => update(i, { dir2: e.target.value })} style={{ ...cellSel, width: 52 }}>
                      {DIRS.map((d) => <option key={d}>{d}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <input type="number" aria-label="Second map offset" value={c.offset2} onChange={(e) => update(i, { offset2: parseInt(e.target.value, 10) || 0 })} style={{ ...cellSel, width: 60 }} />
                  </td>
                  <td style={{ padding: "3px 6px" }}>
                    <button className="pbs-row-remove" aria-label="Remove" onClick={() => remove(i)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-peach)", fontSize: 14 }}>×</button>
                  </td>
                </tr>
              ))}
              {connections.length === 0 && (
                <tr><td colSpan={7} style={{ padding: "12px 8px", color: "var(--color-overlay0)", textAlign: "center" }}>No connections. Click "+ Add" to create one.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const cellSel: React.CSSProperties = {
  padding: "2px 5px", fontSize: 11, border: "1px solid var(--color-surface0)", borderRadius: 3,
  background: "var(--color-card)", color: "var(--color-text)", boxSizing: "border-box", width: "100%",
};
