import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { assetFolders, cleanName, listAssets, PICTURE_FILES, type Asset } from "../../services/assets";
import { blank, resize, type Pixels } from "../../services/pokemonArt";
import { learnSwaps } from "../../services/workshop/colours";
import { recentDrafts } from "../../services/workshop/drafts";
import { openPicture, readFrom, type Opened } from "../../services/workshop/files";
import { kindOf, KINDS, type Kind } from "../../services/workshop/kinds";
import { fromFile, newPicture } from "../../services/workshop/picture";
import { resizeCanvas } from "../../services/workshop/pixels";
import { readSettings } from "../../services/workshop/settings";
import { BottomSheet } from "../shared/BottomSheet";
import { ProjectGraphic } from "../shared/ProjectGraphic";
import { MakePerson } from "./MakePerson";
import { WorkshopEditor } from "./WorkshopEditor";
import "./SpriteWorkshop.css";

const STEP = 60;
const stemOf = (path: string) => path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/"));

interface Working { path: string; opened: Opened; exists: boolean; round: number }
const fresh = (image: Pixels, scale: number, limit: string | null): Opened => ({ picture: newPicture(image), scale, limit, dirty: false, base: "", oddShiny: 0 });

/** Draw any picture in the game, or a new one. */
export function SpriteWorkshop({ projectPath, start = null, taking, onClose, onSaved }: {
  projectPath: string;
  /** Open this straight away, and close with it. Under Graphics. It need not exist yet. */
  start?: string | null;
  /** Draw something that is taken by another screen instead of saved into the game. */
  taking?: { image: Pixels | null; shiny?: Pixels | null; onUse: (image: Pixels, shiny: Pixels | null) => void };
  onClose: () => void;
  onSaved: () => void;
}) {
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [recent, setRecent] = useState<{ path: string; saved: boolean }[]>([]);
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(STEP);
  const [making, setMaking] = useState<string | null>(null);
  const [mixing, setMixing] = useState(false);
  const [version, setVersion] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [opening, setOpening] = useState(start !== null);
  const [working, setWorking] = useState<Working | null>(() => {
    if (!start || !taking) return null;
    const { image, scale } = taking.image ? fromFile(taking.image) : { image: usual(start), scale: 2 };
    const opened = fresh(image, scale, null);
    if (taking.image && taking.shiny) {
      const { swaps, odd } = learnSwaps(taking.image, taking.shiny);
      opened.picture = { ...opened.picture, shiny: odd ? null : swaps };
      opened.oddShiny = odd;
    }
    return { path: start, opened, exists: false, round: 0 };
  });

  const look = useCallback(() => {
    listAssets(projectPath).then((all) => setAssets(all.filter(({ path }) => path.startsWith("Graphics/"))), (cause) => setProblem(String(cause)));
    void recentDrafts(projectPath).then(setRecent);
  }, [projectPath]);
  useEffect(() => { if (!start) look(); }, [look, start]);

  const open = useCallback(async (path: string) => {
    setProblem(null);
    setOpening(true);
    try {
      const opened = await openPicture(projectPath, path);
      setWorking((before) => ({ path, opened, exists: opened.base !== "", round: (before?.round ?? 0) + 1 }));
    } catch (cause) {
      if (start === path) setWorking({ path, opened: fresh(usual(path), 2, null), exists: false, round: 1 });
      else setProblem(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setOpening(false);
    }
  }, [projectPath, start]);
  useEffect(() => { if (start && !taking) void open(start); }, [start, taking, open]);

  const leaveFolder = () => { setFolder(null); setQuery(""); setLimit(STEP); setProblem(null); };
  useBackToClose(() => { if (folder) leaveFolder(); else onClose(); }, working === null && making === null && !mixing);

  const folders = useMemo(() => assetFolders(assets ?? []).filter(({ path }) => path.startsWith("Graphics/")), [assets]);
  const here = folders.find(({ path }) => path === folder);
  const search = useDeferredValue(query).trim().toLocaleLowerCase();
  const shown = useMemo(() => (assets ?? []).filter(({ path }) => (!folder || folderOf(path) === folder) && (!search || stemOf(path).toLocaleLowerCase().includes(search))), [assets, folder, search]);
  const picture = (path: string, extra?: string) => (
    <button key={path} type="button" onClick={() => void open(path)}>
      <span className="workshop-file-picture"><ProjectGraphic key={version} projectPath={projectPath} path={path} style={{ width: "100%", height: "100%" }} fallback={<span aria-hidden="true">✎</span>} /></span>
      <span>{stemOf(path)}</span>{extra && <small>{extra}</small>}
    </button>
  );

  const body = working ? (
    <WorkshopEditor key={`${working.path}:${working.round}`} projectPath={projectPath} path={working.path} opened={working.opened} exists={working.exists}
      onUse={taking && ((image, shiny) => taking.onUse(image, shiny))} onSaved={() => { setVersion((now) => now + 1); onSaved(); }} onCopied={(path) => void open(path)}
      onLeave={() => { if (start) onClose(); else { setWorking(null); look(); } }} />
  ) : mixing && assets ? (
    <MakePerson projectPath={projectPath} assets={assets} onClose={() => setMixing(false)}
      onMake={(path, image, scale) => { setMixing(false); setWorking({ path, opened: { ...fresh(image, scale, null), dirty: true }, exists: false, round: 0 }); }} />
  ) : start ? <p className="workshop-status" role="status">{problem ?? "Opening…"}</p> : (
    <>
      <header>
        <button type="button" className="workshop-close" aria-label={folder ? "Back to all pictures" : "Close the sprite workshop"} onClick={() => folder ? leaveFolder() : onClose()}>{folder ? "‹" : "×"}</button>
        <h2>{here?.name ?? "Sprite workshop"}</h2>
        <button type="button" className="is-main" disabled={!assets} onClick={() => setMaking(folder ? folder.replace("Graphics/", "") : KINDS[0].folder)}>New</button>
      </header>
      <div className="workshop-home">
        <input type="search" aria-label="Search pictures" placeholder={folder ? "Search here" : "Search every picture"} value={query} onChange={(event) => { setQuery(event.target.value); setLimit(STEP); }} />
        {(problem || opening) && <p className={`workshop-message${problem ? " is-problem" : ""}`} role={problem ? "alert" : "status"}>{problem ?? "Opening…"}</p>}
        {!assets && !problem && <p className="workshop-status" role="status">Looking…</p>}
        {assets && (!folder || folder === "Graphics/Characters") && !search && <button type="button" className="workshop-wide" onClick={() => setMixing(true)}>Make a character from two others</button>}
        {assets && !folder && !search && (
          <>
            {recent.length > 0 && <section><h3>Carry on</h3><div className="workshop-recent">{recent.slice(0, 12).map(({ path, saved }) => picture(path, saved ? undefined : "Not saved"))}</div></section>}
            <section><h3>Open</h3><div className="workshop-folders">{folders.map(({ path, name, count }) => (
              <button key={path} type="button" onClick={() => { setFolder(path); setLimit(STEP); }}><strong>{name}</strong><span>{count.toLocaleString()}</span></button>))}</div></section>
          </>
        )}
        {assets && (folder || search) && (
          <>
            <div className="workshop-files">{shown.slice(0, limit).map(({ path }) => picture(path.replace("Graphics/", "")))}</div>
            {shown.length > limit && <button type="button" className="workshop-more" onClick={() => setLimit(limit + STEP * 2)}>Show more ({(shown.length - limit).toLocaleString()} left)</button>}
            {!shown.length && <p className="workshop-status">{search ? "Nothing matches." : "Nothing here yet. New starts one."}</p>}
          </>
        )}
      </div>
      {making !== null && <NewSheet folder={making} taken={assets ?? []} onClose={() => setMaking(null)} onOpen={(path) => { setMaking(null); void open(path); }}
        onMake={(path, image, limit) => { setMaking(null); setWorking({ path, opened: fresh(image, 2, limit), exists: false, round: 0 }); }} />}
    </>
  );
  return createPortal(<div className="sprite-workshop" role="dialog" aria-modal="true" aria-label="Sprite workshop">{body}</div>, document.body);
}

/** An empty picture of the size its place asks for. */
function usual(path: string): Pixels {
  const { sizes } = kindOf(path);
  const [width, height] = sizes[Math.min(sizes.length - 1, { gba: 0, ds: 1 }[readSettings().limit] ?? sizes.length - 1)] ?? [64, 64];
  return kindOf(path).id === "tileset" || kindOf(path).id === "autotile" ? blank(sizes[0][0], sizes[0][1]) : blank(width, height);
}

function NewSheet({ folder, taken, onMake, onOpen, onClose }: {
  folder: string; taken: readonly Asset[]; onMake: (path: string, image: Pixels, limit: string | null) => void; onOpen: (path: string) => void; onClose: () => void;
}) {
  const known = KINDS.find((one) => one.folder === folder);
  const [kind, setKind] = useState<Kind>(known ?? KINDS[0]);
  const [size, setSize] = useState(0);
  const [name, setName] = useState("");
  const [from, setFrom] = useState<{ name: string; image: Pixels } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const called = cleanName(name.replace(/\.png$/i, "")), path = `${kind.folder}/${called}.png`;
  const there = called ? taken.find((asset) => asset.path.replace(/\.[^.]+$/, "").toLowerCase() === `graphics/${kind.folder}/${called}`.toLowerCase()) : undefined;
  const [width, height, sizeName] = kind.sizes[size];
  const choose = async (file: File) => {
    setProblem(null);
    try {
      const image = await readFrom(file);
      setFrom({ name: file.name, image });
      if (!name) setName(file.name.replace(/\.[^.]+$/, ""));
      const fits = kind.sizes.findIndex(([w, h]) => w >= image.width && h >= image.height);
      setSize(fits < 0 ? kind.sizes.length - 1 : fits);
    } catch (cause) { setProblem((cause as Error).message); }
  };
  const make = () => {
    let image = blank(width, height);
    if (from) {
      const { image: drawn } = from;
      // One with steps of its own is taken as it is, and anything too big is made to fit.
      const whole = kind.frames.across * kind.frames.down > 1 && drawn.width % kind.frames.across === 0 && drawn.height % kind.frames.down === 0;
      const by = whole ? 1 : Math.min(1, width / drawn.width, height / drawn.height);
      image = whole ? drawn : resizeCanvas(by === 1 ? drawn : resize(drawn, Math.max(1, Math.round(drawn.width * by)), Math.max(1, Math.round(drawn.height * by))), width, height);
    }
    onMake(path, image, /Heart & Soul/.test(sizeName) ? "gba" : /HeartGold/.test(sizeName) ? "ds" : null);
  };
  return (
    <BottomSheet title="New picture" onClose={onClose}>
      <label className="workshop-field"><span>What it is</span>
        <select value={kind.id} onChange={(event) => { setKind(KINDS.find(({ id }) => id === event.target.value)!); setSize(0); }}>{KINDS.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</select></label>
      <label className="workshop-field"><span>Name</span>
        <input type="text" value={name} autoCorrect="off" spellCheck={false} placeholder={kind.naming} onChange={(event) => setName(event.target.value)} /></label>
      {kind.sizes.length > 1 && <div className="workshop-options" role="group" aria-label="Size">{kind.sizes.map(([, , label], index) => <button key={label} type="button" aria-pressed={index === size} onClick={() => setSize(index)}>{label}</button>)}</div>}
      <p className="workshop-about">You draw {width} by {height}, and the game shows it at twice that.{kind.folder.startsWith("Pokemon/Icons") ? " Two steps, side by side." : ""}</p>
      <label className="workshop-file">{from ? `Starting from ${from.name}` : "Start from a picture"}<input type="file" accept={PICTURE_FILES} aria-label="Start from a picture" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} /></label>
      {problem && <p className="workshop-message is-problem" role="alert">{problem}</p>}
      {there ? <button type="button" className="workshop-wide is-main" onClick={() => onOpen(there.path.replace("Graphics/", ""))}>{called} is in the game already. Open it</button>
        : <button type="button" className="workshop-wide is-main" disabled={!called} onClick={make}>Start drawing</button>}
    </BottomSheet>
  );
}
