import { save } from "@tauri-apps/plugin-dialog";
import { exportAndroidDocument } from "./androidDocumentExport";
import { isWebApp } from "./runtime";
import { invoke } from "./tauriApi";

/** Give the person a text file. On Android they choose where it goes, and it is read back to check it. */
export async function exportCsv(text: string, name: string): Promise<"saved" | "cancelled" | "requested"> {
  const filename = `${name.replace(/[^\p{L}\p{N} _-]/gu, "_").trim().slice(0, 80) || "Game text"}.csv`;
  if (!isWebApp && /Android/i.test(navigator.userAgent)) {
    const staged = await invoke<{ export_id: string; size: number }>("begin_text_export", { text });
    try {
      return await exportAndroidDocument(staged.export_id, staged.size, filename, {
        pickDestination: (defaultPath) => save({ defaultPath, filters: [{ name: "Spreadsheets", extensions: ["csv"] }] }),
        writeAndVerify: (exportId, documentUri) => invoke<number>("save_staged_export_to_document", { exportId, documentUri }),
        discardDestination: (exportId, documentUri) => invoke<void>("discard_incomplete_project_archive_document", { exportId, documentUri }),
      }, undefined, 120_000, "CSV");
    } finally {
      await invoke("discard_staged_export", { exportId: staged.export_id }).catch(() => {});
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
  return "requested";
}
