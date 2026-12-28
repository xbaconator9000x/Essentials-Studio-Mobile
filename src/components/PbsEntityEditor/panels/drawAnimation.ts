import { SIDES, type Drawn } from "../../../services/battleAnimationPlayer";

export type Pictures = ReadonlyMap<string, HTMLImageElement>;
export const SCREEN = [512, 384] as const;
/** The part of the screen under the message box. */
const FIELD = 288;

const workshop = () => document.createElement("canvas");
/** `+FF-80+00+10`: how much is added to red, green, blue, and how grey it goes. */
const toneOf = (tone: string) => (tone.match(/[+-]\w\w/g) ?? []).map((part) => parseInt(part, 16) || 0);

/** One picture with the colour, tone and so on the game would give it. */
function painted(one: Drawn, picture: CanvasImageSource, from: [number, number, number, number], spare: HTMLCanvasElement): CanvasImageSource | null {
  const strength = parseInt(one.colour.slice(6, 8) || "00", 16) || 0, [red = 0, green = 0, blue = 0] = toneOf(one.tone);
  const toned = red || green || blue;
  if (!strength && !toned && !one.invert) return null;
  const [, , width, height] = from, context = spare.getContext("2d");
  if (!context || !width || !height) return null;
  spare.width = width;
  spare.height = height;
  context.drawImage(picture, ...from, 0, 0, width, height);
  if (one.invert) {
    context.globalCompositeOperation = "difference";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
  }
  if (toned) {
    context.globalCompositeOperation = "lighter";
    context.fillStyle = `rgb(${Math.max(0, red)} ${Math.max(0, green)} ${Math.max(0, blue)})`;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "multiply";
    context.fillStyle = `rgb(${255 + Math.min(0, red)} ${255 + Math.min(0, green)} ${255 + Math.min(0, blue)})`;
    context.fillRect(0, 0, width, height);
  }
  if (strength) {
    context.globalCompositeOperation = "source-over";
    context.globalAlpha = strength / 255;
    context.fillStyle = `#${one.colour.slice(0, 6)}`;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
  }
  context.globalCompositeOperation = "destination-in";
  context.drawImage(picture, ...from, 0, 0, width, height);
  return spare;
}

/** Someone to use the move, where the project has no sprite to show. */
function stranger(context: CanvasRenderingContext2D, back: boolean) {
  context.fillStyle = back ? "#5b6f9c" : "#9c5b6f";
  context.beginPath();
  context.ellipse(0, 24, 46, 56, 0, 0, Math.PI * 2);
  context.ellipse(0, -44, 34, 34, 0, 0, Math.PI * 2);
  context.fill();
}

/** `sides` holds the sprite on the player's side, seen from behind, then the foe. */
export function drawAnimation(context: CanvasRenderingContext2D, scene: readonly Drawn[], pictures: Pictures, sides: readonly (HTMLImageElement | null)[], userSide: number, spare: HTMLCanvasElement = workshop()): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
  context.imageSmoothingEnabled = false;
  const sky = context.createLinearGradient(0, 0, 0, FIELD);
  sky.addColorStop(0, "#a9d6e8");
  sky.addColorStop(0.45, "#dff0d8");
  sky.addColorStop(0.46, "#9bcf8f");
  sky.addColorStop(1, "#7db974");
  context.fillStyle = sky;
  context.fillRect(0, 0, ...SCREEN);
  context.fillStyle = "rgb(60 110 60 / 35%)";
  for (const [index, { feet }] of SIDES.entries()) {
    context.beginPath();
    context.ellipse(feet[0], feet[1] - (index ? 6 : 16), index ? 110 : 150, index ? 24 : 26, 0, 0, Math.PI * 2);
    context.fill();
  }
  for (const one of scene) {
    if (one.opacity <= 0 || !one.zoomX || !one.zoomY) continue;
    context.save();
    context.globalAlpha = Math.min(1, one.opacity / 255);
    context.globalCompositeOperation = one.blend === 1 ? "lighter" : one.blend === 2 ? "difference" : "source-over";
    context.translate(one.x, one.y);
    context.rotate(-one.angle * Math.PI / 180);
    context.scale(one.zoomX * (one.flip ? -1 : 1), one.zoomY);
    const side = one.battler && (one.battler === "User" ? userSide : 1 - userSide);
    const picture = side === null ? pictures.get(one.graphic) : sides[side];
    if (!picture) {
      if (side !== null) stranger(context, side === 0);
      else {
        // Something is there, even though its picture is not.
        const glow = context.createRadialGradient(0, 0, 0, 0, 0, 40), strong = parseInt(one.colour.slice(6, 8), 16) > 40;
        const colour = strong ? `#${one.colour.slice(0, 6)}` : "#ffffff";
        glow.addColorStop(0, colour);
        glow.addColorStop(1, `${colour}00`);
        context.fillStyle = glow;
        context.fillRect(-40, -40, 80, 80);
      }
      context.restore();
      continue;
    }
    const { naturalWidth: width, naturalHeight: height } = picture;
    // A picture more than twice as wide as it is high holds several, side by side.
    const whole = one.screen && width >= SCREEN[0] && height >= FIELD, sheet = side === null && !whole && width > height * 2;
    const across = sheet ? height : width, frames = Math.max(1, Math.floor(width / across));
    const from: [number, number, number, number] = [sheet ? one.frame % frames * across : 0, 0, across, height];
    const left = whole ? 0 : -across / 2;
    // Sprites are measured from their middle here, and stand on the ground whatever their height.
    const top = whole ? 0 : side !== null ? 96 - height : /\[\s*bottom\s*\]\s*$/i.test(one.graphic) ? -height : -height / 2;
    const ready = painted(one, picture, from, spare);
    if (ready) context.drawImage(ready, left, top, across, height);
    else context.drawImage(picture, ...from, left, top, across, height);
    context.restore();
  }
}
