/** Upload a Pokémon Essentials v21.1 project ZIP to Tauri's app-private storage.
 * Uses bounded chunks and the native ZIP path/size validation; no Android
 * broad-storage permission or content-URI filesystem assumptions required.
 */
import { downloadFile, giveFile } from "./giveFile";
import { invoke } from "./tauriApi";
import { isNativeApp, isWebApp } from "./runtime";
import { webExportZip, webImportZip } from "../web/client";
import { save } from "@tauri-apps/plugin-dialog";
import type { PlaytestStart } from "./playtest";
import { exportAndroidDocument } from "./androidDocumentExport";
import { getUnsupportedArchiveMessage, validateZipSignature } from "./archiveFormat";
import { serializeProjectOperation } from "./projectMutationQueue";
import { readBlobArrayBuffer } from "./archiveBlob";
import {
  ARCHIVE_CHUNK_BYTES,
  MAX_WEB_ARCHIVE_BYTES,
  decodeArchiveChunk,
  encodeArchiveChunk,
  expectedArchiveChunkLength,
  validateArchiveSize,
  verifyImportChunkAcknowledgement,
} from "./archiveChunks";

export interface AndroidDocumentImportProgress {
  stage: "reading" | "validating" | "ready";
  bytesRead: number;
}

/** What the last import left behind in the ZIP, or null when it took everything. */
export async function importLeftovers(): Promise<string | null> {
  const left = await invoke<[folder: string, files: number] | null>("take_import_leftovers");
  if (!left) return null;
  const [folder, files] = left;
  return `Imported “${folder.slice(folder.lastIndexOf("/") + 1)}”. ${files === 1 ? "One file" : `${files.toLocaleString()} files`} outside that folder in the ZIP ${files === 1 ? "was" : "were"} left out.`;
}

/** Hear how many files of a ZIP have been unpacked. Returns what stops it. */
export async function onUnpacked(tell: (done: number, total: number) => void): Promise<() => void> {
  if (!isNativeApp()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<[number, number]>("project-unpacked", ({ payload: [done, total] }) => tell(done, total));
}

export async function importProjectZip(
  file: File,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const unsupportedFormat = getUnsupportedArchiveMessage(file.name);
  if (unsupportedFormat) throw new Error(unsupportedFormat);
  const header = new Uint8Array(await readBlobArrayBuffer(file.slice(0, 8)));
  const signatureFormat = getUnsupportedArchiveMessage(file.name, header);
  if (signatureFormat) throw new Error(signatureFormat);
  if (!file.name.toLowerCase().endsWith(".zip")) throw new Error("Choose a .zip project archive");
  validateZipSignature(header);
  validateArchiveSize(file.size, isWebApp ? MAX_WEB_ARCHIVE_BYTES : undefined);
  if (isWebApp) {
    const path = await webImportZip(file, onProgress);
    onProgress?.(100);
    return path;
  }
  const id = await invoke<string>("begin_project_archive_import");
  try {
    let offset = 0;
    while (offset < file.size) {
      const expectedLength = expectedArchiveChunkLength(file.size, offset);
      const buffer = await readBlobArrayBuffer(file.slice(offset, offset + expectedLength));
      const bytes = new Uint8Array(buffer);
      if (bytes.length !== expectedLength) {
        throw new Error("Project ZIP source became truncated during import");
      }
      const nextOffset = offset + expectedLength;
      const acknowledged = await invoke<number>("append_project_archive_chunk", {
        importId: id,
        expectedOffset: offset,
        chunkBase64: encodeArchiveChunk(bytes),
      });
      verifyImportChunkAcknowledgement(acknowledged, nextOffset);
      offset = nextOffset;
      onProgress?.(Math.round((offset / file.size) * 95));
    }
    const path = await invoke<string>("finish_project_archive_import", { importId: id });
    onProgress?.(100);
    return path;
  } catch (error) {
    await invoke("abort_project_archive_import", { importId: id }).catch(() => {});
    throw error;
  }
}

export async function importProjectZipFromAndroidDocument(
  documentUri: string,
  onProgress?: (percent: number) => void,
  onTransferProgress?: (progress: AndroidDocumentImportProgress) => void,
): Promise<string> {
  if (!documentUri.startsWith("content://")) {
    throw new Error("Android document picker must return a scoped content URI");
  }
  const { Channel } = await import("@tauri-apps/api/core");
  const progress = new Channel<AndroidDocumentImportProgress>();
  progress.onmessage = (update) => onTransferProgress?.(update);
  onProgress?.(0);
  const projectPath = await invoke<string>("import_project_archive_from_document", {
    documentUri,
    progress,
  });
  onProgress?.(100);
  return projectPath;
}

/** Discard only a rejected, newly imported app-private project directory.
 * Never invoke this for a project that has become the active editor project.
 */
export async function discardFailedProjectImport(projectPath: string): Promise<void> {
  await invoke("discard_failed_project_import", { projectPath });
}

/**
 * Browser development writes a complete ZIP beside the selected disposable
 * project via the existing Rust archive writer. This is a local file export,
 * NOT a browser download, Android SAF write or desktop compatibility proof.
 */
export async function exportBrowserProjectZip(projectPath: string): Promise<{ path: string; size: number }> {
  const result = await invoke<{ path: string; size: number }>("export_browser_project_archive", { projectPath });
  if (!result.path || !result.path.toLowerCase().endsWith(".zip") || !Number.isSafeInteger(result.size) || result.size <= 0) {
    throw new Error("Browser ZIP export did not return a valid saved archive receipt");
  }
  return result;
}

type ProjectArchiveExport = { export_id: string; size: number };

/** Export all project files without altering the app-private project.
 * Uses native file sharing when available; browser download otherwise.
 * Android WebView download support needs on-device verification.
 */
export async function exportProjectZip(
  projectPath: string,
  projectName: string,
  onProgress?: (percent: number) => void,
  /** A test copy instead: null starts it at the title screen. */
  playtest?: PlaytestStart,
): Promise<"saved" | "cancelled" | "requested"> {
  const safeName = projectName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 70) || "EssentialsProject";
  const name = `${safeName}.zip`;
  if (isWebApp) {
    // Exports snapshot the project, so they wait their turn behind any save.
    const zip = await serializeProjectOperation(projectPath, () => webExportZip(projectPath, playtest));
    onProgress?.(100);
    return giveFile(zip, name);
  }
  const exported = playtest === undefined
    ? await invoke<ProjectArchiveExport>("begin_project_archive_export", { projectPath })
    : await invoke<ProjectArchiveExport>("begin_playtest_export", { projectPath, start: playtest });
  try {
    validateArchiveSize(exported.size);
    // Android's native picker returns a scoped content:// URI, not a file
    // path. Rust streams the app-private ZIP via ContentResolver and reopens
    // the document to verify every byte. Avoid the WebView Blob/share fallback
    // (and its JS memory cost) on Android.
    if (/Android/i.test(navigator.userAgent)) {
      // Preserve the native provider result so the UI never confuses a
      // cancelled picker with a byte-verified document save.
      return await exportAndroidDocument(exported.export_id, exported.size, name, {
        pickDestination: (filename) => save({
          defaultPath: filename,
          filters: [{ name: "ZIP archives", extensions: ["zip"] }],
        }),
        writeAndVerify: (exportId, documentUri) =>
          invoke<number>("save_project_archive_to_document", { exportId, documentUri }),
        discardDestination: (exportId, documentUri) =>
          invoke<void>("discard_incomplete_project_archive_document", { exportId, documentUri }),
      }, onProgress);
    }

    const chunks: BlobPart[] = [];
    for (let offset = 0; offset < exported.size; offset += ARCHIVE_CHUNK_BYTES) {
      const expectedLength = expectedArchiveChunkLength(exported.size, offset);
      const encoded = await invoke<string>("read_project_archive_export_chunk", {
        exportId: exported.export_id,
        offset,
      });
      const bytes = decodeArchiveChunk(encoded, expectedLength);
      // Copy into a normal ArrayBuffer so DOM Blob types accept the chunk.
      chunks.push(new Uint8Array(bytes).buffer);
      onProgress?.(Math.round(Math.min(95, ((offset + expectedLength) / exported.size) * 95)));
    }
    const blob = new Blob(chunks, { type: "application/zip" });
    if (blob.size !== exported.size) {
      throw new Error("Project ZIP export was truncated before sharing");
    }
    const file = new File([blob], name, { type: "application/zip" });
    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      try {
        await navigator.share({ files: [file], title: name });
      } catch (error) {
        // Closing the native share sheet is a cancellation, not an export
        // failure and certainly not a verified document save.
        if (error instanceof DOMException && error.name === "AbortError") {
          return "cancelled";
        }
        throw error;
      }
    } else {
      downloadFile(blob, name);
    }
    // A browser share/download request is not a verified destination write.
    onProgress?.(100);
    return "requested";
  } finally {
    await invoke("discard_project_archive_export", { exportId: exported.export_id }).catch(() => {});
  }
}

/** A project copy kept in the app's own storage. */
export interface StoredProject { path: string; name: string; bytes: number; modified: number }

/** Copies made by importing ZIPs. The installed app and the web app keep them. */
export async function listStoredProjects(): Promise<StoredProject[]> {
  if (!isNativeApp() && !isWebApp) return [];
  return invoke<StoredProject[]>("list_stored_projects");
}

export async function deleteStoredProject(projectPath: string): Promise<void> {
  await invoke("delete_stored_project", { projectPath });
}
