#!/usr/bin/env node
/**
 * Puts a newer web app up while the old one is open, then updates with the button. What was
 * imported has to still be there. Usage: node scripts/webapp-update-smoke.mjs project.zip
 * Build the web app first, without a WEB_BASE.
 */
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";
import { launch } from "./smoke-browser.mjs";

const zip = resolve(process.argv[2] ?? "");
const temporary = mkdtempSync(join(tmpdir(), "webapp-update-"));
const site = join(temporary, "site");
cpSync("dist-web", site, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer((request, response) => {
  const path = join(site, normalize(new URL(request.url, "http://x").pathname)), file = path.endsWith("/") ? `${path}index.html` : path;
  if (!file.startsWith(site) || !existsSync(file)) { response.writeHead(404).end(); return; }
  // As GitHub Pages does, so that a stale copy in the browser's cache would show.
  response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "max-age=600" }).end(readFileSync(file));
});
await new Promise((done) => server.listen(4181, "127.0.0.1", done));
let context, page;
try {
  context = await launch(join(temporary, "profile"));
  page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:4181/");
  await page.getByLabel("Choose Essentials Project ZIP").first().setInputFiles(zip);
  await page.getByText("Game data").first().waitFor({ timeout: 90_000 });
  // Offline use has to be ready before there is anything to update.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await button("Settings").click();
  await button("Check for updates").click();
  await page.getByText("You have the latest version.").waitFor();

  const index = join(site, "index.html"), worker = join(site, "sw.js");
  writeFileSync(index, readFileSync(index, "utf8").replace(/<title>.*<\/title>/, "<title>The newer one</title>"));
  writeFileSync(worker, readFileSync(worker, "utf8").replace(/essentials-studio-[0-9a-f]+/, "essentials-studio-newer"));
  await button("Check for updates").click();
  await page.locator(".app-mobile-settings").getByText("A new version is ready").waitFor();
  assert.notEqual(await page.title(), "The newer one", "Nothing may change before the button is tapped");
  if (process.env.WEBAPP_EVIDENCE_DIR) await page.screenshot({ path: join(process.env.WEBAPP_EVIDENCE_DIR, "webapp-update.png") });
  await page.locator(".app-mobile-settings").getByRole("button", { name: "Update", exact: true }).click();
  await page.waitForFunction(() => document.title === "The newer one");
  await page.locator(".stored-project-open").first().click();
  await page.getByText("Game data").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.getByText("A new version is ready").count(), 0);
  console.log(JSON.stringify({ status: "update found, applied by button, project kept", browser: process.env.SMOKE_BROWSER ?? "chrome" }));
} catch (error) {
  console.error("On screen:", (await page?.locator("body").innerText().catch(() => ""))?.slice(0, 900));
  throw error;
} finally {
  await context?.close();
  server.close();
  rmSync(temporary, { recursive: true, force: true });
}
