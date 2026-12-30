import { isWebApp } from "./runtime";

/** A file that is ready, waiting for a tap to save it. */
export interface WaitingFile { file: File; done: (how: "requested" | "cancelled") => void }

let waiting: WaitingFile | null = null;
const listeners = new Set<() => void>();
const set = (next: WaitingFile | null) => { waiting = next; for (const listener of listeners) listener(); };
export const waitingFile = () => waiting;
export const onWaitingFile = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** iPads say they are Macs, but no Mac has a touch screen. */
export const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function downloadFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  // Some browsers only start reading it after the click is over.
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}

/**
 * Hand the person a file. On an iPhone or iPad that is the share sheet, with
 * Save to Files in it, as an app on the Home Screen has no downloads. Safari
 * only opens that straight after a tap, which was too long ago by now, so
 * another one is asked for.
 */
export async function giveFile(blob: Blob, name: string): Promise<"requested" | "cancelled"> {
  const file = new File([blob], name, { type: blob.type });
  if (!isWebApp || !isIos() || !navigator.canShare?.({ files: [file] })) {
    downloadFile(blob, name);
    return "requested";
  }
  waiting?.done("cancelled");
  return new Promise((resolve) => set({ file, done: (how) => { set(null); resolve(how); } }));
}
