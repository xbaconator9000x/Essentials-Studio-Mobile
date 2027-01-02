import { GameName } from "../controls/GameName";
import { GameFont } from "../controls/GameFont";
import { useState, useEffect, useCallback, useRef } from "react";
import type { RpgSystemData, RpgAudioFile } from "../../../types/rpgTypes";
import { loadSystemData, saveSystemData } from "../../../services/tauriApi";
import { useEditorRegistration } from "../../../context/ProjectSaveContext";
import { useDatabaseNames } from "../DatabaseContext";
import { AssetPicker, AudioAssetPicker } from "../controls/AssetPicker";
import { IdSelect } from "../controls/IdSelect";
import { NameList } from "../controls/NameList";
import { MapPositionSheet } from "../../EventEditor/MapPositionSheet";
import type { MapInfo } from "../../../types";

interface Props { projectPath: string; mapInfos?: Record<number, MapInfo> }

function AudioField({ label, audio, audioType, projectPath, onChange }: {
  label: string;
  audio: RpgAudioFile;
  audioType: string; // "BGM", "BGS", "ME", "SE"
  projectPath: string;
  onChange: (a: RpgAudioFile) => void;
}) {
  return (
    <div className="db-field db-audio">
      <span className="db-field-label wide">{label}</span>
      <div className="db-audio-file">
        <AudioAssetPicker projectPath={projectPath} assetType={audioType} label={label} value={audio.name} onChange={name => onChange({ ...audio, name })} />
      </div>
      <label><span>Volume</span><input type="number" value={audio.volume} min={0} max={100} title="Volume" onChange={e => onChange({ ...audio, volume: +e.target.value })} /></label>
      <label><span>Pitch</span><input type="number" value={audio.pitch} min={50} max={150} title="Pitch" onChange={e => onChange({ ...audio, pitch: +e.target.value })} /></label>
    </div>
  );
}

export function SystemTab({ projectPath, mapInfos }: Props) {
  const [sys, setSys] = useState<RpgSystemData | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pathRef = useRef(projectPath);
  const snapshotRef = useRef<RpgSystemData | null>(null);
  const [placing, setPlacing] = useState(false);
  const names = useDatabaseNames();

  useEffect(() => {
    pathRef.current = projectPath;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setDirty(false);

    loadSystemData(projectPath)
      .then(data => {
        if (!cancelled) {
          setSys(data);
          snapshotRef.current = data;
        }
      })
      .catch(err => { if (!cancelled) setError(String(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [projectPath]);

  const u = useCallback((patch: Partial<RpgSystemData>) => {
    setSys(prev => prev ? { ...prev, ...patch } : prev);
    setDirty(true);
  }, []);

  const uAudio = useCallback((key: keyof RpgSystemData, audio: RpgAudioFile) => {
    u({ [key]: audio } as Partial<RpgSystemData>);
  }, [u]);

  const save = useCallback(async () => {
    if (!sys) return;
    try {
      setLoading(true);
      setError(null);
      await saveSystemData(pathRef.current, sys);
      snapshotRef.current = sys;
      setDirty(false);
    } finally {
      setLoading(false);
    }
  }, [sys]);

  const cancel = useCallback(() => {
    if (snapshotRef.current) {
      setSys(snapshotRef.current);
      setDirty(false);
    }
  }, []);

  useEditorRegistration("db-System.rxdata", save, cancel, dirty);

  // Party member editing
  const addPartyMember = () => {
    if (!sys) return;
    const nextActor = names.actors.find(a => !sys.party_members.includes(a.id))?.id ?? 1;
    u({ party_members: [...sys.party_members, nextActor] });
  };
  const removePartyMember = (idx: number) => {
    if (!sys) return;
    u({ party_members: sys.party_members.filter((_, i) => i !== idx) });
  };
  const updatePartyMember = (idx: number, actorId: number) => {
    if (!sys) return;
    const copy = [...sys.party_members];
    copy[idx] = actorId;
    u({ party_members: copy });
  };

  // Switch / Variable name helpers
  const updateSwitchName = (idx: number, name: string) => {
    if (!sys) return;
    const copy = [...sys.switches];
    copy[idx] = name;
    u({ switches: copy });
  };
  const updateVariableName = (idx: number, name: string) => {
    if (!sys) return;
    const copy = [...sys.variables];
    copy[idx] = name;
    u({ variables: copy });
  };
  const changeSwitchCount = (newCount: number) => {
    if (!sys) return;
    const copy = [...sys.switches];
    // Index 0 is always empty, actual switches start at 1
    while (copy.length < newCount + 1) copy.push("");
    if (copy.length > newCount + 1) copy.length = newCount + 1;
    u({ switches: copy });
  };
  const changeVariableCount = (newCount: number) => {
    if (!sys) return;
    const copy = [...sys.variables];
    while (copy.length < newCount + 1) copy.push("");
    if (copy.length > newCount + 1) copy.length = newCount + 1;
    u({ variables: copy });
  };

  if (loading && !sys) return <div className="db-loading">Loading System...</div>;
  if (error && !sys) return <div className="db-loading" style={{ color: "var(--color-red)" }}>{error}</div>;
  if (!sys) return <div className="db-loading">No system data</div>;

  const audio = (label: string, key: keyof RpgSystemData, audioType: string) => (
    <AudioField key={key} label={label} audio={sys[key] as RpgAudioFile} audioType={audioType} projectPath={projectPath}
      onChange={(value) => uAudio(key, value)} />
  );
  const graphic = (label: string, assetType: string, key: "windowskin_name" | "title_name" | "gameover_name" | "battle_transition" | "battleback_name" | "battler_name") => (
    <div className="db-field"><span className="db-field-label wide">{label}</span>
      <AssetPicker projectPath={projectPath} assetType={assetType} value={sys[key]} onChange={(name) => u({ [key]: name })} /></div>
  );
  const maps = Object.entries(mapInfos ?? {}).map(([id, info]) => ({ id: Number(id), name: info.name })).sort((a, b) => a.id - b.id);

  return (
    <div className="db-content">
      <div className="db-detail-panel" style={{ maxWidth: "100%" }}>
        <div className="db-columns">
          <div className="db-column">
            <GameName projectPath={projectPath} />
            <GameFont projectPath={projectPath} />
            <div className="db-section">
              <div className="db-section-title">Where the game starts</div>
              <div className="db-field"><span className="db-field-label wide">Map</span>
                <select aria-label="Starting map" value={sys.start_map_id} onChange={(e) => u({ start_map_id: +e.target.value })}>
                  {!maps.some((map) => map.id === sys.start_map_id) && <option value={sys.start_map_id}>Map {sys.start_map_id} (missing)</option>}
                  {maps.map((map) => <option key={map.id} value={map.id}>{String(map.id).padStart(3, "0")}: {map.name}</option>)}
                </select>
              </div>
              <div className="db-field"><span className="db-field-label wide">X</span><input type="number" aria-label="Starting X" value={sys.start_x} min={0} onChange={(e) => u({ start_x: +e.target.value })} /></div>
              <div className="db-field"><span className="db-field-label wide">Y</span><input type="number" aria-label="Starting Y" value={sys.start_y} min={0} onChange={(e) => u({ start_y: +e.target.value })} /></div>
              <button type="button" className="db-wide-button" onClick={() => setPlacing(true)}>Choose on the map…</button>
            </div>
            <div className="db-section">
              <div className="db-section-title">Music</div>
              {audio("Title screen", "title_bgm", "BGM")}
              {audio("Battle", "battle_bgm", "BGM")}
              {audio("Battle won", "battle_end_me", "ME")}
            </div>
          </div>
          <div className="db-column">
            <div className="db-section">
              <div className="db-section-title">Sounds and windows</div>
              {audio("Cursor", "cursor_se", "SE")}
              {audio("Decision", "decision_se", "SE")}
              {audio("Cancel", "cancel_se", "SE")}
              {audio("Buzzer", "buzzer_se", "SE")}
              {graphic("Windowskin", "Windowskins", "windowskin_name")}
            </div>
          </div>
        </div>

        <NameList what="Switch" plural="Switches" names={sys.switches} onRename={updateSwitchName} onCount={changeSwitchCount} />
        <NameList what="Variable" plural="Variables" names={sys.variables} onRename={updateVariableName} onCount={changeVariableCount} />

        <details className="db-unused">
          <summary>Not used by Essentials</summary>
          <p>RPG Maker XP keeps these, but Essentials games ignore them.</p>
          <div className="db-columns">
            <div className="db-column">
              <div className="db-section">
                <div className="db-section-title">Graphics</div>
                {graphic("Title Screen", "Titles", "title_name")}
                {graphic("Game Over", "Gameovers", "gameover_name")}
                {graphic("Battle Transition", "Transitions", "battle_transition")}
                {graphic("Battleback", "Battlebacks", "battleback_name")}
                {graphic("Battler Graphic", "Battlers", "battler_name")}
                <div className="db-field"><span className="db-field-label wide">Battler Hue</span><input type="number" value={sys.battler_hue} min={0} max={360} onChange={(e) => u({ battler_hue: +e.target.value })} /></div>
              </div>
              <div className="db-section">
                <div className="db-section-title">Party Members</div>
                {sys.party_members.map((actorId, idx) => (
                  <div key={idx} className="db-field">
                    <IdSelect value={actorId} entries={names.actors} onChange={(id) => updatePartyMember(idx, id)} />
                    <button type="button" className="db-row-remove" aria-label={`Remove party member ${idx + 1}`} onClick={() => removePartyMember(idx)}>×</button>
                  </div>
                ))}
                <button type="button" className="db-wide-button" onClick={addPartyMember}>+ Add Member</button>
              </div>
              <div className="db-section">
                <div className="db-section-title">Battle Test</div>
                <div className="db-field"><span className="db-field-label wide">Test Troop ID</span><input type="number" value={sys.test_troop_id} min={1} onChange={(e) => u({ test_troop_id: +e.target.value })} /></div>
              </div>
            </div>
            <div className="db-column">
              <div className="db-section">
                <div className="db-section-title">Sounds</div>
                {audio("Game Over ME", "gameover_me", "ME")}
                {audio("Equip SE", "equip_se", "SE")}
                {audio("Shop SE", "shop_se", "SE")}
                {audio("Save SE", "save_se", "SE")}
                {audio("Load SE", "load_se", "SE")}
                {audio("Battle Start SE", "battle_start_se", "SE")}
                {audio("Escape SE", "escape_se", "SE")}
                {audio("Actor Collapse", "actor_collapse_se", "SE")}
                {audio("Enemy Collapse", "enemy_collapse_se", "SE")}
              </div>
              <div className="db-section">
                <div className="db-section-title">Vocabulary</div>
                {Object.entries(sys.words).map(([key, val]) => (
                  <div key={key} className="db-field">
                    <span className="db-field-label wide">{key}</span>
                    <input type="text" aria-label={key} value={val} onChange={(e) => u({ words: { ...sys.words, [key]: e.target.value } })} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </details>
      </div>
      {placing && (
        <MapPositionSheet projectPath={projectPath} mapInfos={mapInfos}
          start={{ mapId: sys.start_map_id, x: sys.start_x, y: sys.start_y }}
          onPick={({ mapId, x, y }) => { u({ start_map_id: mapId, start_x: x, start_y: y }); setPlacing(false); }}
          onClose={() => setPlacing(false)} />
      )}
    </div>
  );
}
