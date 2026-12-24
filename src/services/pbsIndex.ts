/**
 * PBS names index — loads all PBS files and builds a Map<filename, string[]>
 * of section headers. Used to power cross-reference autocomplete pickers.
 */
import { filesFor, pbsBaseName } from "./pbsFiles";
import { listPbsFiles, loadPbsFile } from "./tauriApi";

export type PbsIndex = Map<string, string[]>;

/** Internal IDs by main filename. IDs from extra files count under the main one. */
export async function buildPbsIndex(projectPath: string): Promise<PbsIndex> {
  const files = await listPbsFiles(projectPath).catch((): string[] => []);
  const headers = new Map(await Promise.all(files.map(async (filename) => {
    const sections = await loadPbsFile(projectPath, filename).catch(() => []);
    return [filename, sections.map((section) => section.header)] as const;
  })));
  const index: PbsIndex = new Map(headers);
  for (const filename of files) {
    const base = pbsBaseName(filename);
    if (base === null || filename !== `${base}.txt`) continue;
    const all = filesFor(base, files).flatMap((name) => headers.get(name) ?? []);
    index.set(filename, [...new Set(all)]);
  }
  return index;
}
