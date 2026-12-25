/** Pokémon Essentials plugins: what their meta.txt says, and whether the game would accept them. */
import { readBlobArrayBuffer } from "./archiveBlob";
import { encodeArchiveChunk, expectedArchiveChunkLength, validateArchiveSize, verifyImportChunkAcknowledgement } from "./archiveChunks";
import { invoke } from "./tauriApi";

export interface PluginFolder { folder: string; meta: string; enabled: boolean; scripts: string[] }
export type FileChange = "new" | "same" | "different";
export interface PluginArchive {
  plugins: { folder: string; meta: string; replaces: boolean }[];
  shared: [string, FileChange][];
  ignored: string[];
}

export interface Needs { name: string; version?: string; kind: "least" | "exact" | "optional" }
export interface PluginMeta {
  name: string; version: string; essentials: string[]; link: string; credits: string[]; needs: Needs[]; conflicts: string[];
}

export function readMeta(text: string): PluginMeta {
  const meta: PluginMeta = { name: "", version: "", essentials: [], link: "", credits: [], needs: [], conflicts: [] };
  for (const raw of text.split(/\r?\n/)) {
    const line = /^\s*(\w+)\s*=\s*(.*)$/.exec(raw.replace(/\s*#.*$/, ""));
    if (!line) continue;
    const values = line[2].split(",").map((value) => value.trim());
    const [first = "", second] = values;
    switch (line[1].toUpperCase()) {
      case "NAME": meta.name = first; break;
      case "VERSION": meta.version = first; break;
      case "ESSENTIALS": meta.essentials.push(...values.filter(Boolean)); break;
      case "LINK": case "WEBSITE": meta.link = first; break;
      case "CREDITS": meta.credits = values.filter(Boolean); break;
      case "CONFLICTS": meta.conflicts.push(...values.filter(Boolean)); break;
      case "REQUIRES": {
        const how = values[2]?.toLowerCase();
        if (first) meta.needs.push({ name: first, version: second, kind: how === "exact" ? "exact" : how?.startsWith("optional") ? "optional" : "least" });
        break;
      }
      // The game passes over these two when they name no version.
      case "EXACT": if (second) meta.needs.push({ name: first, version: second, kind: "exact" }); break;
      case "OPTIONAL": if (second) meta.needs.push({ name: first, version: second, kind: "optional" }); break;
    }
  }
  return meta;
}

/** Above, below or 0, compared part by part as the game does. A longer version is the later one. */
export function compareVersions(one: string, two: string): number {
  const parts = (version: string) => version.split(".").map((part, index) => part || (index === 0 ? "0" : "")).filter(Boolean);
  const a = parts(one), b = parts(two);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const length = Math.max(a[i].length, b[i].length);
    const x = a[i].padStart(length, "0"), y = b[i].padStart(length, "0");
    for (let j = 0; j < length; j++) {
      const by = (parseInt(x[j], 16) || 0) - (parseInt(y[j], 16) || 0);
      if (by !== 0) return by;
    }
  }
  return 0;
}

/** Things that stop the game from starting, by plugin name. Give only plugins that are turned on. */
export function pluginProblems(plugins: readonly PluginMeta[]): Map<string, string[]> {
  const problems = new Map<string, string[]>();
  const add = (name: string, problem: string) => problems.set(name, [...problems.get(name) ?? [], problem]);
  const byName = new Map(plugins.map((plugin) => [plugin.name, plugin]));
  const needs = (name: string) => byName.get(name)?.needs.map((need) => need.name).filter((other) => byName.has(other)) ?? [];
  const reaches = (from: string, to: string, seen = new Set<string>()): boolean => needs(from).some((next) =>
    next === to || !seen.has(next) && reaches(next, to, seen.add(next)));
  plugins.forEach((plugin, index) => {
    const { name } = plugin;
    if (plugins.findIndex((other) => other.name === name) !== index) add(name, "Another folder has this plugin too.");
    if (!plugin.version) add(name, "Its meta.txt gives no version.");
    for (const { name: other, version, kind } of plugin.needs) {
      const found = byName.get(other);
      if (!found) { if (kind !== "optional") add(name, `Needs ${other}${version ? ` ${version}${kind === "exact" ? "" : " or later"}` : ""}.`); continue; }
      if (!version) continue;
      const by = compareVersions(found.version || "0", version);
      if (kind === "exact" ? by !== 0 : by < 0) add(name, `Needs ${other} ${version}${kind === "exact" ? "" : " or later"}, and you have ${found.version || "an unknown version"}.`);
    }
    for (const other of plugin.conflicts) if (byName.has(other)) add(name, `Does not work together with ${other}.`);
    if (reaches(name, name)) add(name, "Needs a plugin that needs this one back.");
  });
  return problems;
}

/** The game's own version, where its scripts say. */
export function essentialsVersion(sources: Iterable<string>): string | null {
  for (const source of sources) {
    const found = /module\s+Essentials\b[\s\S]{0,400}?\bVERSION\s*=\s*["']([\d.]+)["']/.exec(source);
    if (found) return found[1];
  }
  return null;
}

/** "21" on a plugin covers 21.1 as well. */
export const madeFor = (plugin: PluginMeta, version: string) => plugin.essentials.length === 0
  || plugin.essentials.some((one) => version === one || version.startsWith(`${one}.`));

export const listPlugins = (projectPath: string) => invoke<PluginFolder[]>("list_plugins", { projectPath });
export const setPluginEnabled = (projectPath: string, folder: string, enabled: boolean) =>
  invoke<void>("set_plugin_enabled", { projectPath, folder, enabled });
export const removePlugin = (projectPath: string, folder: string) => invoke<void>("remove_plugin", { projectPath, folder });

/** A plugin ZIP waiting in the app's storage. Always call `discard` when finished with it. */
export interface StagedPlugin {
  contents: PluginArchive;
  install: (replace: boolean) => Promise<string[]>;
  discard: () => Promise<void>;
}

export async function stagePlugin(projectPath: string, file: File, onProgress?: (percent: number) => void): Promise<StagedPlugin> {
  const start = new Uint8Array(await readBlobArrayBuffer(file.slice(0, 4)));
  if (start[0] !== 0x50 || start[1] !== 0x4b) {
    throw new Error("This is not a ZIP. If it came as a .rar or .7z, extract it, then make a ZIP of what was inside.");
  }
  validateArchiveSize(file.size);
  const importId = await invoke<string>("begin_project_archive_import");
  const discard = () => invoke<void>("abort_project_archive_import", { importId }).catch(() => {});
  try {
    for (let offset = 0; offset < file.size;) {
      const length = expectedArchiveChunkLength(file.size, offset);
      const bytes = new Uint8Array(await readBlobArrayBuffer(file.slice(offset, offset + length)));
      if (bytes.length !== length) throw new Error("The ZIP could not be read to its end.");
      const next = offset + length;
      verifyImportChunkAcknowledgement(await invoke<number>("append_project_archive_chunk",
        { importId, expectedOffset: offset, chunkBase64: encodeArchiveChunk(bytes) }), next);
      offset = next;
      onProgress?.(Math.round(offset / file.size * 100));
    }
    const which = { projectPath, importId, archiveName: file.name };
    const contents = await invoke<PluginArchive>("inspect_plugin_archive", which);
    return { contents, discard, install: (replace) => invoke<string[]>("install_plugin_archive", { ...which, replace }) };
  } catch (cause) {
    await discard();
    throw cause;
  }
}
