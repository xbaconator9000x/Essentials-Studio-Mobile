import { useCallback, useState, useEffect, useRef } from "react";
import { loadMetadata } from "../../../services/pbsUnified";
import { saveMetadata } from "../../../services/pbsDistributor";
import { usePbsEntityContext } from "../PbsEntityContext";
import { useEditorRegistration } from "../../../context/ProjectSaveContext";
import { savePbsSnapshot } from "../../../services/pbsSaveGuards";
import { DIRECTIONS } from "../../../services/pbsOptions";
import type { MetadataEntry, PlayerChar } from "../../../types/pbsEntityTypes";
import { ChipListEditor } from "../shared/ChipListEditor";
import { previewAudioSafe } from "../../../services/tauriApi";
import { ProjectGraphic } from "../../shared/ProjectGraphic";
import { Field, OptionSelect, inp } from "../shared/form";

const nextPlayer = (chars: PlayerChar[]): PlayerChar =>
  ({ number: Math.max(0, ...chars.map((char) => char.number)) + 1, trainerType: "", walkCharset: "" });

function BgmField({
  label, value, projectPath, type = "BGM",
  onChange,
}: {
  label: string; value?: string; projectPath: string; type?: "BGM" | "ME";
  onChange: (v: string | undefined) => void;
}) {
  return (
    <Field label={label}>
      <div style={{ display: "flex", gap: 6 }}>
        <input
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || undefined)}
          style={{ ...inp, flex: 1 }}
          placeholder="e.g. Battle Trainer"
        />
        {value && (
          <button
            onClick={() => previewAudioSafe(projectPath, type, value, 0.8)}
            style={{ padding: "4px 8px", fontSize: 11, background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 4, cursor: "pointer" }}
          >▶</button>
        )}
      </div>
    </Field>
  );
}

function PlayerCharEditor({
  char, projectPath, trainerTypeNames,
  onChange, onRemove,
}: {
  char: PlayerChar; projectPath: string; trainerTypeNames: string[];
  onChange: (patch: Partial<PlayerChar>) => void;
  onRemove: () => void;
}) {
  return (
    <div style={{ border: "1px solid var(--color-surface0)", borderRadius: 6, padding: 12, background: "var(--color-card)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <TrainerSprite projectPath={projectPath} id={char.trainerType} />
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--color-subtext1)" }}>
            Player {char.number}
          </span>
        </div>
        <button onClick={onRemove} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-peach)", fontSize: 14 }}>×</button>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Field label="Trainer Type">
            <select
              value={char.trainerType}
              onChange={(e) => onChange({ trainerType: e.target.value })}
              style={{ ...inp, width: 180 }}
            >
              {!trainerTypeNames.includes(char.trainerType) && char.trainerType && (
                <option value={char.trainerType}>{char.trainerType}</option>
              )}
              {trainerTypeNames.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Field>
          <Field label="Walk Charset">
            <input value={char.walkCharset} onChange={(e) => onChange({ walkCharset: e.target.value })} style={{ ...inp, width: 150 }} />
          </Field>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {([
            ["runCharset", "Run"],
            ["cycleCharset", "Cycle"],
            ["surfCharset", "Surf"],
            ["diveCharset", "Dive"],
            ["fishCharset", "Fish"],
            ["surfFishCharset", "Surf+Fish"],
          ] as [keyof PlayerChar, string][]).map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                value={(char[key] as string) ?? ""}
                onChange={(e) => onChange({ [key]: e.target.value || undefined })}
                style={{ ...inp, width: 110 }}
                placeholder="—"
              />
            </Field>
          ))}
        </div>
        <Field label="Home Override (Map ID, X, Y, Direction)">
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {([0, 1, 2] as const).map((i) => (
              <input
                key={i}
                type="number"
                value={char.home?.[i] ?? ""}
                placeholder={["Map", "X", "Y"][i]}
                onChange={(e) => {
                  const h: [number, number, number, string] = [...(char.home ?? [0, 0, 0, "2"])] as [number, number, number, string];
                  h[i] = parseInt(e.target.value, 10) || 0;
                  onChange({ home: h });
                }}
                style={{ ...inp, width: 65 }}
              />
            ))}
            <OptionSelect label="Direction" value={char.home?.[3]} options={DIRECTIONS} blank="—" style={{ ...inp, width: 90 }}
              onChange={(direction) => {
                const [map, x, y] = char.home ?? [0, 0, 0];
                onChange({ home: [map, x, y, direction || "2"] });
              }} />
            {char.home && (
              <button onClick={() => onChange({ home: undefined })} style={{ padding: "4px 8px", background: "none", border: "1px solid var(--color-surface0)", borderRadius: 4, cursor: "pointer", color: "var(--color-peach)", fontSize: 11 }}>Clear</button>
            )}
          </div>
        </Field>
      </div>
    </div>
  );
}

function TrainerSprite({ projectPath, id }: { projectPath: string; id: string }) {
  if (!id) return <span style={{ width: 32, height: 32, display: "inline-block" }} />;
  return <ProjectGraphic projectPath={projectPath} path={`Trainers/${id}.png`} size={32} />;
}

export function SettingsPanel() {
  const { projectPath, pbsIndex, mapNames } = usePbsEntityContext();
  const trainerTypeNames = pbsIndex.get("trainer_types.txt") ?? [];
  const itemNames = pbsIndex.get("items.txt") ?? [];

  // Build sorted map list for the map selector
  const mapList = Array.from(mapNames.entries()).sort((a, b) => a[0] - b[0]);

  const [meta, setMeta] = useState<MetadataEntry | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshotRef = useRef<MetadataEntry | null>(null);
  const metaRef = useRef<MetadataEntry | null>(null);
  const revisionRef = useRef(0);
  const savingRef = useRef<Promise<void> | null>(null);
  const identityRef = useRef(projectPath);
  identityRef.current = projectPath;
  metaRef.current = meta;

  useEffect(() => {
    let cancelled = false;
    revisionRef.current += 1;
    metaRef.current = null;
    snapshotRef.current = null;
    setMeta(null);
    setDirty(false);
    setError(null);
    setLoading(true);
    loadMetadata(projectPath)
      .then((data) => {
        if (cancelled) return;
        revisionRef.current += 1;
        metaRef.current = data;
        setMeta(data);
        snapshotRef.current = structuredClone(data);
        setDirty(false);
      })
      .catch((err) => { if (!cancelled) setError(String(err)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [projectPath]);

  const update = (patch: Partial<MetadataEntry>) => {
    revisionRef.current += 1;
    setMeta((prev) => prev ? { ...prev, ...patch } : prev);
    setDirty(true);
  };

  const doSave = useCallback(async () => {
    if (!metaRef.current) {
      const msg = "Cannot save settings: metadata has not loaded successfully";
      setError(msg);
      throw new Error(msg);
    }
    if (savingRef.current) throw new Error("PBS settings save already in progress");

    const payload = structuredClone(metaRef.current);
    const revision = revisionRef.current;
    const identity = identityRef.current;
    const operation = (async () => {
      setLoading(true);
      setError(null);
      try {
        await savePbsSnapshot(
          payload,
          (snapshot) => saveMetadata(projectPath, snapshot),
          () => {
            if (identityRef.current === identity) snapshotRef.current = payload;
          },
          () => setDirty(false),
          () => identityRef.current === identity && revisionRef.current === revision,
        );
      } catch (err) {
        if (identityRef.current === identity) setError(`Save failed: ${err}`);
        throw err; // The active Settings panel must propagate failures to Save All.
      } finally {
        if (identityRef.current === identity) setLoading(false);
      }
    })();
    savingRef.current = operation;
    try {
      await operation;
    } finally {
      if (savingRef.current === operation) savingRef.current = null;
    }
  }, [projectPath]);

  const doCancel = useCallback(() => {
    if (savingRef.current) {
      setError("Wait for the PBS settings save to finish before discarding changes");
      return;
    }
    revisionRef.current += 1;
    metaRef.current = snapshotRef.current;
    setMeta(snapshotRef.current);
    setDirty(false);
  }, []);

  useEditorRegistration("pbs-settings", doSave, doCancel, dirty);

  if (loading) return <div style={{ padding: 20, color: "var(--color-overlay0)", fontSize: 12 }}>Loading...</div>;
  if (!meta) return error ? <div style={{ padding: 20, color: "var(--color-red)", fontSize: 12 }}>{error}</div> : null;

  const updateChar = (idx: number, patch: Partial<PlayerChar>) => {
    const chars = [...meta.playerChars];
    chars[idx] = { ...chars[idx], ...patch };
    update({ playerChars: chars });
  };

  return (
    <div style={{ flex: 1, overflow: "auto", padding: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: "var(--color-text)", borderBottom: "1px solid var(--color-surface0)", paddingBottom: 8, marginBottom: 16 }}>
        Global Project Settings
      </div>
      {error && <div role="alert" style={{ color: "var(--color-red)", fontSize: 12, marginBottom: 12 }}>{error}</div>}

      <Section title="Where the player wakes up after losing">
        <p style={{ margin: "0 0 10px", fontSize: 13, lineHeight: 1.4, color: "var(--color-subtext0)" }}>Used until they heal at a Pokémon Center. Where a new game starts is in Database, under System.</p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Field label="Map">
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <select
                value={meta.startingMap}
                onChange={(e) => update({ startingMap: parseInt(e.target.value, 10) || 0 })}
                style={{ ...inp, minWidth: 180 }}
              >
                {mapList.map(([id, name]) => (
                  <option key={id} value={id}>{id} — {name}</option>
                ))}
                {!mapNames.has(meta.startingMap) && (
                  <option value={meta.startingMap}>{meta.startingMap} (unknown)</option>
                )}
              </select>
            </div>
          </Field>
          <Field label="X">
            <input type="number" value={meta.startingX} onChange={(e) => update({ startingX: parseInt(e.target.value, 10) || 0 })} style={{ ...inp, width: 70 }} />
          </Field>
          <Field label="Y">
            <input type="number" value={meta.startingY} onChange={(e) => update({ startingY: parseInt(e.target.value, 10) || 0 })} style={{ ...inp, width: 70 }} />
          </Field>
          <Field label="Direction">
            <OptionSelect value={meta.startingDirection} options={DIRECTIONS} onChange={(v) => update({ startingDirection: v })} />
          </Field>
          <Field label="Start Money">
            <input type="number" value={meta.startMoney ?? ""} onChange={(e) => update({ startMoney: parseInt(e.target.value, 10) || undefined })} style={{ ...inp, width: 90 }} placeholder="3000" />
          </Field>
        </div>
        <Field label="Start Item Storage">
          <ChipListEditor
            values={meta.startItemStorage ?? []}
            options={itemNames}
            onChange={(v) => update({ startItemStorage: v.length ? v : undefined })}
            placeholder="Item IDs pre-placed in PC…"
          />
        </Field>
        <Field label="Storage Creator">
          <input
            value={meta.storageCreator ?? ""}
            onChange={(e) => update({ storageCreator: e.target.value })}
            style={{ ...inp, maxWidth: 300 }}
          />
        </Field>
      </Section>

      <Section title="Music">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
          <BgmField label="Wild Battle BGM" value={meta.wildBattleBGM} projectPath={projectPath} onChange={(v) => update({ wildBattleBGM: v })} />
          <BgmField label="Trainer Battle BGM" value={meta.trainerBattleBGM} projectPath={projectPath} onChange={(v) => update({ trainerBattleBGM: v })} />
          <BgmField label="Wild Victory BGM" value={meta.wildVictoryBGM} projectPath={projectPath} onChange={(v) => update({ wildVictoryBGM: v })} />
          <BgmField label="Trainer Victory BGM" value={meta.trainerVictoryBGM} projectPath={projectPath} onChange={(v) => update({ trainerVictoryBGM: v })} />
          <BgmField label="Wild Capture ME" value={meta.wildCaptureME} projectPath={projectPath} type="ME" onChange={(v) => update({ wildCaptureME: v })} />
          <BgmField label="Surf BGM" value={meta.surfBGM} projectPath={projectPath} onChange={(v) => update({ surfBGM: v })} />
          <BgmField label="Bicycle BGM" value={meta.bicycleBGM} projectPath={projectPath} onChange={(v) => update({ bicycleBGM: v })} />
        </div>
      </Section>

      <Section title="Player Characters">
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {meta.playerChars.map((char, i) => (
            <PlayerCharEditor
              key={char.number}
              char={char}
              projectPath={projectPath}
              trainerTypeNames={trainerTypeNames}
              onChange={(patch) => updateChar(i, patch)}
              onRemove={() => update({ playerChars: meta.playerChars.filter((_, j) => j !== i) })}
            />
          ))}
        </div>
        {meta.playerChars.length < 8 && (
          <button
            onClick={() => update({ playerChars: [...meta.playerChars, nextPlayer(meta.playerChars)] })}
            style={{ fontSize: 11, padding: "3px 10px", background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer", marginTop: 8 }}
          >
            + Add Player Character
          </button>
        )}
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "var(--color-subtext1)", marginBottom: 8, borderBottom: "1px solid var(--color-mantle)", paddingBottom: 4 }}>
        {title}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{children}</div>
    </div>
  );
}


