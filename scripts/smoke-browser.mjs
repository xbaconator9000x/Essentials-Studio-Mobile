/** Which browser the smoke tests drive: Chrome, or Safari's engine with SMOKE_BROWSER=webkit. */
import { execFileSync } from "node:child_process";
import { chromium, devices, webkit } from "playwright-core";

export function launch(profile) {
  if (process.env.SMOKE_BROWSER === "webkit") return webkit.launchPersistentContext(profile, { ...devices["iPhone 15"], acceptDownloads: true });
  const chrome = process.env.CHROME_PATH ?? execFileSync("sh", ["-c",
    "command -v google-chrome || command -v google-chrome-stable || command -v chromium"], { encoding: "utf8" }).trim();
  return chromium.launchPersistentContext(profile, {
    executablePath: chrome, headless: true, args: ["--no-sandbox"], viewport: { width: 393, height: 852 },
    hasTouch: true, isMobile: true, acceptDownloads: true,
  });
}
