/**
 * Makes docs/Essentials-Studio-Mobile-Guide.pdf from the same pages as Help in the app.
 * Run it after changing them, or after taking new screenshots: node scripts/manual-pdf.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const OUT = "docs/Essentials-Studio-Mobile-Guide.pdf";
const vite = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null }, appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true } });
const { SECTIONS, PAGES, readBlocks, manualStamp } = await vite.ssrLoadModule("/src/manual/pages.ts");
await vite.close();
const shots = JSON.parse(readFileSync("src/manual/shots/shots.json", "utf8"));
const version = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? execFileSync("sh", ["-c", "command -v google-chrome || command -v chromium"], { encoding: "utf8" }).trim(), args: ["--no-sandbox"] });
const page = await browser.newPage();

/** JPEG goes into the PDF as it is, which keeps it small. */
const pictures = {};
for (const { text } of PAGES) for (const block of readBlocks(text)) if (block.kind === "shot") {
  pictures[block.name] = await page.evaluate(async (source) => {
    const image = new Image(); image.src = source; await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
    canvas.getContext("2d").drawImage(image, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.88);
  }, `data:image/webp;base64,${readFileSync(`src/manual/shots/${block.name}.webp`).toString("base64")}`);
}

const safe = (text) => text.replace(/[&<>"]/g, (letter) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[letter]);
const line = (pieces) => pieces.map((piece) => piece.kind === "strong" ? `<strong>${safe(piece.text)}</strong>` : piece.kind === "code" ? `<code>${safe(piece.text)}</code>`
  : piece.kind === "link" ? `<a href="${safe(piece.to)}">${safe(piece.text)}</a>` : safe(piece.text)).join("");
function body(text) {
  let html = "", row = [];
  // Pictures that follow each other go side by side.
  const flush = () => { if (row.length) html += `<div class="row">${row.join("")}</div>`; row = []; };
  for (const block of readBlocks(text)) {
    if (block.kind === "shot") { row.push(`<figure><img src="${pictures[block.name]}" alt="${safe(block.about)}"><figcaption>${safe(block.about)}. <span>Taken in v${shots[block.name].version}.</span></figcaption></figure>`); if (row.length === 3) flush(); continue; }
    flush();
    const tag = { heading: "h3", paragraph: "p", list: "ul", steps: "ol" }[block.kind];
    html += `<${tag}>${"items" in block ? block.items.map((item) => `<li>${line(item)}</li>`).join("") : line(block.pieces)}</${tag}>`;
  }
  flush();
  return html;
}
const html = (numbers = {}) => `<!doctype html><html lang="en-AU"><meta charset="utf-8"><title>Essentials Studio Mobile guide</title><style>
  @page { size: A4; margin: 15mm 18mm 17mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #24273a; font: 11pt/1.45 Inter, "Helvetica Neue", Arial, sans-serif; }
  a { color: #1e5bd6; }
  .cover { display: flex; flex-direction: column; justify-content: center; height: 255mm; break-after: page; }
  .cover h1 { margin: 0 0 6mm; font-size: 40pt; line-height: 1.1; letter-spacing: -0.02em; }
  .cover p { max-width: 120mm; margin: 0 0 4mm; font-size: 14pt; }
  .cover small { margin-top: 10mm; color: #5c5f77; font-size: 10.5pt; }
  .contents h1 { margin: 0 0 4mm; font-size: 24pt; }
  .contents section { break-inside: avoid; margin-bottom: 4mm; }
  .contents h2 { margin: 0 0 1mm; color: #5c5f77; font-size: 11pt; }
  .contents a { display: flex; justify-content: space-between; padding: 0.45mm 0; border-bottom: 0.3mm solid #dce0e8; color: inherit; text-decoration: none; }
  .contents a span { color: #5c5f77; }
  article { break-before: page; }
  .up { display: flex; justify-content: space-between; margin-bottom: 4mm; color: #5c5f77; font-size: 9.5pt; }
  article h2 { margin: 0 0 1mm; font-size: 22pt; line-height: 1.2; }
  article h3 { margin: 6mm 0 1mm; font-size: 14pt; break-after: avoid; }
  .minutes { margin: 0 0 4mm; color: #5c5f77; font-size: 10pt; }
  p, ol, ul { margin: 0 0 2.8mm; } ol, ul { padding-left: 6mm; } li { margin: 1mm 0; break-inside: avoid; } p { orphans: 3; widows: 3; }
  code { padding: 0 1mm; border-radius: 1mm; background: #e6e9ef; font: 9.5pt/1.4 "DejaVu Sans Mono", Menlo, monospace; overflow-wrap: anywhere; }
  .row { display: flex; gap: 6mm; margin: 3mm 0 4mm; break-inside: avoid; }
  figure { flex: 0 1 44mm; margin: 0; } figure img { display: block; width: 100%; border: 0.3mm solid #bcc0cc; border-radius: 3mm; }
  figcaption { margin-top: 1.5mm; font-size: 9pt; line-height: 1.35; } figcaption span { color: #5c5f77; }
</style><div class="cover"><h1>Essentials Studio Mobile</h1><p>How to make a Pokémon Essentials game on your phone.</p><p>${SECTIONS.slice(0, -1).reduce((sum, { pages }) => sum + pages.length, 0)} step by step guides, and the manual.</p><small>For v${version}. The same guide is in the app under Help, and at <a href="https://github.com/xbaconator9000x/Essentials-Studio-Mobile/blob/main/docs/MANUAL.md">github.com/xbaconator9000x/Essentials-Studio-Mobile</a>.</small></div>
<div class="contents" id="${manualStamp()}"><h1>Chapters</h1>${SECTIONS.map(({ title, pages }) => `<section><h2>${safe(title)}</h2>${pages.map(({ id, title: name }) => `<a href="#${id}">${safe(name)}<span>${numbers[id] ?? "00"}</span></a>`).join("")}</section>`).join("")}</div>
${SECTIONS.map(({ title, pages }) => pages.map(({ id, title: name, minutes, text }) => `<article id="${id}"><div class="up"><span>${safe(title)}</span><a href="#${manualStamp()}">All chapters</a></div><h2>${safe(name)}</h2>${minutes ? `<p class="minutes">About ${minutes} minutes</p>` : ""}${body(text)}</article>`).join("")).join("")}</html>`;

const print = async (numbers) => {
  await page.setContent(html(numbers), { waitUntil: "load" });
  return page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
    footerTemplate: '<div style="width:100%;padding:0 18mm;color:#5c5f77;font:8pt Arial;text-align:right"><span class="pageNumber"></span></div>' });
};
/** Which page each chapter starts on, out of the PDF itself. */
function numbersIn(pdf) {
  const text = pdf.toString("latin1"), order = [...text.matchAll(/(\d+) 0 obj\s*<<\s*\/Type \/Page\b(?!s)/g)].map(([, id]) => id);
  return Object.fromEntries(PAGES.map(({ id }) => {
    const at = text.match(new RegExp(`/${id} \\[(\\d+) 0 R`));
    if (!at) throw new Error(`The PDF has no chapter called ${id}`);
    return [id, order.indexOf(at[1]) + 1];
  }));
}
const numbers = numbersIn(await print());
const pdf = await print(numbers);
if (JSON.stringify(numbersIn(pdf)) !== JSON.stringify(numbers)) throw new Error("The page numbers moved");
writeFileSync(OUT, pdf);
await browser.close();
console.log(`${OUT}: ${Math.round(pdf.length / 1024)} KB, ${numbers[PAGES.at(-1).id]} pages or more`);
