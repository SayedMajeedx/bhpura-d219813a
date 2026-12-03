import { mediaSize, withAlpha, type Box } from "@/features/content-studio/engine/draw";
import type { Drawable } from "@/features/content-studio/engine/scene";
import { inkBounds } from "@/features/gift-card-design/lib/canvas";
import { mixColours } from "@/features/content-studio/lib/studio-styles";
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  type StoryPalette,
} from "@/features/review-story/lib/review-story";

/**
 * The review story's drawn pieces: its ground with a fine grain, the photo's
 * gold double frame, the stars, the ticks and the small diamonds. Plain
 * shapes, so they are as sharp at 1080 pixels as in the preview.
 */

/** A seeded random, so the grain is the same on every frame and every export. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let grainTile: HTMLCanvasElement | null | undefined;

/** A small tile of soft noise, made once. */
function grain(): HTMLCanvasElement | null {
  if (grainTile !== undefined) return grainTile;
  grainTile = null;
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 240;
  tile.height = 240;
  const ctx = tile.getContext("2d");
  const image = ctx?.createImageData?.(240, 240);
  if (!ctx || !image?.data) return null;
  const random = seeded(7);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.round(random() * 255);
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  grainTile = tile;
  return tile;
}

const grounds = new Map<string, HTMLCanvasElement>();

/**
 * The story's ground for a palette: its colour falling softly to the foot, a
 * glow behind the photo and a paper grain, painted once and stamped on every
 * frame (gradients are slow to paint).
 */
export function storyGround(palette: StoryPalette): HTMLCanvasElement | null {
  const key = `${palette.ground.join()}:${palette.dark}`;
  const cached = grounds.get(key);
  if (cached) return cached;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const [top, foot] = palette.ground;
  const fall = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
  fall.addColorStop(0, top);
  fall.addColorStop(0.55, mixColours(top, foot, 0.4));
  fall.addColorStop(1, foot);
  ctx.fillStyle = fall;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const glow = ctx.createRadialGradient(540, 760, 40, 540, 760, 900);
  glow.addColorStop(0, palette.dark ? withAlpha(palette.metal, 0.1) : "rgba(255, 255, 255, 0.55)");
  glow.addColorStop(1, palette.dark ? withAlpha(palette.metal, 0) : "rgba(255, 255, 255, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const tile = grain();
  const pattern = tile ? ctx.createPattern?.(tile, "repeat") : null;
  if (pattern) {
    ctx.save();
    ctx.globalAlpha = palette.dark ? 0.06 : 0.07;
    ctx.globalCompositeOperation = palette.dark ? "screen" : "multiply";
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
    ctx.restore();
  }
  if (grounds.size > 8) grounds.clear();
  grounds.set(key, canvas);
  return canvas;
}

/** A small diamond, as the gold frames of the store's cards end in. */
export function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

/** The photo's frame: two gold hairlines round it, a diamond at each outer corner. */
export function goldFrame(ctx: CanvasRenderingContext2D, box: Box, metal: string, alpha: number) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = metal;
  ctx.fillStyle = metal;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x - 20, box.y - 20, box.w + 40, box.h + 40);
  ctx.save();
  ctx.lineWidth = 1;
  ctx.globalAlpha *= 0.6;
  ctx.strokeRect(box.x - 10, box.y - 10, box.w + 20, box.h + 20);
  ctx.restore();
  for (const [x, y] of [
    [box.x - 20, box.y - 20],
    [box.x + box.w + 20, box.y - 20],
    [box.x - 20, box.y + box.h + 20],
    [box.x + box.w + 20, box.y + box.h + 20],
  ]) {
    diamond(ctx, x, y, 7);
  }
  ctx.restore();
}

/** A five-pointed star, filled for a star given and outlined for one not given. */
export function star(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  metal: string,
  filled: boolean,
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.45;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + radius * Math.cos(angle);
    const y = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = metal;
    ctx.fill();
  } else {
    ctx.strokeStyle = metal;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** A small tick, for the things she ticked. */
export function tick(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.5, cy);
  ctx.lineTo(cx - size * 0.12, cy + size * 0.38);
  ctx.lineTo(cx + size * 0.55, cy - size * 0.4);
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
}

const trimmed = new WeakMap<object, Drawable>();

/**
 * The logo cut to its own mark: a logo file often has wide see-through
 * margins, which made the mark look small in its box. Measured once per logo;
 * a picture the page may not read is drawn whole.
 */
export function trimmedLogo(logo: Drawable): Drawable {
  const cached = trimmed.get(logo);
  if (cached) return cached;
  let result: Drawable = logo;
  try {
    const { w, h } = mediaSize(logo);
    const scale = Math.min(1, 800 / Math.max(w, h, 1));
    const rw = Math.max(1, Math.round(w * scale));
    const rh = Math.max(1, Math.round(h * scale));
    const probe = typeof document !== "undefined" ? document.createElement("canvas") : null;
    const ctx = probe?.getContext("2d");
    if (probe && ctx && w && h) {
      probe.width = rw;
      probe.height = rh;
      ctx.drawImage(logo, 0, 0, rw, rh);
      const data = ctx.getImageData?.(0, 0, rw, rh)?.data;
      const crop = data ? inkBounds(data, rw, rh) : null;
      if (crop && (crop.w < 0.98 || crop.h < 0.98)) {
        // Cut from the logo at up to twice the story's largest size, for a sharp mark.
        const k = Math.min(4, 1200 / Math.max(crop.w * w, crop.h * h, 1)) || 1;
        const out = document.createElement("canvas");
        out.width = Math.max(1, Math.round(crop.w * w * k));
        out.height = Math.max(1, Math.round(crop.h * h * k));
        const octx = out.getContext("2d");
        if (octx) {
          octx.imageSmoothingQuality = "high";
          octx.drawImage(
            logo,
            crop.x * w,
            crop.y * h,
            crop.w * w,
            crop.h * h,
            0,
            0,
            out.width,
            out.height,
          );
          result = out;
        }
      }
    }
  } catch {
    // A logo from another site without CORS cannot be read: it is drawn whole.
    result = logo;
  }
  trimmed.set(logo, result);
  return result;
}
