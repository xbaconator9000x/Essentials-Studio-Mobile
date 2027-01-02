import type { PbsFileText } from "./pbsFiles";
import { renameInEffects } from "./effects";
import { planRename } from "./pbsReferences";
import type { RecordKind } from "./pbsReferences";
import { loadAllPbs } from "./projectCheck";
import { renameRecordAssets, writeRawPbsFile } from "./tauriApi";

/**
 * Give a record a new internal ID in every PBS file, along with the sprites,
 * icons and cries named after it. If any step fails, the earlier ones are undone.
 */
export async function renameRecord(projectPath: string, kind: RecordKind, from: string, to: string): Promise<void> {
  const files = await loadAllPbs(projectPath);
  const { writes } = planRename(files, kind, from, to);
  const original = new Map(files.map((file) => [file.filename, file.text]));
  await renameRecordAssets(projectPath, kind, from, to, true);
  const done: PbsFileText[] = [];
  try {
    for (const file of writes) {
      done.push(file);
      await writeRawPbsFile(projectPath, file.filename, file.text);
    }
    await renameInEffects(projectPath, kind, from, to);
  } catch (error) {
    const undo = await Promise.allSettled([
      ...done.map(({ filename }) => writeRawPbsFile(projectPath, filename, original.get(filename)!)),
      renameRecordAssets(projectPath, kind, to, from, true),
    ]);
    const stuck = undo.some((result) => result.status === "rejected");
    throw new Error(`${String(error)}. ${stuck ? "Some files could not be put back, so check your game data before saving." : "Nothing was changed."}`, { cause: error });
  }
}
