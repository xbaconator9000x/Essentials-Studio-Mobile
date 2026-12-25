/** Draws a walk test at the game's own size, one canvas pixel to one game pixel. */
import { getAutotileIndex, getAutotilePattern, getRegularTilePos, isAutotile, isRegularTile } from "../../types";
import { AUTOTILE_RECTS } from "../autotileData";
import type { MapImages, WalkProject } from "./project";
import type { Actor, EventActor, WalkMap, WalkWorld } from "./world";

const TILE = 32;

function drawTile(ctx: CanvasRenderingContext2D, images: MapImages, id: number, frame: number, left: number, top: number): boolean {
  if (isRegularTile(id)) {
    if (!images.tileset) return false;
    const { x, y } = getRegularTilePos(id);
    ctx.drawImage(images.tileset, x * TILE, y * TILE, TILE, TILE, left, top, TILE, TILE);
    return false;
  }
  if (!isAutotile(id)) return false;
  const image = images.autotiles[getAutotileIndex(id)];
  if (!image) return false;
  if (image.width < 96 || image.height < 128) {
    const side = Math.min(TILE, image.height);
    const frames = Math.max(1, Math.floor(image.width / side));
    ctx.drawImage(image, (frame % frames) * side, 0, side, side, left, top, TILE, TILE);
    return frames > 1;
  }
  const frames = Math.max(1, Math.floor(image.width / 96));
  for (let corner = 0; corner < 4; corner++) {
    const rect = AUTOTILE_RECTS[getAutotilePattern(id) * 4 + corner];
    if (rect) ctx.drawImage(image, (frame % frames) * 96 + rect.x, rect.y, rect.w, rect.h, left + (corner % 2) * 16, top + (corner >> 1) * 16, 16, 16);
  }
  return frames > 1;
}

interface Tall { order: number; draw(): void }

/** Where the camera's top left corner is, in tiles. The player sits a little above the middle, clear of the controls. */
export function camera(world: WalkWorld, width: number, height: number): { x: number; y: number } {
  return { x: world.player.drawX + 0.5 - width / TILE / 2, y: world.player.drawY + 0.5 - height / TILE * 0.42 };
}

/** Returns true if something on screen moves by itself, so it has to be drawn again. */
export function drawWalk(ctx: CanvasRenderingContext2D, world: WalkWorld, project: WalkProject, frame: number): boolean {
  const { width, height } = ctx.canvas;
  const view = camera(world, width, height);
  const left = Math.round(view.x * TILE), top = Math.round(view.y * TILE);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#101018";
  ctx.fillRect(0, 0, width, height);
  let animated = false;
  const tall: Tall[] = [];

  const drawMap = (map: WalkMap, ox: number, oy: number, events: readonly EventActor[]) => {
    const images = project.images.get(map.id);
    if (!images) return;
    const x0 = Math.max(0, Math.floor(left / TILE) - ox), x1 = Math.min(map.width, Math.ceil((left + width) / TILE) - ox);
    const y0 = Math.max(0, Math.floor(top / TILE) - oy), y1 = Math.min(map.height, Math.ceil((top + height) / TILE) - oy + 5);
    const size = map.width * map.height;
    for (let layer = 0; layer < 3; layer++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const id = map.tiles[layer * size + y * map.width + x] ?? 0;
      if (id <= 0) continue;
      const sx = (x + ox) * TILE - left, sy = (y + oy) * TILE - top;
      const priority = map.priorities[id] ?? 0;
      if (priority) tall.push({ order: (y + oy + priority + 1) * TILE + layer / 4, draw: () => { drawTile(ctx, images, id, frame, sx, sy); } });
      else if (drawTile(ctx, images, id, frame, sx, sy)) animated = true;
    }
    for (const event of events) {
      if (event.tileId > 0) {
        const id = event.tileId;
        const order = (event.drawY + oy + (map.priorities[id] ?? 0) + 1) * TILE;
        tall.push({ order, draw: () => { drawTile(ctx, images, id, frame, Math.round((event.drawX + ox) * TILE) - left, Math.round((event.drawY + oy) * TILE) - top); } });
      } else if (event.sprite) addActor(event, ox, oy, false);
    }
  };

  const addActor = (actor: Actor, ox: number, oy: number, bush: boolean) => {
    const image = project.character(actor.sprite);
    const x = Math.round((actor.drawX + ox) * TILE) - left + TILE * actor.width / 2;
    const y = Math.round((actor.drawY + oy + 1 - actor.lift) * TILE) - top;
    const w = image ? image.width / 4 : TILE, h = image ? image.height / 4 : TILE;
    tall.push({
      order: actor.onTop ? 1e9 : (actor.drawY + oy + 1) * TILE + (h > TILE ? 31 : 0),
      draw: () => {
        ctx.globalAlpha = actor.opacity / 255;
        if (image) {
          const sx = (actor.pattern % 4) * w, sy = (actor.direction / 2 - 1) * h;
          const sunk = bush ? Math.min(12, h) : 0;
          ctx.drawImage(image, sx, sy, w, h - sunk, Math.round(x - w / 2), y - h, w, h - sunk);
          if (sunk) {
            ctx.globalAlpha *= 0.5;
            ctx.drawImage(image, sx, sy + h - sunk, w, sunk, Math.round(x - w / 2), y - sunk, w, sunk);
          }
        } else drawStandIn(ctx, actor, x, y);
        ctx.globalAlpha = 1;
        if (actor.alert > 0) drawAlert(ctx, x, y - h);
      },
    });
  };

  for (const near of world.neighbours) drawMap(near.map, near.x, near.y, near.events);
  drawMap(world.map, 0, 0, world.events);
  const { player } = world;
  if (!player.hidden) addActor(player, 0, 0, !player.moving && world.onBush(player.x, player.y));
  tall.sort((a, b) => a.order - b.order).forEach((item) => item.draw());
  return animated;
}

/** For a player or person whose picture is missing. */
function drawStandIn(ctx: CanvasRenderingContext2D, actor: Actor, x: number, y: number) {
  ctx.fillStyle = "#4287f5";
  ctx.beginPath();
  ctx.arc(x, y - 16, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  const dx = actor.direction === 4 ? -6 : actor.direction === 6 ? 6 : 0, dy = actor.direction === 8 ? -6 : actor.direction === 2 ? 6 : 0;
  ctx.beginPath();
  ctx.arc(x + dx, y - 16 + dy, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawAlert(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 24, 20, 22, 6);
  ctx.fill();
  ctx.fillStyle = "#d20f39";
  ctx.fillRect(x - 2, y - 20, 4, 9);
  ctx.fillRect(x - 2, y - 9, 4, 4);
}
