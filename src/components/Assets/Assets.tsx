import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { assetFolders, cleanName, deleteAsset, FONT_FILES, isFont, isSound, listAssets, PICTURE_FILES, SOUND_FILES, toBase64, writeAsset, type Asset } from "../../services/assets";
import { confirmEditor } from "../../services/editorDialog";
import { formatBytes } from "../../services/formatBytes";
import { previewAudio, stopAudio } from "../../services/tauriApi";
import { BottomSheet } from "../shared/BottomSheet";
import { ProjectGraphic } from "../shared/ProjectGraphic";
import { SpriteWorkshop } from "../SpriteWorkshop/SpriteWorkshop";
import "./Assets.css";

const STEP = 60;
const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const stemOf = (name: string) => name.replace(/\.[^.]+$/, "");
const plural = (many: number, one: string) => `${many.toLocaleString()} ${many === 1 ? one : `${one}s`}`;

/** Every picture and sound in the game, to look at, add to, replace and delete. */
export function Assets({ projectPath, onDrawn, onClose }: { projectPath: string; onDrawn: () => void; onClose: () => void }) {
  const [assets, setAssets] = useState<Asset[] | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(STEP);
  const [open, setOpen] = useState<Asset | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [version, setVersion] = useState(0);
  const [drawing, setDrawing] = useState<string | null>(null);
  const adding = useRef<HTMLInputElement>(null);

  const load = useCallback(() => listAssets(projectPath).then(setAssets, (cause) => setNote({ text: String(cause), bad: true })), [projectPath]);
  useEffect(() => { void load(); return () => { void stopAudio().catch(() => {}); }; }, [load]);
  const leaveFolder = () => { setFolder(null); setQuery(""); setNote(null); setLimit(STEP); };
  useBackToClose(() => { if (busy) return; if (folder) leaveFolder(); else onClose(); }, open === null && drawing === null);

  const folders = useMemo(() => assetFolders(assets ?? []), [assets]);
  const here = folders.find(({ path }) => path === folder);
  const search = useDeferredValue(query).trim().toLocaleLowerCase();
  const shown = useMemo(() => (assets ?? []).filter(({ path }) => (!folder || path.slice(0, path.lastIndexOf("/")) === folder)
    && (!search || nameOf(path).toLocaleLowerCase().includes(search))), [assets, folder, search]);

  /** Put files into the open folder. `target` is the one to replace. */
  const put = async (files: File[], target?: Asset) => {
    const into = target ? target.path.slice(0, target.path.lastIndexOf("/")) : folder;
    if (!into || !files.length) return;
    setOpen(null);
    setNote(null);
    const found = new Set((assets ?? []).filter(({ path }) => path.slice(0, path.lastIndexOf("/")) === into).map(({ path }) => stemOf(nameOf(path)).toLowerCase()));
    const named = files.map((file) => ({ file, name: target ? `${stemOf(nameOf(target.path))}.${file.name.split(".").pop()!.toLowerCase()}` : cleanName(file.name) }));
    const clashes = target ? [] : named.filter(({ name }) => found.has(stemOf(name).toLowerCase()));
    if (clashes.length && !await confirmEditor(clashes.length === 1 ? `Replace ${clashes[0].name}? This cannot be undone.`
      : `Replace ${clashes.length} files already in the game? This cannot be undone.`)) return;
    let done = 0;
    const failed: string[] = [];
    for (const { file, name } of named) {
      setBusy(named.length > 1 ? `Adding ${done + 1} of ${named.length}…` : "Adding…");
      try { await writeAsset(projectPath, `${into}/${name}`, await toBase64(file), true); done++; }
      catch (cause) { failed.push(cause instanceof Error ? cause.message : String(cause)); }
    }
    await load();
    setVersion((now) => now + 1);
    setBusy(null);
    setNote(failed.length ? { text: [done && `${plural(done, "file")} added.`, ...failed.slice(0, 3), failed.length > 3 && `And ${failed.length - 3} more.`].filter(Boolean).join(" "), bad: true }
      : { text: target ? "Replaced." : `${plural(done, "file")} added.` });
  };
  const remove = async (asset: Asset) => {
    if (!await confirmEditor(`Delete ${nameOf(asset.path)}? Anything in the game that uses it will be left without it. This cannot be undone.`)) return;
    setOpen(null);
    try { await deleteAsset(projectPath, asset.path); await load(); setNote({ text: `${nameOf(asset.path)} is deleted.` }); }
    catch (cause) { setNote({ text: String(cause), bad: true }); }
  };
  const play = (path: string) => {
    const [, base, ...rest] = path.split("/");
    const name = rest.join("/");
    setNote(null);
    previewAudio(projectPath, base.toLowerCase(), stemOf(name), 0.8).catch((cause) => setNote({ text: cause instanceof Error ? cause.message : String(cause), bad: true }));
  };
  const acceptFor = (path: string) => path.startsWith("Audio") ? SOUND_FILES : path.startsWith("Fonts") ? FONT_FILES : PICTURE_FILES;
  const accept = acceptFor(folder ?? "");

  return (
    <div className="assets" role="dialog" aria-modal="true" aria-label="Art and sound">
      <header>
        <button type="button" className="assets-close" aria-label={folder ? "Back to folders" : "Close art and sound"} disabled={busy !== null} onClick={() => folder ? leaveFolder() : onClose()}>{folder ? "‹" : "×"}</button>
        <h2>{here?.name ?? "Art and sound"}</h2>
        {folder && <button type="button" className="is-main" disabled={busy !== null} onClick={() => adding.current?.click()}>Add</button>}
        <input ref={adding} type="file" hidden multiple accept={accept} aria-label="Files to add" onChange={(event) => { const files = [...event.target.files ?? []]; event.target.value = ""; void put(files); }} />
      </header>
      <div className="assets-body">
        <input type="search" aria-label="Search files" placeholder={folder ? "Search here" : "Search every picture and sound"} value={query} onChange={(event) => { setQuery(event.target.value); setLimit(STEP); }} />
        {(busy || note) && <p className={`assets-note${note?.bad && !busy ? " is-problem" : ""}`} role={note?.bad ? "alert" : "status"}>{busy ?? note!.text}</p>}
        {!assets && !note && <p className="assets-status" role="status">Looking…</p>}
        {assets && !folder && !search && (["Graphics", "Audio", "Fonts"] as const).map((base) => (
          <section key={base}>
            <h3>{base === "Audio" ? "Sound" : base === "Fonts" ? "Text" : "Art"}</h3>
            <div className="assets-folders">
              {folders.filter(({ path }) => path.startsWith(base)).map(({ path, name, count }) => (
                <button key={path} type="button" onClick={() => { setFolder(path); setNote(null); setLimit(STEP); }}><strong>{name}</strong><span>{count.toLocaleString()}</span></button>
              ))}
            </div>
          </section>
        ))}
        {here?.about && <p className="assets-about">{here.about}</p>}
        {assets && (folder || search) && (
          <>
            <div className="assets-files">
              {shown.slice(0, limit).map((asset) => (
                <button key={asset.path} type="button" onClick={() => setOpen(asset)}>
                  <span className="assets-thumb">{isSound(asset.path)
                    ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z" /></svg>
                    : isFont(asset.path) ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l7-14 7 14M8 14h8" /></svg>
                    : <ProjectGraphic key={version} projectPath={projectPath} path={asset.path.replace("Graphics/", "")} style={{ width: "100%", height: "100%" }} />}</span>
                  <span className="assets-name">{stemOf(nameOf(asset.path))}</span>
                </button>
              ))}
            </div>
            {shown.length > limit && <button type="button" className="assets-more" onClick={() => setLimit(limit + STEP * 2)}>Show more ({(shown.length - limit).toLocaleString()} left)</button>}
            {!shown.length && <p className="assets-status">{search ? "Nothing matches." : "Nothing here yet. Add puts your own files in."}</p>}
          </>
        )}
      </div>
      {open && (
        <BottomSheet title={nameOf(open.path)} onClose={() => { setOpen(null); void stopAudio().catch(() => {}); }}>
          {isSound(open.path) ? <button type="button" className="assets-play" onClick={() => play(open.path)}>▶ Play</button>
            : isFont(open.path) ? null : <div className="assets-preview"><ProjectGraphic key={version} projectPath={projectPath} path={open.path.replace("Graphics/", "")} /></div>}
          <p className="assets-about">{open.path} · {formatBytes(open.size)}</p>
          {!isSound(open.path) && !isFont(open.path) && <button type="button" className="assets-play" onClick={() => { setDrawing(open.path.replace("Graphics/", "")); setOpen(null); setNote(null); }}>Draw on it</button>}
          <div className="assets-actions">
            <label>Replace<input type="file" accept={acceptFor(open.path)} aria-label="Replace with" onChange={(event) => { const file = event.target.files?.[0]; if (file) void put([file], open); }} /></label>
            <button type="button" className="is-danger" onClick={() => void remove(open)}>Delete</button>
          </div>
        </BottomSheet>
      )}
      {drawing && <SpriteWorkshop projectPath={projectPath} start={drawing} onSaved={() => { setVersion((now) => now + 1); onDrawn(); }} onClose={() => { setDrawing(null); void load(); }} />}
    </div>
  );
}
