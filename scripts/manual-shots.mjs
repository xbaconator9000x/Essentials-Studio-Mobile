/**
 * Does what each guide in the manual says, in the web app, and takes its screenshots on the way.
 * A guide whose steps no longer work stops here, so this is also how the guides are checked.
 *
 *   npm run build:webapp && node scripts/manual-shots.mjs <project.zip> [guide ...]
 *
 * SHOTS_DIR puts the screenshots somewhere else, to try a guide out first.
 * EXPORT_DIR keeps the project each guide leaves behind, to open in the game itself.
 * The project needs maps called Lappet Town, Your House and Route 1. Its art is not kept here.
 */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { GUIDES } from "./manual-guides.mjs";

const [zip, ...wanted] = process.argv.slice(2);
assert.ok(zip && existsSync(zip), "Give a project ZIP");
const OUT = resolve(process.env.SHOTS_DIR ?? "src/manual/shots"), LIST = join(OUT, "shots.json");
const version = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version;
mkdirSync(OUT, { recursive: true });
const shots = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
const site = resolve("dist-web");
const server = createServer((request, response) => {
  const path = join(site, normalize(new URL(request.url, "http://x").pathname)), file = path.endsWith("/") ? `${path}index.html` : path;
  if (!file.startsWith(site) || !existsSync(file)) { response.writeHead(404).end(); return; }
  response.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((done) => server.listen(4183, "127.0.0.1", done));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? execFileSync("sh", ["-c", "command -v google-chrome || command -v chromium"], { encoding: "utf8" }).trim(), args: ["--no-sandbox"] });
const failed = [], taken = new Set();

for (const [id, guide] of Object.entries(GUIDES)) {
  if (wanted.length && !wanted.includes(id)) continue;
  const context = await browser.newContext({ viewport: { width: 360, height: 680 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  page.on("dialog", (dialog) => void dialog.accept());
  const button = (name, exact = true) => page.getByRole("button", { name, exact });
  const wait = (ms) => page.waitForTimeout(ms);
  /** A button by what it is called or by what is written on it. */
  const seen = async (what) => {
    if (typeof what !== "string") return what;
    const named = button(what);
    return await named.count() ? named.last() : page.locator("button").filter({ has: page.getByText(what, { exact: true }) }).last();
  };
  const tools = {
    page, button, wait,
    /** Taps a button by its name, or anything found some other way. */
    tap: async (what, ms = 350) => {
      await (await seen(what)).click(); await wait(ms);
      const wrong = await page.locator("[role=alert]:visible, .event-editor-error:visible").filter({ hasText: /fail|cannot|could not|abort/i }).allInnerTexts();
      assert.deepEqual(wrong, [], "The app says something went wrong");
    },
    /** `mark` gets a ring round it, to show where to tap. `only` cuts the picture down to one part. */
    shot: async (name, { mark, only, ms = 400 } = {}) => {
      await wait(ms);
      await page.evaluate(() => document.activeElement?.blur?.());
      const rings = [];
      for (const one of mark ? [mark].flat() : []) {
        const box = await (await seen(one)).boundingBox();
        if (box) rings.push(box);
      }
      await page.evaluate((boxes) => {
        for (const box of boxes) {
          const ring = Object.assign(document.createElement("i"), { className: "manual-ring" });
          ring.style.cssText = `position:fixed;z-index:99999;pointer-events:none;box-sizing:border-box;left:${box.x - 5}px;top:${box.y - 5}px;width:${box.width + 10}px;height:${box.height + 10}px;border:4px solid #e8590c;border-radius:14px`;
          document.body.append(ring);
        }
      }, rings);
      const clip = only ? await only.boundingBox() : undefined;
      const png = await page.screenshot({ clip: clip && { x: Math.max(0, clip.x), y: Math.max(0, clip.y), width: Math.min(360, clip.width), height: Math.min(680, clip.height) } });
      await page.evaluate(() => document.querySelectorAll(".manual-ring").forEach((ring) => ring.remove()));
      const { data, width, height } = await page.evaluate(async (source) => {
        const image = new Image(); image.src = `data:image/png;base64,${source}`; await image.decode();
        const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
        canvas.getContext("2d").drawImage(image, 0, 0);
        return { data: canvas.toDataURL("image/webp", 0.8).split(",")[1], width: image.width, height: image.height };
      }, png.toString("base64"));
      writeFileSync(join(OUT, `${id}-${name}.webp`), Buffer.from(data, "base64"));
      taken.add(`${id}-${name}`);
      shots[`${id}-${name}`] = { version, width, height };
    },
  };
  Object.assign(tools, {
    /** Back out of whatever covers the bar at the bottom, as the Back gesture does, then Projects. */
    home: async () => {
      const bar = page.getByRole("button", { name: "Projects" }).last();
      const covered = () => bar.evaluate((one) => { const box = one.getBoundingClientRect(); return !one.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)); });
      for (let i = 0; i < 5 && (!await bar.count() || await covered()); i++) { await page.goBack(); await wait(400); }
      await tools.tap(bar, 500);
    },
    openMap: async (name) => {
      await tools.home();
      await page.getByRole("button", { name: `Map actions for ${name}` }).click();
      await tools.tap(page.getByText("Open Map", { exact: true }), 900);
      if (await button("Edit map").count()) await tools.tap("Edit map");
    },
    /** The middle of a tile on the open map. */
    tile: async (x, y) => {
      const box = await page.getByLabel("Map tile editing canvas").boundingBox();
      return { x: box.x + x * 32 + 16, y: box.y + y * 32 + 16 };
    },
    tapTile: async (x, y, ms = 600) => { const at = await tools.tile(x, y); await page.mouse.click(at.x, at.y); await wait(ms); },
    /** Picks a tile from the map's tileset, counted across and down from its first. */
    pickTile: async (x, y) => {
      await tools.tap("Tiles", 700);
      const sheet = page.locator(".tileset-palette canvas, [class*=tileset] canvas").first(), size = (await sheet.boundingBox()).width / 8;
      await sheet.click({ position: { x: (x + 0.5) * size, y: (y + 0.5) * size } });
      await page.goBack(); await wait(400);
    },
    dragTiles: async (x, y, x2, y2) => {
      const from = await tools.tile(x, y), to = await tools.tile(x2, y2);
      await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 12 }); await page.mouse.up(); await wait(400);
    },
    newEvent: async (x, y, kind) => {
      await tools.tap(button("Events layer"));
      await tools.tap("New event");
      await tools.tapTile(x, y);
      if (kind) await tools.tap(page.locator(".event-maker-kinds button", { has: page.getByText(kind, { exact: true }) }), 500);
    },
    words: (label, text) => page.locator(".event-maker").last().getByLabel(label).first().fill(text),
    choose: async (text) => { await page.getByRole("searchbox").last().fill(text).catch(() => page.locator(".search-sheet input").fill(text)); await tools.tap(page.locator(".search-sheet-list button").first()); },
    data: async (category) => { await tools.home(); await tools.tap("Game data", 900); await page.getByLabel("PBS category").selectOption({ label: category }); await wait(700); },
    database: async (category) => { await tools.home(); await tools.tap("Database", 700); await page.getByLabel("Database category").selectOption({ label: category }); await wait(700); },
    /** What can be tapped on screen, for writing a new guide. */
    look: async () => console.log(await page.evaluate(() => [...document.querySelectorAll("button,input,select,textarea,summary,[role=option],[role=tab]")].filter((one) => { const box = one.getBoundingClientRect(); return box.width && document.elementFromPoint(box.x + box.width / 2, Math.min(innerHeight - 1, box.y + box.height / 2))?.closest("button,input,select,textarea,summary,[role=option],[role=tab],label") ; }).map((one) => `${one.tagName.toLowerCase()}:${one.getAttribute("aria-label") ?? ""}|${(one.innerText ?? "").slice(0, 40).replaceAll("\n", "/")}`).join("  ;  "))),
    /** A box in Game data by its label. */
    field: (label, inside = "input, textarea, select, button") => page.getByRole("group", { name: label, exact: true }).last().locator(inside).first(),
    /** Starts a new record in Game data. */
    add: async (category, label = "+ Add") => { await tools.data(category); await tools.tap("Browse PBS records"); await tools.tap(label, 700); },
    openEvent: async (map, x, y) => { await tools.openMap(map); await tools.tap("Events layer"); await tools.tapTile(x, y, 1100); },
    recipe: async (name) => { await tools.tap("+ Insert"); await tools.tap(button("Recipes")); await tools.tap(page.locator(".recipe-picker button", { has: page.getByText(name, { exact: true }) })); },
    save: async () => tools.tap(await button("Save").count() ? button("Save").last() : button("Save all changes"), 1500),
    exported: async () => {
      const coming = page.waitForEvent("download", { timeout: 60_000 });
      await button("Export project ZIP").click();
      return coming;
    },
  });
  try {
    await page.goto("http://127.0.0.1:4183/");
    await page.getByLabel("Choose Essentials Project ZIP").first().setInputFiles(zip);
    await page.locator(".app--workspace").waitFor({ timeout: 60_000 });
    await wait(700);
    await guide(tools);
    if (process.env.EXPORT_DIR) { await tools.home(); await (await tools.exported()).saveAs(join(process.env.EXPORT_DIR, `${id}.zip`)); }
    console.log("ok  ", id);
  } catch (error) {
    failed.push(id);
    console.log("FAIL", id, String(error).split("\n").slice(0, 3).join(" ").slice(0, 260), error.stack?.match(/manual-guides\.mjs:\d+/)?.[0] ?? "");
    await page.screenshot({ path: `/tmp/fail-${id}.png` }).catch(() => {});
  }
  await context.close();
}
// After a full run, whatever was not taken this time is left over from before.
if (!wanted.length && !failed.length) for (const name of Object.keys(shots)) if (!taken.has(name)) { delete shots[name]; rmSync(join(OUT, `${name}.webp`), { force: true }); }
writeFileSync(LIST, `${JSON.stringify(Object.fromEntries(Object.entries(shots).sort(([a], [b]) => a < b ? -1 : 1)), null, 2)}\n`);
await browser.close();
server.close();
process.exit(failed.length ? 1 : 0);
