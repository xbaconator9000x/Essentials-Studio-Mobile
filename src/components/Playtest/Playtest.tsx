import { useCallback, useEffect, useMemo, useState } from "react";
import type { MapInfo, ScriptEntry } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { exportProjectZip } from "../../services/archiveApi";
import { confirmEditor } from "../../services/editorDialog";
import {
  deletePlaytestCopy, errorTarget, playerFor, playtestCopy, playtestStart, preparePlaytest, readGameErrors, rememberedSetup, rememberSetup, startPlaytest,
  type GameError, type PlaytestCopy, type PlaytestSetup,
} from "../../services/playtest";
import type { Target } from "../../services/projectSearch";
import { isWebApp } from "../../services/runtime";
import { invoke, loadScriptList, loadSystemData } from "../../services/tauriApi";
import { MapPositionSheet, type MapPosition } from "../EventEditor/MapPositionSheet";
import { Amount, Choice, Options, RecordSheet, Row } from "../EventMaker/fields";
import { useMakerProject } from "../EventMaker/useMakerProject";
import { SearchSheet } from "../shared/SearchSheet";
import "../EventMaker/EventMaker.css";
import "./Playtest.css";

interface Props {
  projectPath: string;
  projectName: string;
  mapInfos: Record<number, MapInfo>;
  /** Where to begin, when it was opened from a place on a map. */
  from: MapPosition | null;
  /** The map to offer first when choosing a place. */
  mapId: number | null;
  /** An editor opened from here is on top. */
  covered: boolean;
  hasUnsaved: boolean;
  /** Resolves to whether everything is saved. */
  onSave: () => Promise<boolean>;
  onGo: (target: Target) => void;
  onClose: () => void;
}

const size = (bytes: number) => bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/** Plays the real game, from the title screen or any tile, in a copy that leaves the project alone. */
export function Playtest({ projectPath, projectName, mapInfos, from, mapId, covered, hasUnsaved, onSave, onGo, onClose }: Props) {
  const [setup, setSetup] = useState<PlaytestSetup>(() => ({ ...rememberedSetup(projectPath), ...(from ? { at: from } : {}) }));
  const [copy, setCopy] = useState<PlaytestCopy | null>(null);
  const [picking, setPicking] = useState<{ what: "map" | "switch" } | { what: "pokemon" | "items"; at: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [report, setReport] = useState("");
  const [scripts, setScripts] = useState<ScriptEntry[]>([]);
  const [switchNames, setSwitchNames] = useState<string[]>([]);
  const { records, need } = useMakerProject(projectPath);
  const player = playerFor(copy);
  useBackToClose(() => { if (!busy) onClose(); }, !covered);

  const change = (part: Partial<PlaytestSetup>) => setSetup((before) => ({ ...before, ...part }));
  useEffect(() => { rememberSetup(projectPath, setup); }, [projectPath, setup]);
  useEffect(() => { if (setup.at) { need("pokemon"); need("items"); } }, [setup.at, need]);
  useEffect(() => {
    loadScriptList(projectPath).then(setScripts, () => {});
    loadSystemData(projectPath).then((system) => setSwitchNames(system.switches ?? []), () => {});
  }, [projectPath]);
  const look = useCallback(() => isWebApp ? Promise.resolve() : playtestCopy(projectPath).then(setCopy, (cause) => setProblem(String(cause))), [projectPath]);
  useEffect(() => { void look(); }, [look]);

  // The game runs elsewhere, so what it wrote down is looked at now and then.
  useEffect(() => {
    if (isWebApp || covered) return;
    const read = () => { if (!document.hidden) void invoke<string>("playtest_errors", { projectPath }).then(setReport, () => {}); };
    read();
    const timer = setInterval(read, 2000);
    document.addEventListener("visibilitychange", read);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", read); };
  }, [projectPath, covered]);
  const errors = useMemo(() => readGameErrors(report), [report]);

  const work = async (doing: string, job: () => Promise<string | null>) => {
    setBusy(doing);
    setProblem(null);
    setNote(null);
    try { setNote(await job()); } catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(null); }
  };
  const saveFirst = async () => {
    if (hasUnsaved && !await onSave()) throw new Error("Your latest edits could not be saved, so the game was not started.");
  };
  const zip = () => work("Making the ZIP…", async () => {
    await saveFirst();
    const how = await exportProjectZip(projectPath, `${projectName} test copy`, (percent) => setBusy(`Making the ZIP… ${percent}%`), playtestStart(setup));
    return how === "cancelled" ? null : "Unpack the ZIP, then play the game in the folder. On a phone, JoiPlay can play it.";
  });
  const play = () => player === "zip" ? zip() : work("Getting the game ready…", async () => {
    await saveFirst();
    const folder = await preparePlaytest(projectPath, setup, (done) => setBusy(`Getting the game ready… ${Math.floor(done * 100)}%`));
    setReport("");
    try {
      await startPlaytest(projectPath);
    } finally {
      void look();
    }
    return player === "joiplay" ? `JoiPlay is open. The first time, tap + there and choose Game.exe in ${folder.replace("/storage/emulated/0/", "")}. After that, just tap the game.`
      : "The game is starting. The first time takes a while, because it reads in all of its data.";
  });

  const nameOf = (base: "pokemon" | "items", id: string) => records[base]?.find((record) => record.id === id)?.name ?? id;
  const { at, party, items, switches } = setup;
  const place = at && `${mapInfos[at.mapId]?.name ?? `Map ${at.mapId}`}, tile ${at.x}, ${at.y}`;
  const first: MapPosition = at ?? { mapId: mapId ?? Number(Object.keys(mapInfos)[0] ?? 1), x: 0, y: 0 };

  return (
    <div className="event-maker playtest" role="dialog" aria-modal="true" aria-label="Play the game" aria-hidden={covered || undefined}>
      <header>
        <button type="button" aria-label="Close play the game" disabled={busy !== null} onClick={onClose}>×</button>
        <div><h2>Play the game</h2></div>
      </header>
      <div className="event-maker-body">
        {errors.length > 0 && (
          <section className="playtest-errors" aria-label="Errors from the game">
            <h3>{errors.length === 1 ? "The game hit an error" : `The game hit ${errors.length} errors`}</h3>
            {errors.slice(0, 20).map((error, index) => <ErrorCard key={`${error.when}-${index}`} error={error} mapName={(id) => mapInfos[id]?.name} scripts={scripts} onGo={onGo} />)}
          </section>
        )}
        <Row label="Start at">
          <Options label="Start at" value={at ? "here" : "title"} options={[["title", "Title screen"], ["here", "A place I choose"]]}
            onChange={(where) => where === "title" ? change({ at: null }) : setPicking({ what: "map" })} />
        </Row>
        {!at && <p className="event-maker-about">The whole game, as a player would see it.</p>}
        {at && (
          <>
            <Row label="Place"><Choice value={place ?? ""} empty="Choose a place" onClick={() => setPicking({ what: "map" })} /></Row>
            <Row label="Facing">
              <Options label="Facing" value={setup.facing} options={[[2, "Down"], [4, "Left"], [6, "Right"], [8, "Up"]]} onChange={(facing) => change({ facing })} />
            </Row>
            <Row label="Party" hint={party.length ? undefined : "Without a Pokémon, nothing in the grass will battle."}>
              {party.map(({ species, level }, index) => (
                <div key={index} className="event-maker-pair">
                  <Choice value={nameOf("pokemon", species)} empty="Choose" onClick={() => setPicking({ what: "pokemon", at: index })} />
                  <Amount label={`Level of ${nameOf("pokemon", species)}`} value={level} most={100} onChange={(next) => change({ party: party.map((one, i) => i === index ? { ...one, level: next } : one) })} />
                  <button type="button" aria-label={`Remove ${nameOf("pokemon", species)}`} onClick={() => change({ party: party.filter((_, i) => i !== index) })}>×</button>
                </div>
              ))}
              {party.length < 6 && <button type="button" className="event-maker-add" onClick={() => setPicking({ what: "pokemon", at: party.length })}>+ Add a Pokémon</button>}
            </Row>
            <Row label="Bag">
              {items.map(({ item, quantity }, index) => (
                <div key={index} className="event-maker-pair">
                  <Choice value={nameOf("items", item)} empty="Choose" onClick={() => setPicking({ what: "items", at: index })} />
                  <Amount label={`How many ${nameOf("items", item)}`} value={quantity} most={999} onChange={(next) => change({ items: items.map((one, i) => i === index ? { ...one, quantity: next } : one) })} />
                  <button type="button" aria-label={`Remove ${nameOf("items", item)}`} onClick={() => change({ items: items.filter((_, i) => i !== index) })}>×</button>
                </div>
              ))}
              <button type="button" className="event-maker-add" onClick={() => setPicking({ what: "items", at: items.length })}>+ Add an item</button>
            </Row>
            <Row label="Badges">
              <Options label="Badges" value={setup.badges} options={[0, 1, 2, 3, 4, 5, 6, 7, 8].map((many) => [many, String(many)] as const)} onChange={(badges) => change({ badges })} />
            </Row>
            <Row label="Switches turned on" hint="To test a later part of the story.">
              {switches.map((id) => (
                <div key={id} className="playtest-switch"><span>{String(id).padStart(4, "0")} {switchNames[id]}</span>
                  <button type="button" aria-label={`Leave switch ${id} off`} onClick={() => change({ switches: switches.filter((one) => one !== id) })}>×</button></div>
              ))}
              <button type="button" className="event-maker-add" disabled={!switchNames.length} onClick={() => setPicking({ what: "switch" })}>+ Turn on a switch</button>
            </Row>
          </>
        )}
        <details className="playtest-more">
          <summary>How this works</summary>
          <p>The game runs from a test copy, so nothing in it can change your project. Starting at a place keeps its saves in the copy too, apart from your real ones.</p>
          {player === "joiplay" && <p>JoiPlay, a separate free app, plays the copy. It needs its RPG Maker plugin, and permission to see your files.</p>}
          {player === "zip" && <p>{isWebApp ? "A website cannot run the game itself, so you get the copy as a ZIP." : "Nothing here can run the game, so you get the copy as a ZIP. A Game.exe in the project lets it start from here on Windows."} It opens with JoiPlay on Android, or Game.exe on Windows.</p>}
          {copy?.folder && <p>The copy is in {copy.folder.replace("/storage/emulated/0/", "")}</p>}
          {copy?.folder && <button type="button" disabled={busy !== null} onClick={() => void confirmEditor("Delete the test copy, and any test saves in it? Your project stays as it is.").then((yes) => {
            if (yes) void work("Deleting the test copy…", async () => { await deletePlaytestCopy(projectPath); await look(); return "The test copy is deleted."; });
          })}>Delete the test copy</button>}
          {player !== "zip" && <button type="button" disabled={busy !== null} onClick={() => void zip()}>Save it as a ZIP instead</button>}
        </details>
      </div>
      <footer>
        {problem && <p className="playtest-note is-problem" role="alert">{problem}</p>}
        {note && <p className="playtest-note" role="status">{note}</p>}
        {(busy || hasUnsaved || (copy && copy.bytes > 5e6 && player !== "zip")) && (
          <p role="status">{busy ?? [hasUnsaved && "Saves your edits first.", copy && copy.bytes > 5e6 && player !== "zip" && `Copies ${size(copy.bytes)} of the game${copy.folder ? "" : ", this time only"}.`].filter(Boolean).join(" ")}</p>
        )}
        <button type="button" className="is-main" disabled={busy !== null} onClick={() => void play()}>
          {player === "zip" ? "Save a test copy" : player === "joiplay" ? "Play in JoiPlay" : "Play"}</button>
      </footer>
      {picking?.what === "map" && <MapPositionSheet projectPath={projectPath} mapInfos={mapInfos} start={first}
        onPick={(spot) => { change({ at: spot }); setPicking(null); }} onClose={() => setPicking(null)} />}
      {(picking?.what === "pokemon" || picking?.what === "items") && (
        <RecordSheet kind={picking.what} records={records[picking.what]} onClose={() => setPicking(null)} onPick={(id) => {
          const { what, at: index } = picking;
          if (what === "pokemon") change({ party: index < party.length ? party.map((one, i) => i === index ? { ...one, species: id } : one) : [...party, { species: id, level: party.at(-1)?.level ?? 10 }] });
          else change({ items: index < items.length ? items.map((one, i) => i === index ? { ...one, item: id } : one) : [...items, { item: id, quantity: 1 }] });
          setPicking(null);
        }} />
      )}
      {picking?.what === "switch" && <SearchSheet title="Turn on a switch" items={switchNames.map((name, id) => ({ id, name })).slice(1)} value={0} digits={4}
        onPick={(id) => { if (!switches.includes(id)) change({ switches: [...switches, id].sort((a, b) => a - b) }); setPicking(null); }} onClose={() => setPicking(null)} />}
    </div>
  );
}

function ErrorCard({ error, mapName, scripts, onGo }: { error: GameError; mapName: (id: number) => string | undefined; scripts: readonly ScriptEntry[]; onGo: (target: Target) => void }) {
  const target = errorTarget(error, mapName, scripts);
  const map = mapName(error.event?.mapId ?? error.mapId);
  const where = error.event ? `Event ${error.event.id} on ${map ?? `map ${error.event.mapId}`}` : error.common ? "A common event" : map && `While on ${map}`;
  return (
    <article>
      {where && <strong>{where}</strong>}
      <p>{error.message}</p>
      {error.source && <pre>{error.source}</pre>}
      <div>
        {target && <button type="button" onClick={() => onGo(target)}>{target.type === "event" ? "Open the event" : `Open ${error.script!.name}`}</button>}
        <details><summary>Details</summary><pre>{error.details}</pre></details>
      </div>
    </article>
  );
}
