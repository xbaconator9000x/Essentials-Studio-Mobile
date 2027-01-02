import { APP_VERSION } from "./appUpdate";
import { isNativeApp, isWebApp } from "./runtime";
import { invoke } from "./tauriApi";

const NEW_ISSUE = "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/new";

/** A few words such as `Android 16` or `iPhone, Safari`, as the browser puts it. */
export function deviceName(agent: string): string {
  const android = /Android ([\d.]+)(?:; ([^;)]+))?/.exec(agent);
  const system = android ? `Android ${android[1]}${android[2] && !/^(K|wv)$/.test(android[2]) ? ` (${android[2].replace(/ Build\/.*/, "")})` : ""}`
    : /iPhone|iPad/.exec(agent)?.[0] ?? (/Windows/.test(agent) ? "Windows" : /Macintosh/.test(agent) ? "Mac or iPad" : /Linux/.test(agent) ? "Linux" : "");
  const browser = /Firefox\/\d+|Edg\/\d+|CriOS\/\d+|Chrome\/\d+/.exec(agent)?.[0].replace("Edg/", "Edge ").replace("CriOS/", "Chrome ").replace("/", " ") ?? (/Safari/.test(agent) ? "Safari" : "");
  return [system, browser].filter(Boolean).join(", ");
}

export const reportUrl = (kind: "bug" | "idea", agent = navigator.userAgent) => `${NEW_ISSUE}?${new URLSearchParams(kind === "idea" ? { template: "idea.yml" } : {
  template: "bug.yml", version: `${APP_VERSION}${isWebApp ? " (web app)" : ""}`, device: deviceName(agent),
})}`;

/** Opens the form on GitHub. Nothing is sent until the person sends it there. */
export const openReport = (kind: "bug" | "idea"): Promise<void> => openOutside(reportUrl(kind));

const GUIDE_PDF = "https://github.com/xbaconator9000x/Essentials-Studio-Mobile/raw/main/docs/Essentials-Studio-Mobile-Guide.pdf";
/** Everything under Help as one PDF. It is not in the app, as it would only take up room there. */
export const openGuidePdf = (): Promise<void> => openOutside(GUIDE_PDF);

async function openOutside(url: string): Promise<void> {
  if (isNativeApp()) { await invoke("open_report_form", { url }); return; }
  window.open(url, "_blank", "noopener");
}
