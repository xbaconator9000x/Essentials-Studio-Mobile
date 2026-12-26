import { useCallback, useEffect, useMemo, useState } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import {
  compareVersions, essentialsVersion, listPlugins, madeFor, pluginProblems, readMeta, removePlugin, setPluginEnabled, stagePlugin,
  type PluginFolder, type PluginMeta, type StagedPlugin,
} from "../../services/plugins";
import { loadAllScriptSources } from "../../services/tauriApi";
import { BottomSheet } from "../shared/BottomSheet";
import "./Plugins.css";

interface Props {
  projectPath: string;
  /** Pictures or data may have changed under the open editors. */
  onInstalled: () => void;
  onClose: () => void;
}

const count = (many: number, one: string, more = `${one}s`) => `${many} ${many === 1 ? one : more}`;

/** The project's Essentials plugins: what is there, whether it fits together, and installing more. */
export function Plugins({ projectPath, onInstalled, onClose }: Props) {
  const [folders, setFolders] = useState<PluginFolder[] | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [staged, setStaged] = useState<StagedPlugin | null>(null);
  useBackToClose(() => { if (!busy) onClose(); });

  const refresh = useCallback(() => listPlugins(projectPath).then(setFolders, (cause) => setProblem(String(cause))), [projectPath]);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    let current = true;
    loadAllScriptSources(projectPath).then((all) => { if (current) setVersion(essentialsVersion(all.map(({ source }) => source))); }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  useEffect(() => () => { void staged?.discard(); }, [staged]);

  const plugins = useMemo(() => (folders ?? []).map((folder) => ({ ...folder, about: readMeta(folder.meta) })), [folders]);
  const problems = useMemo(() => pluginProblems(plugins.filter(({ enabled }) => enabled).map(({ about }) => about)), [plugins]);

  const work = async (doing: string, job: () => Promise<string | void>) => {
    setBusy(doing);
    setProblem(null);
    setDone(null);
    try { setDone(await job() || null); } catch (cause) { setProblem(cause instanceof Error ? cause.message : String(cause)); } finally { setBusy(null); }
  };
  const choose = (file: File) => work("Reading the ZIP…", async () => {
    setStaged(await stagePlugin(projectPath, file, (percent) => setBusy(`Reading the ZIP… ${percent}%`)));
  });
  const install = (replace: boolean) => work("Installing…", async () => {
    if (!staged) return;
    const names = staged.contents.plugins.map(({ meta }) => readMeta(meta).name);
    await staged.install(replace);
    setStaged(null);
    await refresh();
    onInstalled();
    return `${names.join(" and ")} installed. The game sets ${names.length === 1 ? "it" : "them"} up the next time you run it.`;
  });
  const toggle = (plugin: PluginFolder, enabled: boolean) => work("Saving…", async () => {
    await setPluginEnabled(projectPath, plugin.folder, enabled);
    await refresh();
  });
  const remove = (plugin: PluginFolder, about: PluginMeta) => work("Removing…", async () => {
    if (!await confirmEditor(`Remove ${about.name || plugin.folder}?\n\nIts scripts go. Any pictures, sounds or PBS files it added elsewhere stay. A save point is made first.`)) return;
    await removePlugin(projectPath, plugin.folder);
    setOpen(null);
    await refresh();
    return `${about.name || plugin.folder} removed.`;
  });

  const wrong = plugins.filter(({ about, enabled }) => enabled && problems.has(about.name)).length;
  return (
    <div className="plugins" role="dialog" aria-modal="true" aria-label="Plugins">
      <header>
        <button type="button" className="plugins-close" aria-label="Close plugins" disabled={busy !== null} onClick={onClose}>×</button>
        <div><h2>Plugins</h2>{version && <small>Essentials {version}</small>}</div>
        <label className={busy ? "plugins-install is-disabled" : "plugins-install"}>
          Install a ZIP
          <input type="file" accept=".zip,application/zip,application/x-zip-compressed" disabled={busy !== null}
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void choose(file); }} />
        </label>
      </header>
      <div className="plugins-body">
        {busy && <p role="status" className="plugins-note">{busy}</p>}
        {problem && !staged && <p role="alert" className="plugins-note is-problem">{problem}</p>}
        {done && <p role="status" className="plugins-note is-done">{done}</p>}
        {wrong > 0 && <p className="plugins-note is-problem">The game will not start until {wrong === 1 ? "the plugin marked below is" : "the plugins marked below are"} sorted out.</p>}
        {!folders && !problem && <p role="status">Looking for plugins…</p>}
        {folders?.length === 0 && (
          <p className="plugins-empty">No plugins yet. Download one as a ZIP, then choose <strong>Install a ZIP</strong>. You will see what it changes before anything happens.</p>
        )}
        <ul>
          {plugins.map((plugin) => {
            const { about, folder, enabled, scripts } = plugin;
            const troubles = enabled ? problems.get(about.name) ?? [] : [];
            const older = version && !madeFor(about, version);
            return (
              <li key={folder} className={enabled ? undefined : "is-off"}>
                <button type="button" className="plugins-row" aria-expanded={open === folder} onClick={() => setOpen(open === folder ? null : folder)}>
                  <span><strong>{about.name || folder}</strong>
                    <small>{[about.version && `Version ${about.version}`, !enabled && "Off"].filter(Boolean).join(" · ") || "No version"}</small></span>
                  {troubles.length > 0 && <span className="plugins-badge">Problem</span>}
                  <span aria-hidden="true">{open === folder ? "▴" : "▾"}</span>
                </button>
                {troubles.map((trouble) => <p key={trouble} className="plugins-trouble">{trouble}</p>)}
                {open === folder && (
                  <div className="plugins-open">
                    {older && <p>Made for Essentials {about.essentials.join(", ")}. It may still work with {version}.</p>}
                    <dl>
                      {about.credits.length > 0 && <><dt>By</dt><dd>{about.credits.join(", ")}</dd></>}
                      {about.needs.length > 0 && <><dt>Needs</dt><dd>{about.needs.map((need) =>
                        `${need.name}${need.version ? ` ${need.version}` : ""}${need.kind === "optional" ? " (optional)" : ""}`).join(", ")}</dd></>}
                      <dt>Scripts</dt><dd>{count(scripts.length, "file")} in Plugins/{folder}</dd>
                      {/^https?:\/\//.test(about.link) && <><dt>Page</dt><dd><a href={about.link} target="_blank" rel="noreferrer">{about.link.replace(/^https?:\/\/(www\.)?/, "")}</a></dd></>}
                    </dl>
                    <div className="plugins-actions">
                      <button type="button" disabled={busy !== null} onClick={() => void toggle(plugin, !enabled)}>{enabled ? "Turn off" : "Turn on"}</button>
                      <button type="button" className="is-remove" disabled={busy !== null} onClick={() => void remove(plugin, about)}>Remove</button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {staged && (
        <InstallSheet staged={staged} installed={plugins.filter(({ enabled }) => enabled)} version={version} busy={busy} problem={problem}
          onInstall={(replace) => void install(replace)} onClose={() => { if (!busy) { setProblem(null); setStaged(null); } }} />
      )}
    </div>
  );
}

function InstallSheet({ staged, installed, version, busy, problem, onInstall, onClose }: {
  staged: StagedPlugin; installed: { folder: string; about: PluginMeta }[]; version: string | null; busy: string | null; problem: string | null;
  onInstall: (replace: boolean) => void; onClose: () => void;
}) {
  const { plugins, shared, ignored } = staged.contents;
  const [replace, setReplace] = useState(false);
  const coming = plugins.map((plugin) => ({ ...plugin, about: readMeta(plugin.meta) }));
  const after = [...installed.filter(({ folder }) => !plugins.some((plugin) => plugin.folder === folder)).map(({ about }) => about), ...coming.map(({ about }) => about)];
  // Only what this install brings about. Older problems are on the list already.
  const before = pluginProblems(installed.map(({ about }) => about));
  const troubles = [...pluginProblems(after)].flatMap(([name, all]) =>
    all.filter((one) => coming.some(({ about }) => about.name === name) || !before.get(name)?.includes(one)).map((one) => `${name}: ${one}`));
  const added = shared.filter(([, change]) => change === "new"), different = shared.filter(([, change]) => change === "different");
  return (
    <BottomSheet title={coming.length === 1 ? `Install ${coming[0].about.name}` : `Install ${count(coming.length, "plugin")}`} onClose={onClose}>
      <ul className="plugins-coming">
        {coming.map(({ folder, about, replaces }) => {
          const old = installed.find((one) => one.folder === folder)?.about;
          const by = old && about.version && old.version ? compareVersions(about.version, old.version) : null;
          return (
            <li key={folder}><strong>{about.name}{about.version && ` ${about.version}`}</strong>
              {about.credits.length > 0 && <span>By {about.credits.join(", ")}</span>}
              {replaces && <span>{by === null ? "Takes the place of the copy you have."
                : by === 0 ? `Installs version ${about.version} again. Any changes you made to its scripts go.`
                  : by > 0 ? `Updates it from ${old!.version}. Any changes you made to its scripts go.`
                    : `This is older than the ${old!.version} you have.`}</span>}
              {version && !madeFor(about, version) && <span className="is-warning">Made for Essentials {about.essentials.join(", ")}, and this game has {version}.</span>}
            </li>
          );
        })}
      </ul>
      {troubles.length > 0 && (
        <div className="plugins-warning"><strong>The game will not start with it yet</strong>
          <ul>{troubles.map((trouble) => <li key={trouble}>{trouble}</li>)}</ul></div>
      )}
      {added.length > 0 && <Files title={`Adds ${count(added.length, "file")} to the game's folders`} names={added.map(([name]) => name)} />}
      {different.length > 0 && (
        <>
          <Files title={`Has its own version of ${count(different.length, "file")} you already have`} names={different.map(([name]) => name)} />
          <label className="map-sheet-switch">
            <span>Replace my files with these<small>{replace ? "Pictures and sounds replaced this way cannot be brought back by a save point" : "Off: yours stay as they are"}</small></span>
            <input type="checkbox" role="switch" aria-label="Replace my files with these" checked={replace} disabled={busy !== null} onChange={(event) => setReplace(event.target.checked)} />
          </label>
        </>
      )}
      {ignored.length > 0 && <Files title={`Leaves out ${count(ignored.length, "other file")}`} names={ignored} />}
      {problem && <p role="alert" className="plugins-note is-problem">{problem}</p>}
      <p className="plugins-small">A plugin is code that runs in your game. Only install ones from people you trust. A save point is made first.</p>
      <button type="button" className="plugins-go" disabled={busy !== null} onClick={() => onInstall(replace)}>{busy ?? (troubles.length ? "Install anyway" : "Install")}</button>
    </BottomSheet>
  );
}

const Files = ({ title, names }: { title: string; names: string[] }) => (
  <details className="plugins-files"><summary>{title}</summary><ul>{names.slice(0, 200).map((name) => <li key={name}>{name}</li>)}{names.length > 200 && <li>and {names.length - 200} more</li>}</ul></details>
);
