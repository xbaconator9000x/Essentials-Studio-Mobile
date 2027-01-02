import { compareVersions } from "./plugins";
import { isNativeApp, isWebApp } from "./runtime";
import { invoke } from "./tauriApi";

export const APP_VERSION: string = import.meta.env.VITE_APP_VERSION ?? "";

export type UpdateState =
  | { stage: "unknown" | "checking" | "current" | "failed" | "updating" }
  /** `version` is left out for the web app, which only knows that there is something newer. */
  | { stage: "ready"; version?: string; download?: string };

let state: UpdateState = { stage: "unknown" };
const listeners = new Set<() => void>();
const set = (next: UpdateState) => { state = next; for (const listener of listeners) listener(); };
export const updateState = () => state;
export const onUpdateState = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const onAndroid = () => isNativeApp() && /Android/i.test(navigator.userAgent);
/** Whether this copy came from somewhere that newer ones do too. */
export const canUpdate = () => (isWebApp && import.meta.env.PROD && "serviceWorker" in navigator) || onAndroid();

const REPO = "xbaconator9000x/Essentials-Studio-Mobile";
interface Release { tag_name: string; draft: boolean; assets: { name: string; browser_download_url: string }[] }

/** The newest release after `current` that has an app to install. */
export function newerRelease(releases: readonly Release[], current: string): { version: string; download: string } | null {
  const found = releases.flatMap(({ tag_name, draft, assets }) => {
    const version = /^v(\d+(?:\.\d+)*)$/.exec(tag_name)?.[1];
    const apk = assets.find(({ name, browser_download_url: url }) => name.endsWith(".apk") && url.startsWith(`https://github.com/${REPO}/releases/download/`));
    return version && apk && !draft && compareVersions(version, current) > 0 ? [{ version, download: apk.browser_download_url }] : [];
  });
  return found.sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
}

let registration: ServiceWorkerRegistration | null = null;
/** Resolves once a new copy of the web app is wholly here, or straight away when there is none on its way. */
const settled = ({ installing }: ServiceWorkerRegistration) => new Promise<void>((resolve) => {
  if (!installing) { resolve(); return; }
  installing.addEventListener("statechange", () => { if (installing.state !== "installing") resolve(); });
});
/** The first copy ever has nothing to take over from, so it is not an update. It can still be seen waiting for a moment as it starts. */
let first: ServiceWorker | null = null;
const webReady = () => Boolean(registration?.waiting && registration.waiting !== first && navigator.serviceWorker.controller);

export async function startWebUpdates(): Promise<void> {
  registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  if (!registration.active) first = registration.installing ?? registration.waiting;
  const look = async () => { await settled(registration!); if (webReady()) set({ stage: "ready" }); };
  registration.addEventListener("updatefound", () => void look());
  await look();
}

/** `quietly` when nobody asked: then only good news is told. */
export async function checkForUpdate(quietly = false): Promise<void> {
  if (!canUpdate() || state.stage === "checking" || state.stage === "updating" || state.stage === "ready") return;
  if (!quietly) set({ stage: "checking" });
  try {
    if (isWebApp) {
      if (!registration) await startWebUpdates();
      await registration!.update();
      await settled(registration!);
      if (webReady()) set({ stage: "ready" });
      else if (!quietly) set({ stage: "current" });
      return;
    }
    const reply = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
    if (!reply.ok) throw new Error(String(reply.status));
    const newer = newerRelease(await reply.json() as Release[], APP_VERSION);
    if (newer) set({ stage: "ready", ...newer });
    else if (!quietly) set({ stage: "current" });
  } catch {
    if (!quietly) set({ stage: "failed" });
  }
}

/** The web app starts again as the new one. On Android the browser fetches the APK, which Android then installs. */
export async function applyUpdate(): Promise<void> {
  if (state.stage !== "ready") return;
  if (state.download) { await invoke("open_update_download", { url: state.download }); return; }
  const next = registration?.waiting;
  if (!next) { location.reload(); return; }
  set({ stage: "updating" });
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  next.postMessage("take over");
}
