import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { MapInfo } from "../types";
import type { PbsFileText } from "../services/pbsFiles";
import { checkProject, loadAllPbs } from "../services/projectCheck";
import type { Problem } from "../services/projectCheck";
import { scanProject } from "../services/projectScan";
import type { ProjectScan } from "../services/projectScan";
import { describeTarget, searchText, searchUses } from "../services/projectSearch";
import type { SearchKind, SearchResult, Target } from "../services/projectSearch";
import { listAssetFiles, loadSystemData } from "../services/tauriApi";
import { useBackToClose } from "../hooks/useBackToClose";
import { listAssets, renameAsset } from "../services/assets";
import { loadAnimations } from "../services/battleAnimationFiles";
import { findCapitals, type CapitalsProblem } from "../services/fileCapitals";
import { checkMaps, loadMapTiles } from "../services/mapChecks";
import { parseConnections } from "../services/mapConnections";
import { pbsBaseName } from "../services/pbsFiles";
import { isAtLeast, projectVersion } from "../services/projectVersion";
import { loadDatabase } from "../services/tauriApi";
import { SearchSheet } from "./shared/SearchSheet";
import "./ProjectTools.css";

export type ProjectToolsTab = "find" | "check";

interface Props {
  projectPath: string;
  mapInfos: Record<number, MapInfo>;
  tab: ProjectToolsTab;
  onTab: (tab: ProjectToolsTab) => void;
  /** Edits not on disk yet, which this screen can't see. */
  hasUnsaved: boolean;
  /** An editor opened from a result is on top of this screen. */
  covered: boolean;
  onGo: (target: Target) => void;
  onClose: () => void;
}

interface Loaded {
  scan: ProjectScan;
  pbs: PbsFileText[];
  problems: Problem[];
  capitals: CapitalsProblem[];
  names: Record<Exclude<SearchKind, "text">, { id: number; name: string }[]>;
}

const KINDS: [SearchKind, string][] = [
  ["text", "Text"], ["switch", "Switch"], ["variable", "Variable"], ["common", "Common event"], ["map", "Map"],
];
const SHOWN = 200;

async function loadEverything(projectPath: string, mapInfos: Record<number, MapInfo>, onProgress: (share: number) => void): Promise<Loaded> {
  const [scan, pbs, characters, system] = await Promise.all([
    scanProject(projectPath, mapInfos, (done, total) => onProgress(done / total)),
    loadAllPbs(projectPath).catch((): PbsFileText[] => []),
    listAssetFiles(projectPath, "character").catch(() => null),
    loadSystemData(projectPath).catch(() => null),
  ]);
  const capitals = async () => {
    // Older ones find a file whatever its capitals.
    if (!isAtLeast(await projectVersion(projectPath), "22")) return [];
    const [assets, tilesets, animations] = await Promise.all([
      listAssets(projectPath), loadDatabase(projectPath, "Tilesets.rxdata").catch(() => []), loadAnimations(projectPath).catch(() => null),
    ]);
    return findCapitals(assets, { scan, pbs, tilesets: tilesets as Parameters<typeof findCapitals>[1]["tilesets"], animations: animations ?? [] });
  };
  const walking = async () => checkMaps(scan, await loadMapTiles(projectPath, scan.maps.map(({ id }) => id)),
    pbs.filter(({ filename }) => pbsBaseName(filename) === "map_connections").flatMap(({ text }) => parseConnections(text)),
    system && { mapId: system.start_map_id, x: system.start_x, y: system.start_y });
  const numbered = (names: readonly string[] | undefined) =>
    (names ?? []).map((name, id) => ({ id, name })).slice(1);
  return {
    scan, pbs,
    capitals: await capitals().catch(() => []),
    problems: [...checkProject(scan, pbs, mapInfos, characters), ...await walking().catch((): Problem[] => [])],
    names: {
      switch: numbered(system?.switches), variable: numbered(system?.variables),
      common: scan.commonEvents.map(({ id, name }) => ({ id, name })),
      map: Object.entries(mapInfos).map(([id, { name }]) => ({ id: Number(id), name })).sort((a, b) => a.id - b.id),
    },
  };
}

/** Search the whole project, and check it for things that would break the game. */
export function ProjectTools({ projectPath, mapInfos, tab, onTab, hasUnsaved, covered, onGo, onClose }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const mapInfosRef = useRef(mapInfos);
  useEffect(() => { mapInfosRef.current = mapInfos; }, [mapInfos]);
  useBackToClose(onClose, !covered);

  useEffect(() => {
    let current = true;
    setLoaded(null);
    setProgress(0);
    setError(null);
    loadEverything(projectPath, mapInfosRef.current, (share) => { if (current) setProgress(share); })
      .then((result) => { if (current) setLoaded(result); })
      .catch((cause) => { if (current) setError(String(cause)); });
    return () => { current = false; };
  }, [projectPath, run]);

  return (
    <div className="project-tools" role="dialog" aria-modal="true" aria-label="Find and check" aria-hidden={covered || undefined}>
      <header>
        <div className="project-tools-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "find"} onClick={() => onTab("find")}>Find</button>
          <button type="button" role="tab" aria-selected={tab === "check"} onClick={() => onTab("check")}>
            Check{loaded && loaded.problems.length + loaded.capitals.length > 0 ? ` (${loaded.problems.length + loaded.capitals.length})` : ""}
          </button>
        </div>
        <button type="button" className="project-tools-refresh" disabled={!loaded && !error} onClick={() => setRun(run + 1)}>Refresh</button>
        <button type="button" className="project-tools-close" aria-label="Close" onClick={onClose}>×</button>
      </header>
      {hasUnsaved && <p className="project-tools-note">This looks at saved files. Your unsaved edits aren&apos;t included.</p>}
      {error && <p className="project-tools-note" role="alert">Could not read the project: {error}</p>}
      {!loaded && !error && (
        <div className="project-tools-loading" role="status">
          <span>Reading the project…</span>
          <progress max={1} value={progress} aria-label="Reading maps" />
        </div>
      )}
      {/* Both stay mounted so results are still there after a visit to an editor. */}
      {loaded && <div hidden={tab !== "find"} className="project-tools-body"><FindTab loaded={loaded} onGo={onGo} /></div>}
      {loaded && <div hidden={tab !== "check"} className="project-tools-body"><CheckTab problems={loaded.problems} onGo={onGo}
        extra={loaded.capitals.length > 0 && <Capitals projectPath={projectPath} problems={loaded.capitals} onDone={() => setRun(run + 1)} />} /></div>}
    </div>
  );
}

function FindTab({ loaded, onGo }: { loaded: Loaded; onGo: (target: Target) => void }) {
  const [kind, setKind] = useState<SearchKind>("text");
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [id, setId] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);

  // Searching on every key would stall typing in a large project.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(draft), 250);
    return () => clearTimeout(timer);
  }, [draft]);

  const results = useMemo((): SearchResult[] | null => {
    if (kind === "text") return query.trim().length > 1 ? searchText(loaded.scan, loaded.pbs, query) : null;
    return id === null ? null : searchUses(loaded.scan, kind, id);
  }, [loaded, kind, query, id]);

  const label = KINDS.find(([name]) => name === kind)![1].toLowerCase();
  const options = kind === "text" ? [] : loaded.names[kind];
  const chosen = options.find((option) => option.id === id);
  return (
    <>
      <div className="project-tools-query">
        <div className="project-tools-kinds" role="group" aria-label="What to find">
          {KINDS.map(([name, text]) => (
            <button key={name} type="button" aria-pressed={kind === name}
              onClick={() => { setKind(name); setId(null); }}>{text}</button>
          ))}
        </div>
        {kind === "text" ? (
          <input type="search" aria-label="Text to find" placeholder="Dialogue, scripts, game data…"
            value={draft} onChange={(event) => setDraft(event.target.value)} />
        ) : (
          <button type="button" className="project-tools-pick" aria-haspopup="dialog" onClick={() => setPicking(true)}>
            {id === null ? `Choose a ${label}…` : `${id}: ${chosen?.name || "unnamed"}`}
          </button>
        )}
      </div>
      {results && (
        <p className="project-tools-count" role="status">
          {results.length === 0 ? "Nothing found."
            : `${results.length} ${results.length === 1 ? "result" : "results"}${results.length > SHOWN ? `, showing the first ${SHOWN}` : ""}`}
        </p>
      )}
      {!results && (
        <p className="project-tools-hint">
          {kind === "text" ? "Search every map, common event, script and game data file at once."
            : `See everywhere a ${label} is used.`}
        </p>
      )}
      {results && results.length > 0 && (
        <ul className="project-tools-results">
          {results.slice(0, SHOWN).map((result, index) => (
            <li key={index}>
              <button type="button" onClick={() => onGo(result.target)}>
                <strong>{describeTarget(result.target)}</strong>
                <span>{result.what}{result.snippet ? `: ${result.snippet}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {picking && kind !== "text" && (
        <SearchSheet title={`Choose a ${label}`} items={options} value={id ?? 0} digits={kind === "map" ? 3 : 4}
          onClose={() => setPicking(false)} onPick={(next) => { setId(next); setPicking(false); }} />
      )}
    </>
  );
}

function CheckTab({ problems, onGo, extra }: { problems: Problem[]; onGo: (target: Target) => void; extra: ReactNode }) {
  if (!problems.length && !extra) {
    return (
      <div className="project-tools-clear">
        <strong>No problems found</strong>
        <span>Every Pokémon, move, item, trainer, map and common event that is mentioned exists, and the player can walk to everything. The game can still have mistakes this can&apos;t see.</span>
      </div>
    );
  }
  const errors = problems.filter((problem) => problem.severity === "error");
  const warnings = problems.filter((problem) => problem.severity === "warning");
  return (
    <>
      <ProblemList title="Will break something" about="These can stop the game compiling, or fail when a player reaches them." problems={errors} onGo={onGo} />
      <ProblemList title="Worth a look" about="The game should still run." problems={warnings} onGo={onGo} />
      {extra}
    </>
  );
}

/** Files with the wrong capitals, and a button that puts them right. */
function Capitals({ projectPath, problems, onDone }: { projectPath: string; problems: CapitalsProblem[]; onDone: () => void }) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = problems.filter(({ fix }) => fix !== undefined);
  const last = (path: string) => path.slice(path.lastIndexOf("/") + 1);
  const fixAll = async () => {
    setWorking(true);
    const failed: string[] = [];
    for (const { path, fix } of ready) await renameAsset(projectPath, path, fix!).catch((cause) => failed.push(`${path}: ${String(cause)}`));
    setWorking(false);
    if (failed.length) setError(`${ready.length - failed.length} renamed. ${failed.join(". ")}`);
    else onDone();
  };
  return (
    <section className="project-tools-problems">
      <h3>Capitals that do not match ({problems.length})</h3>
      <p>From Essentials v22, “hit” and “Hit” are two different files on a phone, though not on Windows. The game would not find these.</p>
      {error && <p role="alert">{error}</p>}
      {ready.length > 0 && !error && (
        <button type="button" className="project-tools-fix" disabled={working} onClick={() => void fixAll()}>
          {working ? "Renaming…" : `Rename ${ready.length === 1 ? "the file" : `${ready.length} files`} to match`}</button>
      )}
      <ul className="project-tools-results project-tools-files">
        {problems.slice(0, SHOWN).map(({ path, wanted, fix }) => (
          <li key={path}>
            <strong>{last(path)}</strong>
            <span>{fix !== undefined ? `Asked for as ${fix}` : `Asked for as ${wanted.join(" and ")}. Make these the same first.`}</span>
            <span>{path.slice(0, path.lastIndexOf("/"))}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProblemList({ title, about, problems, onGo }: {
  title: string; about: string; problems: Problem[]; onGo: (target: Target) => void;
}) {
  if (!problems.length) return null;
  return (
    <section className="project-tools-problems">
      <h3>{title} ({problems.length})</h3>
      <p>{about}</p>
      <ul className="project-tools-results">
        {problems.map((problem) => <ProblemRow key={problem.title} problem={problem} onGo={onGo} />)}
      </ul>
    </section>
  );
}

function ProblemRow({ problem: { title, targets }, onGo }: { problem: Problem; onGo: (target: Target) => void }) {
  const [open, setOpen] = useState(false);
  const place = (target: Target) =>
    target.type === "pbs" ? `${target.filename} ${target.section ? `[${target.section}]` : ""}`.trim() : describeTarget(target);
  if (targets.length <= 1) {
    return (
      <li>
        <button type="button" disabled={!targets.length} onClick={() => onGo(targets[0])}>
          <strong>{title}</strong>
          {targets.length > 0 && <span>{place(targets[0])}</span>}
        </button>
      </li>
    );
  }
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{title}</strong>
        <span>{targets.length} places {open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <ul className="project-tools-places">
          {targets.slice(0, SHOWN).map((target, index) => (
            <li key={index}><button type="button" onClick={() => onGo(target)}>{place(target)}</button></li>
          ))}
        </ul>
      )}
    </li>
  );
}
