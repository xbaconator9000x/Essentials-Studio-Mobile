export interface MapConnection {
  map1: number;
  dir1: string;
  offset1: number;
  map2: number;
  dir2: string;
  offset2: number;
  /** Line this came from, so saving can leave the rest of the file alone. */
  line?: number;
}

const EDGE: Record<string, string> = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W" };
const edge = (value: string) => EDGE[value.toUpperCase()] ?? value.toUpperCase();

export function parseConnections(text: string): MapConnection[] {
  const result: MapConnection[] = [];
  text.split(/\r?\n/).forEach((raw, line) => {
    const p = raw.replace(/^\ufeff/, "").replace(/#.*$/, "").split(",").map((part) => part.trim());
    if (p.length < 6) return;
    const [map1, offset1, map2, offset2] = [p[0], p[2], p[3], p[5]].map((part) => parseInt(part, 10));
    if (isNaN(map1) || isNaN(map2)) return;
    result.push({ map1, dir1: edge(p[1]), offset1: offset1 || 0, map2, dir2: edge(p[4]), offset2: offset2 || 0, line });
  });
  return result;
}

const write = (c: MapConnection) => [c.map1, c.dir1, c.offset1, c.map2, c.dir2, c.offset2].join(",");

/** Update the file's text. A comment above a removed connection goes with it. */
export function mergeConnections(text: string, edited: readonly MapConnection[]): string {
  const newline = text.includes("\r\n") ? "\r\n" : "\n";
  const lines: (string | null)[] = text.split(/\r?\n/);
  const kept = new Map(edited.filter((c) => c.line !== undefined).map((c) => [c.line!, c]));
  let changed = false;
  for (const old of parseConnections(text)) {
    const now = kept.get(old.line!);
    if (now && write(now) === write(old)) continue;
    changed = true;
    if (now) {
      lines[old.line!] = write(now);
      continue;
    }
    lines[old.line!] = null;
    const above = lines[old.line! - 1];
    if (above && /^#(?!-{3,})/.test(above) && old.line! > 1) lines[old.line! - 1] = null;
  }
  const added = edited.filter((c) => c.line === undefined).map(write);
  if (!changed && !added.length) return text;
  const out = lines.filter((line): line is string => line !== null);
  if (added.length) {
    while (out.length && !out[out.length - 1].trim()) out.pop();
    out.push(...added, "");
  }
  return out.join(newline);
}
