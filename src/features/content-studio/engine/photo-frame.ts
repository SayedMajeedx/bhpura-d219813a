import { drawCover, type Box } from "@/features/content-studio/engine/draw";
import type { Drawable } from "@/features/content-studio/engine/scene";
import type { InkBounds } from "@/lib/ink-bounds";

/**
 * A photo saved with black bars down its sides (a phone's screenshot, a video's still) shows them
 * on a card as part of the piece. This finds the picture between them.
 */

/** Darker than this in every channel is a bar's black; a black garment's folds reach past it. */
const BLACK = 14;
/** Bars narrower than this are left: cropping would show nothing. */
const LEAST = 0.02;

/**
 * The picture inside flat black bars, as fractions of the photo; the whole of it when it has none.
 * Bars are on two facing sides at once, so a dark photo with one black edge keeps it, and never
 * take more than half of it.
 */
export function insideBars(data: Uint8ClampedArray, width: number, height: number): InkBounds {
  const black = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    return data[i] <= BLACK && data[i + 1] <= BLACK && data[i + 2] <= BLACK;
  };
  const column = (x: number) => {
    for (let y = 0; y < height; y++) if (!black(x, y)) return false;
    return true;
  };
  const row = (y: number) => {
    for (let x = 0; x < width; x++) if (!black(x, y)) return false;
    return true;
  };
  const run = (size: number, isBar: (at: number) => boolean) => {
    let start = 0;
    while (start < size && isBar(start)) start++;
    let end = 0;
    while (end < size - start && isBar(size - 1 - end)) end++;
    const both = start / size >= LEAST && end / size >= LEAST;
    // One pixel more on each side: a saved photo blurs its bar's edge.
    return both && start + end < size / 2
      ? { at: (start + 1) / size, of: (size - start - end - 2) / size }
      : { at: 0, of: 1 };
  };
  const across = run(width, column);
  const down = run(height, row);
  return { x: across.at, y: down.at, w: across.of, h: down.of };
}

const cropped = new WeakMap<object, Drawable>();

/** The photo without its black bars (itself when it has none, or cannot be read). Kept per photo. */
export function withoutBars(photo: Drawable): Drawable {
  if (typeof HTMLImageElement === "undefined" || !(photo instanceof HTMLImageElement)) return photo;
  const known = cropped.get(photo);
  if (known) return known;
  let result: Drawable = photo;
  try {
    const { naturalWidth: w, naturalHeight: h } = photo;
    const scale = Math.min(1, 240 / Math.max(w, h, 1));
    const probe = document.createElement("canvas");
    probe.width = Math.max(1, Math.round(w * scale));
    probe.height = Math.max(1, Math.round(h * scale));
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    if (ctx && w && h) {
      ctx.drawImage(photo, 0, 0, probe.width, probe.height);
      const { data } = ctx.getImageData(0, 0, probe.width, probe.height);
      const inside = insideBars(data, probe.width, probe.height);
      if (inside.w < 1 || inside.h < 1) {
        const out = document.createElement("canvas");
        // No larger than a post draws it.
        const fit = Math.min(1, 1920 / Math.max(w * inside.w, h * inside.h));
        out.width = Math.round(w * inside.w * fit);
        out.height = Math.round(h * inside.h * fit);
        const o = out.getContext("2d");
        if (o) {
          o.imageSmoothingQuality = "high";
          o.drawImage(
            photo,
            w * inside.x,
            h * inside.y,
            w * inside.w,
            h * inside.h,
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
    // A photo from another site without CORS cannot be read: it is drawn as it is.
  }
  cropped.set(photo, result);
  return result;
}

/** Draws a piece's photo to fill `box`, without its bars, framed towards the neckline. */
export function drawPiecePhoto(ctx: CanvasRenderingContext2D, photo: Drawable, box: Box, zoom = 1) {
  drawCover(ctx, withoutBars(photo), box, { zoom, focusY: 0.42 });
}
