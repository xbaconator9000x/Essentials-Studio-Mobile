/**
 * TilePropertyEditor — visual grid editor for tileset tile properties.
 *
 * Matches the original RMXP editor's 6 property modes:
 * - passage:      simple ○ (passable) / ✕ (impassable) toggle
 * - passage_4dir: per-direction passability (↑↓←→ arrows)
 * - priorities:   integer 0-5, chosen first and then tapped onto tiles
 * - bush_flag:    boolean on/off
 * - counter_flag: boolean on/off
 * - terrain_tags: what the ground is, chosen the same way
 *
 * Autotile slots (IDs 0-383) are shown as one cell per slot (8 total),
 * since all 48 patterns share the same property value.
 * Regular tiles (IDs 384+) use the tileset image as a single CSS background.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { renderAutotilePattern } from "../../../services/autotileData";
import { loadImage } from "../../../services/imageLoader";
import { useGraphic } from "../../../hooks/useGraphic";
import { usePhoneLayout } from "../../../hooks/usePhoneLayout";
import { USUAL_TAGS, readTerrainTags, type TerrainTag } from "../../../services/terrainTags";

export type PropertyMode = "passage" | "passage_4dir" | "priorities" | "bush_flag" | "counter_flag" | "terrain_tags";

type ToggleMode = Exclude<PropertyMode, "priorities" | "terrain_tags">;

interface Props {
  /** Flat i16 data array from the Table */
  data: number[];
  mode: PropertyMode;
  /** Project path for building asset URLs */
  projectPath?: string;
  /** Tileset graphic file name (without extension) */
  tilesetName?: string;
  /** Autotile names array (7 slots) */
  autotileNames?: string[];
  onChange: (data: number[]) => void;
}

const COLS = 8;
const CELL_SIZE = 32;
const AUTOTILE_ID_COUNT = 384;
const AUTOTILE_SLOT_SIZE = 48;

// Passage direction bits
const DIR_DOWN  = 0x01;
const DIR_LEFT  = 0x02;
const DIR_RIGHT = 0x04;
const DIR_UP    = 0x08;

const PRIORITY_COLORS: Record<number, string> = {
  0: "#bcc0cc", 1: "#1e66f5", 2: "#40a02b",
  3: "#df8e1d", 4: "#fe640b", 5: "#d20f39",
};

const TAG_COLORS: Record<number, string> = {
  0: "#bcc0cc",  1: "#1e66f5",  2: "#40a02b",  3: "#df8e1d",
  4: "#fe640b",  5: "#d20f39",  6: "#8839ef",  7: "#179299",
  8: "#209fb5",  9: "#04a5e5", 10: "#b4befe", 11: "#40a02b",
  12: "#5c5f77", 13: "#8c8fa1", 14: "#dd7878", 15: "#eba0ac",
  16: "#7f849c", 17: "#acb0be",
};

/* ─── Overlay badges ──────────────────────────────────────────── */

/** Passage (simple): ○ passable, ✕ blocked */
function PassageBadge({ value }: { value: number }) {
  const blocked = (value & 0x0F) === 0x0F;
  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: blocked ? "rgba(243, 139, 168, 0.45)" : "rgba(166, 227, 161, 0.25)",
      color: blocked ? "var(--color-red)" : "var(--color-green)",
      fontSize: 14, fontWeight: 700,
      textShadow: "0 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.6)",
      pointerEvents: "none",
    }}>
      {blocked ? "✕" : "○"}
    </div>
  );
}

/** Passage 4-dir: shows blocked directions as arrows */
function Passage4DirBadge({ value }: { value: number }) {
  const allBlocked = (value & 0x0F) === 0x0F;
  const allOpen = (value & 0x0F) === 0;
  // Show arrows for the BLOCKED directions (bits that are set)
  const arrows: string[] = [];
  if (value & DIR_UP)    arrows.push("↑");
  if (value & DIR_DOWN)  arrows.push("↓");
  if (value & DIR_LEFT)  arrows.push("←");
  if (value & DIR_RIGHT) arrows.push("→");

  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: allBlocked ? "rgba(243, 139, 168, 0.45)" : allOpen ? "rgba(166, 227, 161, 0.25)" : "rgba(249, 226, 175, 0.35)",
      color: allBlocked ? "var(--color-red)" : allOpen ? "var(--color-green)" : "var(--color-yellow)",
      fontSize: allBlocked || allOpen ? 14 : 9,
      fontWeight: 700,
      textShadow: "0 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.6)",
      lineHeight: 1,
      pointerEvents: "none",
    }}>
      {allBlocked ? "✕" : allOpen ? "○" : arrows.join("")}
    </div>
  );
}

function PriorityBadge({ value }: { value: number }) {
  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: `${PRIORITY_COLORS[value] ?? "#bcc0cc"}55`,
      color: PRIORITY_COLORS[value] ?? "var(--color-subtext0)",
      fontSize: 14, fontWeight: 700,
      textShadow: "0 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.6)",
      pointerEvents: "none",
    }}>
      {value}
    </div>
  );
}

/** Boolean flag badge (bush / counter) */
function FlagBadge({ value, onColor }: { value: number; onColor: string }) {
  const on = value !== 0;
  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", alignItems: "center", justifyContent: "center",
      background: on ? `color-mix(in srgb, ${onColor} 33%, transparent)` : "rgba(69, 71, 90, 0.35)",
      color: on ? onColor : "var(--color-surface2)",
      fontSize: 14, fontWeight: 700,
      textShadow: "0 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.6)",
      pointerEvents: "none",
    }}>
      {on ? "●" : "·"}
    </div>
  );
}

function TagBadge({ value, name }: { value: number; name: string }) {
  return (
    <div style={{
      position: "absolute", inset: 0,
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      background: `${TAG_COLORS[value] ?? "#8839ef"}55`,
      color: TAG_COLORS[value] ?? "#8839ef",
      fontWeight: 700,
      textShadow: "0 1px 2px rgba(0,0,0,0.8), 0 0 4px rgba(0,0,0,0.6)",
      pointerEvents: "none",
    }}>
      <span style={{ fontSize: 12, lineHeight: 1 }}>{value}</span>
      {value > 0 && (
        <span style={{ maxWidth: "100%", overflow: "hidden", fontSize: 8, lineHeight: 1, marginTop: 1, whiteSpace: "nowrap" }}>
          {name}
        </span>
      )}
    </div>
  );
}

function Badge({ mode, value, tags }: { mode: PropertyMode; value: number; tags: readonly TerrainTag[] }) {
  switch (mode) {
    case "passage":      return <PassageBadge value={value} />;
    case "passage_4dir": return <Passage4DirBadge value={value} />;
    case "priorities":   return <PriorityBadge value={value} />;
    case "bush_flag":    return <FlagBadge value={value} onColor="var(--color-green)" />;
    case "counter_flag": return <FlagBadge value={value} onColor="var(--color-blue)" />;
    case "terrain_tags": return <TagBadge value={value} name={tags.find(({ id }) => id === value)?.name.split(" ")[0] ?? ""} />;
  }
}

/* ─── Value cycling helpers ───────────────────────────────────── */

const HINT_TEXT: Record<PropertyMode, string> = {
  passage:      "Tap a tile to block or open it. ○ can be walked on, ✕ cannot.",
  passage_4dir: "Tap near an edge of a tile to block or open that side.",
  priorities:   "Choose how high, then tap the tiles. Tap one again to clear it.",
  bush_flag:    "Tap tiles that hide the player's feet, such as tall grass.",
  counter_flag: "Tap tiles the player can talk across, such as shop counters.",
  terrain_tags: "Choose what the ground is, then tap the tiles. Tap one again to clear it.",
};

/** The modes where you choose what to put down. */
const HEIGHTS: readonly TerrainTag[] = [
  { id: 1, name: "1, just over the player" }, { id: 2, name: "2" }, { id: 3, name: "3" }, { id: 4, name: "4" }, { id: 5, name: "5, the highest" }, { id: 0, name: "0, under the player" },
];

/** What a tap leaves when a value has been chosen: that value, or nothing if it was there already. */
export const putDown = (chosen: number, value: number) => value === chosen ? 0 : chosen;

/** The passage bit for the side of a tile nearest a point measured from its centre. */
export function tappedSide(x: number, y: number): number {
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? DIR_LEFT : DIR_RIGHT;
  return y < 0 ? DIR_UP : DIR_DOWN;
}

/** Forward-cycle a value for left-click. The higher passage bits are the bush and counter flags, so they stay. */
export function cycleForward(mode: ToggleMode, val: number): number {
  switch (mode) {
    case "passage":      return (val & 0x0F) === 0x0F ? val & ~0x0F : val | 0x0F;
    case "passage_4dir": return (val & 0x0F) === 0x0F ? val & ~0x0F : val | 0x0F; // toggle all
    case "bush_flag":    return val ? 0 : 1;
    case "counter_flag": return val ? 0 : 1;
  }
}

/** Backward-cycle a value for right-click */
function cycleBackward(mode: ToggleMode, val: number): number {
  switch (mode) {
    case "passage":      return (val & 0x0F) === 0x0F ? val & ~0x0F : val | 0x0F;
    case "passage_4dir": {
      // Cycle individual direction bits: toggle each direction one at a time
      const cycle = [0, DIR_DOWN, DIR_LEFT, DIR_RIGHT, DIR_UP,
                     DIR_DOWN | DIR_LEFT, DIR_DOWN | DIR_RIGHT, DIR_UP | DIR_LEFT, DIR_UP | DIR_RIGHT,
                     DIR_DOWN | DIR_UP, DIR_LEFT | DIR_RIGHT, 0x0F];
      const idx = cycle.indexOf(val & 0x0F);
      return (val & ~0x0F) | cycle[(idx + 1) % cycle.length];
    }
    case "bush_flag":    return val ? 0 : 1;
    case "counter_flag": return val ? 0 : 1;
  }
}

/**
 * Hook: load autotile HTMLImageElements for direct canvas rendering.
 * Returns an array of 7 images (or null for empty/missing slots).
 * Uses loadImage (convertFileSrc) so no cross-origin issues.
 */
function useAutotileImages(projectPath?: string, autotileNames?: string[]): (HTMLImageElement | null)[] {
  const [images, setImages] = useState<(HTMLImageElement | null)[]>([]);

  useEffect(() => {
    if (!projectPath || !autotileNames) { setImages([]); return; }
    let cancelled = false;

    const promises = autotileNames.map(async (name) => {
      if (!name) return null;
      try {
        const img = await loadImage(`${projectPath}/Graphics/Autotiles/${name}.png`);
        return cancelled ? null : img;
      } catch {
        return null;
      }
    });

    Promise.all(promises).then((imgs) => {
      if (!cancelled) setImages(imgs);
    });

    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectPath, autotileNames?.join(",")]);

  return images;
}

/**
 * Renders an autotile pattern directly to a canvas element.
 * Avoids toDataURL() entirely — no CORS taint issues.
 */
function AutotileCanvas({ img, size }: { img: HTMLImageElement | null; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, 32, 32);
    if (!img) return;
    ctx.imageSmoothingEnabled = false;
    renderAutotilePattern(ctx, img, 0, 0, 0);
  }, [img]);
  return (
    <canvas
      ref={ref}
      width={32}
      height={32}
      style={{
        position: "absolute", inset: 0, width: size, height: size,
        imageRendering: "pixelated",
        pointerEvents: "none",
      }}
    />
  );
}

/* ─── Main Component ───────────────────────────────────────────── */

export function TilePropertyEditor({ data, mode, projectPath, tilesetName, autotileNames, onChange }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tags, setTags] = useState(USUAL_TAGS);
  useEffect(() => {
    if (!projectPath) return;
    let current = true;
    void readTerrainTags(projectPath).then((found) => { if (current) setTags(found); });
    return () => { current = false; };
  }, [projectPath]);
  const [brush, setBrush] = useState({ priorities: 1, terrain_tags: 2 });
  const chosen = mode === "priorities" || mode === "terrain_tags" ? brush[mode] : null;
  // A tag this game's scripts don't have may still be on a tile.
  const choices = mode === "priorities" ? HEIGHTS : tags;
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const rows = Math.ceil(data.length / COLS);
  const regularTileStartRow = Math.floor(AUTOTILE_ID_COUNT / COLS);
  const regularTileRows = Math.max(0, rows - regularTileStartRow);

  const autotileImages = useAutotileImages(projectPath, autotileNames);

  const tilesetImage = useGraphic(projectPath ?? "", projectPath && tilesetName ? `Tilesets/${tilesetName}.png` : null);
  const tilesetBgUrl = tilesetImage ? `url("${tilesetImage}")` : undefined;

  // Fill the width of a phone, so that each tile is big enough to tap.
  const phone = usePhoneLayout();
  const [cell, setCell] = useState(CELL_SIZE);
  useLayoutEffect(() => {
    const box = containerRef.current;
    if (!box || !phone) { setCell(CELL_SIZE); return; }
    const fit = () => { if (box.clientWidth) setCell(Math.max(CELL_SIZE, Math.floor(box.clientWidth / COLS))); };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [phone]);

  /** What a tap does to one tile. For directions it flips the side that was tapped. */
  const tapped = useCallback((event: React.MouseEvent, value: number) => {
    if (mode === "priorities" || mode === "terrain_tags") return putDown(brush[mode], value);
    if (mode !== "passage_4dir") return cycleForward(mode, value);
    const box = event.currentTarget.getBoundingClientRect();
    return value ^ tappedSide(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }, [mode, brush]);

  /** A right click goes back, or picks up what is already there. */
  const other = useCallback((value: number) => {
    if (mode !== "priorities" && mode !== "terrain_tags") return cycleBackward(mode, value);
    setBrush((before) => ({ ...before, [mode]: value }));
    return value;
  }, [mode]);

  /** Left-click handler for regular tiles */
  const handleClick = useCallback((event: React.MouseEvent, index: number) => {
    const copy = [...data];
    copy[index] = tapped(event, copy[index] ?? 0);
    onChange(copy);
  }, [data, tapped, onChange]);

  /** Right-click handler for regular tiles */
  const handleRightClick = useCallback((e: React.MouseEvent, index: number) => {
    e.preventDefault();
    const copy = [...data];
    copy[index] = other(copy[index] ?? 0);
    onChange(copy);
  }, [data, other, onChange]);

  /** Left-click for autotile slots — updates all 48 entries */
  const handleAutotileClick = useCallback((event: React.MouseEvent, slot: number) => {
    const copy = [...data];
    const startIdx = slot * AUTOTILE_SLOT_SIZE;
    const newVal = tapped(event, copy[startIdx] ?? 0);
    for (let i = startIdx; i < startIdx + AUTOTILE_SLOT_SIZE && i < copy.length; i++) {
      copy[i] = newVal;
    }
    onChange(copy);
  }, [data, tapped, onChange]);

  /** Right-click for autotile slots — updates all 48 entries */
  const handleAutotileRightClick = useCallback((e: React.MouseEvent, slot: number) => {
    e.preventDefault();
    const copy = [...data];
    const startIdx = slot * AUTOTILE_SLOT_SIZE;
    const newVal = other(copy[startIdx] ?? 0);
    for (let i = startIdx; i < startIdx + AUTOTILE_SLOT_SIZE && i < copy.length; i++) {
      copy[i] = newVal;
    }
    onChange(copy);
  }, [data, other, onChange]);

  if (data.length === 0) {
    return <div style={{ fontSize: 11, color: "var(--color-overlay0)", padding: 4 }}>No tile data available</div>;
  }

  const gridWidth = COLS * cell;

  return (
    <div>
      <div style={{ fontSize: phone ? 14 : 11, color: "var(--color-subtext0)", marginBottom: 6 }}>
        {HINT_TEXT[mode]}{!phone && (mode === "priorities" || mode === "terrain_tags") ? " Right-click one to pick up what it has." : ""}
      </div>
      {chosen !== null && (
        <select className="tile-brush" aria-label={mode === "priorities" ? "How high" : "What the ground is"} value={chosen}
          onChange={(event) => setBrush((before) => ({ ...before, [mode]: Number(event.target.value) }))}>
          {!choices.some(({ id }) => id === chosen) && <option value={chosen}>{chosen}</option>}
          {choices.map(({ id, name }) => <option key={id} value={id}>{mode === "terrain_tags" ? `${id} · ${name}` : name}</option>)}
        </select>
      )}
      <div
        ref={containerRef}
        style={{
          maxHeight: phone ? "70dvh" : 14 * cell + 2,
          overflowY: "auto",
          border: "1px solid var(--color-surface0)",
          borderRadius: 3,
          background: "var(--color-crust)",
        }}
      >
        {/* Autotile section — one cell per slot */}
        <div style={{
          padding: "2px 6px",
          fontSize: 12, fontWeight: 600,
          color: "var(--color-overlay0)", background: "var(--color-mantle)",
          borderBottom: "1px solid var(--color-surface0)",
          textTransform: "uppercase", letterSpacing: 0.5,
        }}>
          Autotiles
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 0 }}>
          {Array.from({ length: Math.min(8, Math.ceil(Math.min(data.length, AUTOTILE_ID_COUNT) / AUTOTILE_SLOT_SIZE)) }, (_, slot) => {
            const startIdx = slot * AUTOTILE_SLOT_SIZE;
            if (startIdx >= data.length) return null;
            const val = data[startIdx] ?? 0;
            const atName = slot === 0 ? "" : (autotileNames?.[slot - 1] ?? "");
            const atImage = slot > 0 ? (autotileImages[slot - 1] ?? null) : null;
            const isHovered = hoveredIdx === -(slot + 1);

            return (
              <div key={slot} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div
                  onClick={(event) => handleAutotileClick(event, slot)}
                  onContextMenu={(e) => handleAutotileRightClick(e, slot)}
                  onMouseEnter={() => setHoveredIdx(-(slot + 1))}
                  onMouseLeave={() => setHoveredIdx(null)}
                  style={{
                    width: cell, height: cell,
                    position: "relative", cursor: "pointer",
                    border: isHovered ? "1px solid var(--color-blue)" : "1px solid var(--color-surface0)",
                    boxSizing: "border-box",
                  }}
                >
                  <AutotileCanvas img={atImage} size={cell} />
                  <Badge mode={mode} value={val} tags={tags} />
                </div>
                <div style={{
                  fontSize: 10, color: "var(--color-subtext0)",
                  textAlign: "center", width: cell,
                  overflow: "hidden", textOverflow: "ellipsis",
                  whiteSpace: "nowrap", padding: "1px 0",
                }}>
                  {slot === 0 ? "—" : (atName || `AT${slot}`)}
                </div>
              </div>
            );
          })}
        </div>

        {/* Regular tiles section — tileset as single background */}
        {data.length > AUTOTILE_ID_COUNT && (
          <div>
            <div style={{
              padding: "3px 6px",
              fontSize: 12, fontWeight: 600,
              color: "var(--color-blue)", background: "var(--color-mantle)",
              borderBottom: "1px solid var(--color-surface0)",
              borderTop: "1px solid var(--color-surface1)",
              textTransform: "uppercase", letterSpacing: 0.5,
            }}>
              Regular Tiles {tilesetName ? `— ${tilesetName}` : ""}
            </div>
            <div style={{ display: "flex" }}>
              {/* Row number gutter */}
              {!phone && <div style={{ flexShrink: 0, width: 28 }}>
                {Array.from({ length: regularTileRows }, (_, ri) => (
                  <div key={ri} style={{
                    width: 28, height: cell,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 10, color: "var(--color-subtext0)",
                    borderRight: "1px solid var(--color-surface0)",
                  }}>
                    {regularTileStartRow + ri}
                  </div>
                ))}
              </div>}
              {/* Tile grid with tileset as single background image */}
              <div style={{
                position: "relative",
                width: gridWidth,
                height: regularTileRows * cell,
                backgroundImage: tilesetBgUrl,
                backgroundSize: `${gridWidth}px auto`,
                backgroundRepeat: "no-repeat",
                backgroundPosition: "0 0",
                imageRendering: "pixelated" as React.CSSProperties["imageRendering"],
              }}>
                {Array.from({ length: regularTileRows * COLS }, (_, ci) => {
                  const index = AUTOTILE_ID_COUNT + ci;
                  if (index >= data.length) return null;
                  const col = ci % COLS;
                  const row = Math.floor(ci / COLS);
                  const val = data[index] ?? 0;
                  const isHovered = hoveredIdx === index;
                  return (
                    <div
                      key={ci}
                      onClick={(event) => handleClick(event, index)}
                      onContextMenu={(e) => handleRightClick(e, index)}
                      onMouseEnter={() => setHoveredIdx(index)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      style={{
                        position: "absolute",
                        left: col * cell,
                        top: row * cell,
                        width: cell, height: cell,
                        cursor: "pointer",
                        border: isHovered ? "1px solid var(--color-blue)" : "1px solid rgba(49,50,68,0.5)",
                        boxSizing: "border-box",
                      }}
                    >
                      <Badge mode={mode} value={val} tags={tags} />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Status bar */}
      <div style={{ fontSize: 12, color: "var(--color-overlay0)", marginTop: 4, display: "flex", justifyContent: "space-between" }}>
        <span>{data.length} tiles ({rows} rows × {COLS} cols)</span>
        {hoveredIdx !== null && hoveredIdx < 0 && (
          <span>
            Autotile {-(hoveredIdx + 1)}
            {" = "}{data[-(hoveredIdx + 1) * AUTOTILE_SLOT_SIZE] ?? 0}
          </span>
        )}
        {hoveredIdx !== null && hoveredIdx >= AUTOTILE_ID_COUNT && (
          <span>
            ID {hoveredIdx}
            {` — Tile (${(hoveredIdx - AUTOTILE_ID_COUNT) % COLS}, ${Math.floor((hoveredIdx - AUTOTILE_ID_COUNT) / COLS)})`}
            {" = "}{data[hoveredIdx] ?? 0}
          </span>
        )}
      </div>
    </div>
  );
}
