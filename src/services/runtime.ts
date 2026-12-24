/** Where the editor is running. */

/** Inside the installed desktop or Android app. */
export function isNativeApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** The website version, which runs the whole editor in the browser (see src/web). */
export const isWebApp = Boolean(import.meta.env.VITE_WEB_APP) && !isNativeApp();
