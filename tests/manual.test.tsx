// @vitest-environment jsdom
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Help } from "../src/components/Help/Help";
import { GUIDES as FLOWS } from "../scripts/manual-guides.mjs";
import { shotOf } from "../src/manual/shots";
import { findPages, PAGES, readBlocks, SECTIONS, type Block, type Piece } from "../src/manual/pages";

afterEach(cleanup);
const COPY = "docs/MANUAL.md";
const pieces = (block: Block): Piece[] => block.kind === "shot" ? [] : "items" in block ? block.items.flat() : block.pieces;
const everything = PAGES.flatMap((page) => readBlocks(page.text).flatMap(pieces).map((piece) => ({ page: page.id, piece })));

/** The same pages as one file, to read on GitHub. Run with UPDATE_MANUAL=1 after changing them. */
function markdown(): string {
  const contents = SECTIONS.map(({ title, pages }) => `**${title}**\n\n${pages.map((page) => `- [${page.title}](#${page.id})`).join("\n")}`);
  const pagesOf = SECTIONS.map(({ title, pages }) => `# ${title}\n\n${pages.map((page) => `<a id="${page.id}"></a>\n\n## ${page.title}\n\n${page.text.trim().replace(/^## /gm, "### ").replace(/^!\[([^\]]+)\]\(([\w-]+)\)$/gm, (_, about, name) => `<img src="../src/manual/shots/${name}.webp" alt="${about}" width="300">\n\n*${about}. Taken in v${shotOf(name)?.version}.*`)}`).join("\n\n")}`);
  return `# Essentials Studio Mobile manual\n\nThis is the same manual that's in the app under Help, where it works offline. It's written for the phone layout.\n\n${contents.join("\n\n")}\n\n${pagesOf.join("\n\n")}\n`;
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
    if (process.env.UPDATE_MANUAL) writeFileSync(COPY, markdown());
    expect(existsSync(COPY) && readFileSync(COPY, "utf8") === markdown(), "Run UPDATE_MANUAL=1 npx vitest run tests/manual.test.tsx").toBe(true);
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
