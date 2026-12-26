import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { MapInfo } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { saveTexts } from "../../services/gameText/save";
import { cannotUse, carryEdits, codeChanges, gatherTexts, replaceIn, type FindReplace, type TextEntry, type TextPlace } from "../../services/gameText/texts";
import { readTranslation, writeTranslation, type TranslationResult } from "../../services/gameText/translation";
import { loadAllPbs } from "../../services/projectCheck";
import { scanProject } from "../../services/projectScan";
import type { Target } from "../../services/projectSearch";
import { exportCsv } from "../../services/textExport";
import { BottomSheet } from "../shared/BottomSheet";
import { SearchSheet } from "../shared/SearchSheet";
import "./GameText.css";

interface Props {
  projectPath: string;
  projectTitle: string;
  mapInfos: Record<number, MapInfo>;
  /** An editor opened from here is on top. */
  covered: boolean;
  onGo: (target: Target) => void;
  /** Names in game data may have changed. */
  onSaved: () => void;
  onClose: () => void;
}

type Show = "talk" | "data" | "changed";
const STEP = 80;
const plural = (many: number, one: string) => `${many.toLocaleString()} ${many === 1 ? one : `${one}s`}`;

const placeKey = (place: TextPlace) => place.type === "event" ? `${place.mapId}/${place.eventId}/${place.page}`
  : place.type === "common" ? `common/${place.id}` : `${place.filename}/${place.section}`;
const placeName = (place: TextPlace) => place.type === "event" ? `${place.mapName} · ${place.eventName || `Event ${place.eventId}`}${place.page ? ` · page ${place.page + 1}` : ""}`
  : place.type === "common" ? `Common event · ${place.name || place.id}` : `${place.filename} · ${place.section}`;
const targetOf = ({ place, command }: TextEntry): Target => place.type === "event"
  ? { type: "event", mapId: place.mapId, mapName: place.mapName, eventId: place.eventId, eventName: place.eventName, page: place.page, command }
  : place.type === "common" ? { type: "common", id: place.id, name: place.name, command } : { type: "pbs", filename: place.filename, section: place.section };

/** Everything the player reads, in one list to edit, replace and translate. */
export function GameText({ projectPath, projectTitle, mapInfos, covered, onGo, onSaved, onClose }: Props) {
  const [entries, setEntries] = useState<TextEntry[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(0);
  const [show, setShow] = useState<Show>("talk");
  const [mapId, setMapId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [edits, setEdits] = useState<ReadonlyMap<string, string>>(new Map());
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(STEP);
  const [sheet, setSheet] = useState<"menu" | "map" | "replace" | "translate" | null>(null);
  const saving = progress !== null && entries !== null;
  const infos = useRef(mapInfos);

  const load = useCallback(async () => {
    const [scan, pbs] = await Promise.all([
      scanProject(projectPath, infos.current, (done, total) => setProgress(done / total)),
      loadAllPbs(projectPath).catch(() => []),
    ]);
    if (scan.problems.length) setProblem(scan.problems.map(({ message }) => message).join(" "));
    return gatherTexts(scan, pbs);
  }, [projectPath]);
  useEffect(() => {
    let current = true;
    load().then((found) => { if (current) { setEntries(found); setProgress(null); } },
      (cause) => { if (current) { setProblem(String(cause)); setProgress(null); } });
    return () => { current = false; };
  }, [load]);

  const close = async () => {
    if (saving) return;
    if (edits.size && !await confirmEditor(`Close without saving ${plural(edits.size, "changed line")}?`)) return;
    onClose();
  };
  useBackToClose(() => { if (open) setOpen(null); else void close(); }, !covered);

  const search = useDeferredValue(query).trim().toLocaleLowerCase();
  const shown = useMemo(() => (entries ?? []).filter((entry) => {
    const { place } = entry;
    if (show === "changed" ? !edits.has(entry.id) : (show === "data") !== (place.type === "pbs")) return false;
    if (show === "talk" && mapId !== null && (place.type !== "event" || place.mapId !== mapId)) return false;
    return !search || entry.text.toLocaleLowerCase().includes(search) || (edits.get(entry.id) ?? "").toLocaleLowerCase().includes(search)
      || placeName(place).toLocaleLowerCase().includes(search);
  }), [entries, show, mapId, search, edits]);
  useEffect(() => { setLimit(STEP); }, [show, mapId, search]);

  const change = useCallback((entry: TextEntry, to: string) => {
    setNote(null);
    setEdits((before) => {
      const next = new Map(before);
      if (to === entry.text) next.delete(entry.id); else next.set(entry.id, to);
      return next;
    });
  }, []);
  const byId = useMemo(() => new Map((entries ?? []).map((entry) => [entry.id, entry])), [entries]);
  const broken = useMemo(() => [...edits].filter(([id, to]) => { const entry = byId.get(id); return !entry || cannotUse(entry, to); }).length, [edits, byId]);

  const saveAll = async () => {
    setOpen(null);
    setProblem(null);
    setNote(null);
    setProgress(0);
    try {
      const wanted = [...edits].map(([id, to]) => ({ entry: byId.get(id)!, to }));
      const { saved, failed } = await saveTexts(projectPath, wanted, (done, total) => setProgress(done / total));
      // Longer messages move what comes after them, so everything is read again.
      const fresh = await load();
      const { edits: left } = carryEdits(new Map([...edits].filter(([id]) => !saved.includes(id))), byId, fresh);
      setEntries(fresh);
      setEdits(left);
      if (saved.length) { setNote(`${plural(saved.length, "line")} saved.`); onSaved(); }
      if (failed.length) setProblem(`Not saved: ${failed.map(({ where, why }) => `${where} (${why})`).join(", ")}`);
      if (!left.size && show === "changed") setShow("talk");
    } catch (cause) {
      setProblem(String(cause));
    } finally {
      setProgress(null);
    }
  };

  // Coming back from an editor, the words there may be different now.
  const wasCovered = useRef(covered);
  useEffect(() => {
    if (wasCovered.current === covered) return;
    wasCovered.current = covered;
    if (covered) return;
    let current = true;
    load().then((fresh) => {
      if (!current) return;
      const { edits: left, lost } = carryEdits(edits, byId, fresh);
      setEntries(fresh);
      setEdits(left);
      if (lost) setProblem(`${plural(lost, "change")} here ${lost === 1 ? "was" : "were"} dropped, because the line was changed in the editor.`);
    }, () => {}).finally(() => { if (current) setProgress(null); });
    return () => { current = false; };
  }, [covered, load, edits, byId]);

  const adopt = (more: ReadonlyMap<string, string>, message: string) => {
    setEdits((before) => new Map([...before, ...more]));
    setSheet(null);
    setMapId(null);
    setQuery("");
    setShow("changed");
    setNote(message);
  };

  const maps = useMemo(() => {
    const counts = new Map<number, { id: number; name: string }>();
    for (const { place } of entries ?? []) if (place.type === "event" && !counts.has(place.mapId)) counts.set(place.mapId, { id: place.mapId, name: place.mapName });
    return [...counts.values()];
  }, [entries]);

  let last = "";
  return (
    <div className="game-text" role="dialog" aria-modal="true" aria-label="Game text" aria-hidden={covered || undefined}>
      <header>
        <button type="button" className="game-text-close" aria-label="Close game text" disabled={saving} onClick={() => void close()}>×</button>
        <h2>Game text</h2>
        <button type="button" disabled={!entries || saving} onClick={() => setSheet("replace")}>Replace</button>
        <button type="button" disabled={!entries || saving} onClick={() => setSheet("translate")}>Translate</button>
      </header>
      <div className="game-text-filters">
        <div role="group" aria-label="Which text">
          <button type="button" aria-pressed={show === "talk"} onClick={() => setShow("talk")}>Dialogue</button>
          <button type="button" aria-pressed={show === "data"} onClick={() => setShow("data")}>Game data</button>
          {edits.size > 0 && <button type="button" aria-pressed={show === "changed"} onClick={() => setShow("changed")}>Changed ({edits.size.toLocaleString()})</button>}
        </div>
        <div className="game-text-search">
          <input type="search" aria-label="Search the text" placeholder="Search words, people, places" value={query} onChange={(event) => setQuery(event.target.value)} />
          {show === "talk" && <button type="button" aria-pressed={mapId !== null} onClick={() => mapId === null ? setSheet("map") : setMapId(null)}>
            {mapId === null ? "All maps" : `${mapInfos[mapId]?.name ?? mapId} ×`}</button>}
        </div>
      </div>
      <div className="game-text-list">
        {problem && <p className="game-text-note is-problem" role="alert">{problem}</p>}
        {note && <p className="game-text-note" role="status">{note}</p>}
        {!entries && !problem && <p className="game-text-status" role="status">Reading every map… {Math.round((progress ?? 0) * 100)}%</p>}
        {entries && <p className="game-text-count">{plural(shown.length, "line")}</p>}
        {shown.slice(0, limit).map((entry) => {
          const key = placeKey(entry.place), first = key !== last;
          last = key;
          return (
            <div key={entry.id}>
              {first && <button type="button" className="game-text-place" onClick={() => onGo(targetOf(entry))}>{placeName(entry.place)}<span aria-hidden="true"> ›</span></button>}
              <Line entry={entry} to={edits.get(entry.id)} open={open === entry.id} onOpen={setOpen} onChange={change} />
            </div>
          );
        })}
        {shown.length > limit && <More key={limit} onReach={() => setLimit((now) => now + STEP)} />}
        {entries && shown.length === 0 && <p className="game-text-status">{show === "changed" ? "Nothing is changed." : "Nothing matches."}</p>}
      </div>
      {(edits.size > 0 || saving) && (
        <footer>
          <span role="status">{saving ? `Saving… ${Math.round((progress ?? 0) * 100)}%`
            : broken ? `${plural(broken, "changed line")} cannot be saved yet` : `${plural(edits.size, "line")} changed`}</span>
          <button type="button" disabled={saving} onClick={() => void confirmEditor(`Undo ${plural(edits.size, "changed line")}?`).then((yes) => { if (yes) { setEdits(new Map()); setOpen(null); if (show === "changed") setShow("talk"); } })}>Undo all</button>
          <button type="button" className="is-main" disabled={saving || broken > 0} onClick={() => void saveAll()}>Save</button>
        </footer>
      )}
      {sheet === "map" && <SearchSheet title="Show one map" items={maps} value={mapId ?? 0} digits={3} onPick={(id) => { setMapId(id); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === "replace" && entries && <ReplaceSheet entries={shown} edits={edits} scope={show === "data" ? "game data" : mapId !== null ? mapInfos[mapId]?.name ?? "this map" : show === "changed" ? "changed lines" : "all dialogue"}
        filtered={search !== ""} onReplace={(more) => adopt(more, `${plural(more.size, "line")} ready. Look them over, then save.`)} onClose={() => setSheet(null)} />}
      {sheet === "translate" && entries && <TranslateSheet title={projectTitle} all={entries} shown={shown} edits={edits}
        onUse={(result) => adopt(result.edits, `${plural(result.edits.size, "line")} ready. Look them over, then save.`)} onClose={() => setSheet(null)} />}
    </div>
  );
}

const Line = memo(function Line({ entry, to, open, onOpen, onChange }: {
  entry: TextEntry; to: string | undefined; open: boolean; onOpen: (id: string | null) => void; onChange: (entry: TextEntry, to: string) => void;
}) {
  const value = to ?? entry.text;
  const label = entry.kind === "choice" ? "Choice" : entry.place.type === "pbs" ? entry.place.field : null;
  const wrong = to === undefined ? null : cannotUse(entry, to);
  const { lost, gained } = to === undefined ? { lost: [], gained: [] } : codeChanges(entry.text, to);
  const warning = wrong ?? [lost.length && `Missing ${lost.join(" ")}`, gained.length && `New ${gained.join(" ")}`].filter(Boolean).join(". ");
  return (
    <div className={`game-text-line${to === undefined ? "" : " is-changed"}`}>
      {label && <span className="game-text-kind">{label}</span>}
      {open ? (
        <>
          <textarea autoFocus aria-label={`Text: ${entry.text}`} rows={Math.min(8, Math.ceil(value.length / 34) + 1)} value={value}
            onChange={(event) => onChange(entry, event.target.value.replace(/\s*\n\s*/g, " "))} />
          {to !== undefined && <p className="game-text-before">Was: {entry.text}</p>}
          <div className="game-text-buttons">
            {to !== undefined && <button type="button" onClick={() => onChange(entry, entry.text)}>Put it back</button>}
            <button type="button" onClick={() => onOpen(null)}>Done</button>
          </div>
        </>
      ) : <button type="button" className="game-text-words" onClick={() => onOpen(entry.id)}>{value || " "}</button>}
      {warning && <p className={wrong ? "game-text-warning is-wrong" : "game-text-warning"}>{warning}</p>}
    </div>
  );
});

/** Shows more once the end of the list is near. */
function More({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const reach = useRef(onReach);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) reach.current(); }, { rootMargin: "600px" });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return <button ref={ref} type="button" className="game-text-more" onClick={onReach}>Show more</button>;
}

function ReplaceSheet({ entries, edits, scope, filtered, onReplace, onClose }: {
  entries: TextEntry[]; edits: ReadonlyMap<string, string>; scope: string; filtered: boolean; onReplace: (more: Map<string, string>) => void; onClose: () => void;
}) {
  const [how, setHow] = useState<FindReplace>({ find: "", replace: "", matchCase: true, wholeWords: true });
  const slow = useDeferredValue(how);
  const { ready, refused } = useMemo(() => {
    const found = new Map<string, string>();
    let bad = 0;
    if (slow.find) for (const entry of entries) {
      const now = edits.get(entry.id) ?? entry.text, to = replaceIn(now, slow);
      if (to === now) continue;
      if (cannotUse(entry, to)) bad++; else found.set(entry.id, to);
    }
    return { ready: found, refused: bad };
  }, [slow, entries, edits]);
  const example = ready.entries().next().value;
  const set = (part: Partial<FindReplace>) => setHow({ ...how, ...part });
  return (
    <BottomSheet title="Find and replace" onClose={onClose}>
      <p className="game-text-about">In {scope}{filtered ? ", only lines matching your search" : ""}. Nothing is saved until you have looked it over.</p>
      <div className="game-text-form">
        <input aria-label="Find" placeholder="Find" value={how.find} onChange={(event) => set({ find: event.target.value })} />
        <input aria-label="Replace with" placeholder="Replace with" value={how.replace} onChange={(event) => set({ replace: event.target.value })} />
      </div>
      <label className="map-sheet-switch"><span>Match capitals</span>
        <input type="checkbox" role="switch" checked={how.matchCase} onChange={(event) => set({ matchCase: event.target.checked })} /></label>
      <label className="map-sheet-switch"><span>Whole words only</span>
        <input type="checkbox" role="switch" checked={how.wholeWords} onChange={(event) => set({ wholeWords: event.target.checked })} /></label>
      {example && <p className="game-text-example">{example[1]}</p>}
      {refused > 0 && <p className="game-text-about">{plural(refused, "line")} would be left empty or break the game data, and will be left alone.</p>}
      <button type="button" className="game-text-go" disabled={!ready.size} onClick={() => onReplace(ready)}>
        {ready.size ? `Replace in ${plural(ready.size, "line")}` : how.find ? "Not found" : "Replace"}</button>
    </BottomSheet>
  );
}

function TranslateSheet({ title, all, shown, edits, onUse, onClose }: {
  title: string; all: TextEntry[]; shown: TextEntry[]; edits: ReadonlyMap<string, string>; onUse: (result: TranslationResult) => void; onClose: () => void;
}) {
  const [everything, setEverything] = useState(true);
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const chosen = everything ? all : shown;
  const attempt = async (job: () => Promise<void> | void) => {
    setProblem(null);
    setMessage(null);
    try { await job(); } catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); }
  };
  const read = (text: string) => attempt(() => { setResult(readTranslation(text, all)); });
  if (result) return (
    <BottomSheet title="Translation read" onClose={onClose}>
      <ul className="game-text-result">
        <li><strong>{plural(result.edits.size, "line")}</strong> ready to use</li>
        {result.blank > 0 && <li>{plural(result.blank, "row")} with no translation yet</li>}
        {result.same > 0 && <li>{plural(result.same, "row")} the same as the game already</li>}
        {result.unknown.length > 0 && <li>{plural(result.unknown.length, "row")} not found in the game any more, such as “{result.unknown[0].slice(0, 60)}”</li>}
        {result.refused.length > 0 && <li>{plural(result.refused.length, "row")} left out. {result.refused[0].id}: {result.refused[0].why}</li>}
        {result.codes.length > 0 && <li className="is-warning">{plural(result.codes.length, "line")} with different codes, such as \PN or \c[1]. They are marked in the list so you can check them.</li>}
      </ul>
      <button type="button" className="game-text-go" disabled={!result.edits.size} onClick={() => onUse(result)}>Look them over</button>
    </BottomSheet>
  );
  return (
    <BottomSheet title="Translate" onClose={onClose}>
      <p className="game-text-about">Take the text out as a spreadsheet, fill in the Translation column anywhere you like, and bring it back. Keep the codes, such as \PN for the player&apos;s name.</p>
      <h3>1. Take it out</h3>
      <div className="game-text-which" role="group" aria-label="What to take out">
        <button type="button" aria-pressed={everything} onClick={() => setEverything(true)}>Everything ({all.length.toLocaleString()})</button>
        <button type="button" aria-pressed={!everything} onClick={() => setEverything(false)}>What the list shows ({shown.length.toLocaleString()})</button>
      </div>
      <div className="game-text-pair">
        <button type="button" disabled={!chosen.length} onClick={() => void attempt(async () => {
          const how = await exportCsv(writeTranslation(chosen, edits), `${title} text`);
          if (how !== "cancelled") setMessage(how === "saved" ? "File saved." : "The file is in your downloads.");
        })}>Save a file</button>
        <button type="button" disabled={!chosen.length} onClick={() => void attempt(async () => {
          await navigator.clipboard.writeText(writeTranslation(chosen, edits));
          setMessage("Copied. Paste it into a chat or a spreadsheet.");
        })}>Copy</button>
      </div>
      {message && <p className="game-text-note" role="status">{message}</p>}
      <h3>2. Bring it back</h3>
      {pasting ? (
        <>
          <textarea className="game-text-paste" aria-label="Translated rows" placeholder="Paste the rows here, headings included" rows={6} value={pasted} onChange={(event) => setPasted(event.target.value)} />
          <button type="button" className="game-text-go" disabled={!pasted.trim()} onClick={() => void read(pasted.replace(/^\s*```\w*\n|\n```\s*$/g, ""))}>Read it</button>
        </>
      ) : (
        <div className="game-text-pair">
          <label className="game-text-file">Choose the file
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain,text/comma-separated-values,application/vnd.ms-excel,application/octet-stream" onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void attempt(async () => {
                if (/\.(xlsx?|ods)$/i.test(file.name)) throw new Error("Save it from your spreadsheet as CSV first.");
                await read(await file.text());
              });
            }} />
          </label>
          <button type="button" onClick={() => setPasting(true)}>Paste it</button>
        </div>
      )}
      {problem && <p className="game-text-note is-problem" role="alert">{problem}</p>}
    </BottomSheet>
  );
}
