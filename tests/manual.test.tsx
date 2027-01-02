// @vitest-environment jsdom
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Help } from "../src/components/Help/Help";
import { GUIDES as FLOWS } from "../scripts/manual-guides.mjs";
import { shotOf } from "../src/manual/shots";
import { findPages, manualStamp, PAGES, readBlocks, SECTIONS, type Block, type Page, type Piece } from "../src/manual/pages";

afterEach(cleanup);
const PDF = "Essentials-Studio-Mobile-Guide.pdf";
const pieces = (block: Block): Piece[] => block.kind === "shot" ? [] : "items" in block ? block.items.flat() : block.pieces;
const everything = PAGES.flatMap((page) => readBlocks(page.text).flatMap(pieces).map((piece) => ({ page: page.id, piece })));

/** The same pages to read on GitHub, a file for each. Run with UPDATE_MANUAL=1 after changing them. */
function copies(): Record<string, string> {
  const files: Record<string, string> = {};
  const list = (pages: readonly Page[], folder: string) => pages.map(({ id, title, minutes }) => `- [${title}](${folder}${id}.md)${minutes ? ` (${minutes} min)` : ""}`).join("\n");
  files["docs/MANUAL.md"] = `# Essentials Studio Mobile guide\n\nTap a chapter to go to it. Each one has links at the bottom to the next one and back to this list.\n\nIt's the same guide that's in the app under Help, where it works offline. There's a [PDF](${PDF}) too. It's written for the phone layout.\n\n${SECTIONS.map(({ title, pages }) => `## ${title}\n\n${list(pages, "manual/")}`).join("\n\n")}\n`;
  PAGES.forEach((page, at) => {
    const before = PAGES[at - 1], after = PAGES[at + 1];
    const text = page.text.trim()
      .replace(/^!\[([^\]]+)\]\(([\w-]+)\)$/gm, (_, about, name) => `<img src="../../src/manual/shots/${name}.webp" alt="${about}" width="300">\n\n*${about}. Taken in v${shotOf(name)?.version}.*`)
      .replace(/\]\(#([\w-]+)\)/g, "]($1.md)");
    files[`docs/manual/${page.id}.md`] = `[All chapters](../MANUAL.md)\n\n# ${page.title}\n\n${page.minutes ? `About ${page.minutes} minutes.\n\n` : ""}${text}\n\n---\n\n${[before && `Before this: [${before.title}](${before.id}.md)`, after && `Next: [${after.title}](${after.id}.md)`, "[All chapters](../MANUAL.md)"].filter(Boolean).join("<br>\n")}\n`;
  });
  return files;
}

describe("the manual", () => {
  it("calls everything what the app calls it", () => {
    const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? entry.name === "manual" ? [] : files(join(folder, entry.name)) : /\.tsx?$/.test(entry.name) ? [readFileSync(join(folder, entry.name), "utf8")] : []);
    const source = files("src").join("\n");
    const unknown = everything.filter(({ page, piece }) => page !== "words" && piece.kind === "strong"
      && !new RegExp(`(?<![A-Za-z])${piece.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`).test(source));
    expect(unknown.map(({ page, piece }) => `${page}: ${piece.text}`)).toEqual([]);
  });

  it("only links to pages that are there", () => {
    const ids = PAGES.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const broken = everything.flatMap(({ piece }) => piece.kind === "link" && piece.to.startsWith("#") && !ids.includes(piece.to.slice(1)) ? [piece.to] : []);
    expect(broken).toEqual([]);
  });

  it("shows screenshots that were taken, and keeps no others", () => {
    const shown = PAGES.flatMap((page) => readBlocks(page.text).flatMap((block) => block.kind === "shot" ? [block.name] : []));
    expect(shown.filter((name) => !shotOf(name))).toEqual([]);
    expect(readdirSync("src/manual/shots").filter((file) => file.endsWith(".webp")).map((file) => file.replace(".webp", "")).filter((name) => !shown.includes(name))).toEqual([]);
  });

  it("has every illustrated guide followed step by step by scripts/manual-shots.mjs", () => {
    const shown = PAGES.filter((page) => readBlocks(page.text).some(({ kind }) => kind === "shot")).map(({ id }) => id);
    expect(shown.filter((id) => !(id in FLOWS))).toEqual([]);
    expect(Object.keys(FLOWS).filter((id) => !shown.includes(id))).toEqual([]);
  });

  it("has a copy to read on GitHub that says the same", () => {
    const wanted = copies();
    if (process.env.UPDATE_MANUAL) {
      mkdirSync("docs/manual", { recursive: true });
      for (const [path, text] of Object.entries(wanted)) writeFileSync(path, text);
    }
    const wrong = Object.entries(wanted).filter(([path, text]) => !existsSync(path) || readFileSync(path, "utf8") !== text).map(([path]) => path);
    expect(wrong, "Run UPDATE_MANUAL=1 npx vitest run tests/manual.test.tsx").toEqual([]);
    expect(readdirSync("docs/manual").filter((file) => !(`docs/manual/${file}` in wanted))).toEqual([]);
  });

  it("has a PDF with every chapter in it, from the same text", () => {
    const pdf = readFileSync(`docs/${PDF}`, "latin1");
    expect(PAGES.filter(({ id }) => !pdf.includes(`/${id} [`)).map(({ id }) => id), "Run node scripts/manual-pdf.mjs").toEqual([]);
    expect(pdf.includes(manualStamp()), "Run node scripts/manual-pdf.mjs").toBe(true);
  });

  it("finds a page by what someone would type", () => {
    expect(findPages("door")[0].page.id).toBe("door");
    expect(findPages("grass")[0].page.id).toMatch(/wild|words|new-route/);
    expect(findPages("wild pokémon")[0].page.id).toBe("wild");
    expect(findPages("zzz")).toEqual([]);
  });

  it("opens a page, follows a link, and goes back the way it came", () => {
    const close = vi.fn();
    render(<Help onClose={close} />);
    fireEvent.click(screen.getByRole("button", { name: "The sprite workshop" }));
    fireEvent.click(screen.getByRole("button", { name: "drawing guide" }));
    screen.getByRole("heading", { level: 1, name: "Draw or fix a sprite on your phone" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    screen.getByRole("heading", { level: 1, name: "The sprite workshop" });
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "stamp" } });
    screen.getByRole("button", { name: /Paint a map/ });
    fireEvent.click(screen.getByRole("button", { name: "Close help" }));
    expect(close).toHaveBeenCalledOnce();
  });
});
