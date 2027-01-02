import { GUIDES } from "./guides";
import { REFERENCE } from "./reference";

export interface Page {
  id: string;
  title: string;
  /** About how long it takes to do. */
  minutes?: number;
  /** Blank lines part paragraphs. Lines can start with "## ", "- " or "1. ".
   * `![what it shows](guide-name)` is a screenshot from ./shots. */
  text: string;
}
export const SECTIONS: readonly { title: string; pages: readonly Page[] }[] = [
  ...GUIDES,
  { title: "Manual", pages: REFERENCE },
];
export const PAGES: readonly Page[] = SECTIONS.flatMap(({ pages }) => pages);

export type Piece = { kind: "text" | "strong" | "code"; text: string } | { kind: "link"; text: string; to: string };
export type Block = { kind: "shot"; name: string; about: string } | { kind: "heading" | "paragraph"; pieces: Piece[] } | { kind: "list" | "steps"; items: Piece[][] };

/** `#name` links to another page here. */
export function readPieces(line: string): Piece[] {
  return line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((part): Piece => {
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) return { kind: "link", text: link[1], to: link[2] };
    if (part.startsWith("**")) return { kind: "strong", text: part.slice(2, -2) };
    if (part.startsWith("`")) return { kind: "code", text: part.slice(1, -1) };
    return { kind: "text", text: part };
  });
}

export function readBlocks(text: string): Block[] {
  return text.trim().split(/\n\s*\n/).flatMap((chunk): Block[] => {
    const lines = chunk.split("\n");
    if (lines[0].startsWith("## ")) return [{ kind: "heading", pieces: readPieces(lines[0].slice(3)) }, ...(lines.length > 1 ? readBlocks(lines.slice(1).join("\n")) : [])];
    const shot = chunk.match(/^!\[([^\]]+)\]\(([\w-]+)\)$/);
    if (shot) return [{ kind: "shot", about: shot[1], name: shot[2] }];
    if (lines.every((line) => line.startsWith("- "))) return [{ kind: "list", items: lines.map((line) => readPieces(line.slice(2))) }];
    if (lines.every((line) => /^\d+\. /.test(line))) return [{ kind: "steps", items: lines.map((line) => readPieces(line.replace(/^\d+\. /, ""))) }];
    return [{ kind: "paragraph", pieces: readPieces(lines.join(" ")) }];
  });
}

const plain = (text: string) => text.replace(/^!\[[^\]]*\]\([^)]*\)$/gm, "").replace(/\]\([^)]+\)|[*`[]|^## /gm, "").replace(/\s+/g, " ").trim();
/** Pages with every word, best first: the title counts for most. */
export function findPages(query: string): { page: Page; snippet: string }[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return PAGES.map((page) => {
    const title = page.title.toLowerCase(), text = plain(page.text), low = text.toLowerCase();
    if (!words.every((word) => title.includes(word) || low.includes(word))) return null;
    const score = words.reduce((sum, word) => sum + (title.includes(word) ? 20 : 0) + Math.min(9, low.split(word).length - 1), 0);
    const first = Math.max(0, low.indexOf(words[0])), from = first < 40 ? 0 : low.indexOf(" ", first - 40) + 1;
    return { page, score, snippet: `${from ? "…" : ""}${text.slice(from, from + 120).trim()}…` };
  }).filter((one) => one !== null).sort((a, b) => b.score - a.score);
}

/** A short mark of what the pages say, to tell whether the PDF was made from the same words. */
export function manualStamp(): string {
  let hash = 2166136261;
  for (const letter of PAGES.map(({ id, title, text }) => `${id}\n${title}\n${text}`).join("\n")) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16777619) >>> 0;
  return `guide-${hash.toString(16).padStart(8, "0")}`;
}
