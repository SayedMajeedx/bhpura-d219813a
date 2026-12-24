import { inkBounds, type InkBounds } from "@/lib/ink-bounds";
import { font } from "@/features/content-studio/engine/draw";
import { STUDIO_FONTS } from "@/features/content-studio/engine/fonts";
import type { BrandKit, Drawable } from "@/features/content-studio/engine/scene";
import { textDirection } from "@/features/content-studio/engine/text-layout";

/** How a template colours the logo. */
export type LogoTint = "auto" | "original" | "white" | "black";

export const LOGO_WHITE = "#ffffff";
export const LOGO_BLACK = "#111111";
/** The store's name at logo size 1, where there is no logo, in reference pixels. */
const NAME_SIZE = 50;

/** The colour a mark is drawn in, or null to keep the logo's own colours. */
export function logoColor(tint: LogoTint, { onPhoto, ink }: { onPhoto: boolean; ink: string }) {
  if (tint === "original") return null;
  if (tint === "white") return LOGO_WHITE;
  if (tint === "black") return LOGO_BLACK;
  return onPhoto ? LOGO_WHITE : ink;
}

function sizeOf(logo: Drawable) {
  const w =
    "naturalWidth" in logo
      ? logo.naturalWidth
      : "videoWidth" in logo
        ? logo.videoWidth
        : logo.width;
  const h =
    "naturalHeight" in logo
      ? logo.naturalHeight
      : "videoHeight" in logo
        ? logo.videoHeight
        : logo.height;
  return { w: w || 1, h: h || 1 };
}

/** Prepared logos per source, keyed by colour and pixel size (a few sizes each). */
const prepared = new WeakMap<object, Map<string, HTMLCanvasElement>>();
const SIZES_KEPT = 8;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
  }
  return { canvas, ctx };
}

/**
 * The logo at exactly `width`×`height` pixels, in one flat `color` when given
 * (its shape kept by the alpha channel). A large logo is halved step by step
 * with high-quality smoothing on the way down: shrinking it in one step skips
 * source pixels and breaks thin strokes. Cached per logo, colour and size.
 */
export function preparedLogo(
  logo: Drawable,
  color: string | null,
  width: number,
  height: number,
): Drawable {
  const key = `${color ?? "original"}|${Math.round(width)}x${Math.round(height)}`;
  const bySize = prepared.get(logo) ?? new Map<string, HTMLCanvasElement>();
  const cached = bySize.get(key);
  if (cached) return cached;

  let source: Drawable = logo;
  let { w, h } = sizeOf(logo);
  // A vector logo is sharpest drawn straight at its final size.
  const vector =
    typeof HTMLImageElement !== "undefined" &&
    logo instanceof HTMLImageElement &&
    /\.svg(\?|#|$)|^data:image\/svg/i.test(logo.src);
  while (!vector && w / 2 >= width && h / 2 >= height) {
    const step = canvasOf(w / 2, h / 2);
    if (!step.ctx) return logo;
    step.ctx.drawImage(source, 0, 0, step.canvas.width, step.canvas.height);
    source = step.canvas;
    w = step.canvas.width;
    h = step.canvas.height;
  }
  const out = canvasOf(width, height);
  if (!out.ctx) return logo;
  out.ctx.drawImage(source, 0, 0, out.canvas.width, out.canvas.height);
  if (color) {
    out.ctx.globalCompositeOperation = "source-in";
    out.ctx.fillStyle = color;
    out.ctx.fillRect(0, 0, out.canvas.width, out.canvas.height);
  }

  if (bySize.size >= SIZES_KEPT) bySize.delete(bySize.keys().next().value as string);
  bySize.set(key, out.canvas);
  prepared.set(logo, bySize);
  return out.canvas;
}

const WHOLE: InkBounds = { x: 0, y: 0, w: 1, h: 1 };
const inks = new WeakMap<object, InkBounds>();

/**
 * Where the mark itself is inside the logo's file, which often has see-through margins round it.
 * Measured once per logo; a picture the page may not read counts as all mark.
 */
export function logoInk(logo: Drawable): InkBounds {
  const known = inks.get(logo);
  if (known) return known;
  let ink = WHOLE;
  try {
    const { w, h } = sizeOf(logo);
    const scale = Math.min(1, 800 / Math.max(w, h));
    const probe = canvasOf(w * scale, h * scale);
    if (probe.ctx) {
      const { width, height } = probe.canvas;
      probe.ctx.drawImage(logo, 0, 0, width, height);
      const data = probe.ctx.getImageData(0, 0, width, height).data;
      ink = inkBounds(data, width, height) ?? WHOLE;
    }
  } catch {
    // A logo from another site without CORS cannot be read.
  }
  inks.set(logo, ink);
  return ink;
}

/** Where a mark is asked to sit, in the canvas's pixels but for the sizes (reference pixels). */
type MarkPlace = {
  x: number;
  y: number;
  u: number;
  align: "left" | "right" | "center";
  /** The mark's height at logo size 1, in reference pixels. */
  height?: number;
  /** The widest it may be at logo size 1 (a masthead allows more). */
  maxWidth?: number;
  /** The widest it may be at any size: what is beside it, or the frame's own margins. */
  limit?: number;
  /**
   * What stays put as the mark grows. `top` (a mark at the head of a post): it grows down, so it
   * never rises to the edge. `middle`: it grows round `y` (a mark at the foot).
   */
  anchor?: "top" | "middle";
  /** The nearest a mark anchored at its top may come to the edge, in reference pixels. */
  minTop?: number;
};

export type MarkBox = {
  top: number;
  bottom: number;
  /** The mark's own middle: what stands beside it (a handle) is set on this line. */
  middle: number;
  /** How far it reaches past the room the template keeps for it: what is under it moves down by this. */
  push: number;
};

/** The mark's height (its see-through margins left out) at a logo size, and the file's drawn size. */
function markSize(
  brand: BrandKit,
  { u, align, height = 56, maxWidth = 420, limit = align === "center" ? 920 : 560 }: MarkPlace,
  scale: number,
) {
  if (!brand.logo) return { w: 0, h: NAME_SIZE * u * scale, inkH: NAME_SIZE * u * scale };
  const { w: lw, h: lh } = sizeOf(brand.logo);
  const ink = logoInk(brand.logo);
  // A very wide logo is capped in width, and its height follows (never squashed).
  const wide = lw / lh;
  const h = Math.min(
    height * u * scale,
    (maxWidth * u * scale) / wide,
    (limit * u) / (wide * ink.w),
  );
  return { w: wide * h, h, inkH: h * ink.h };
}

/**
 * Where the brand's mark sits at the merchant's logo size. At size 1 its middle is on `y`; a larger
 * mark keeps its top and grows down (`anchor`). Grown from its middle, a mark rose to the edge of
 * the post while its side stayed where it was.
 */
export function brandMarkBox(brand: BrandKit, place: MarkPlace): MarkBox {
  const { y, u, height = 56, anchor = "top", minTop = 60 } = place;
  const { inkH } = markSize(brand, place, brand.logoScale);
  const top =
    anchor === "middle"
      ? y - inkH / 2
      : Math.max(y - Math.min(inkH, markSize(brand, place, 1).inkH) / 2, minTop * u);
  const bottom = top + inkH;
  return {
    top,
    bottom,
    middle: top + inkH / 2,
    push: Math.max(0, bottom - (y + (height * u) / 2)),
  };
}

/**
 * Draws the brand's logo (or its name when there is none) where `brandMarkBox` says, starting at
 * `x` on the reading side (`align`): the mark itself stands on `x`, not its file's see-through
 * margin. Its size follows the merchant's logo size; its colour follows their tint choice, where
 * "auto" means white over a photo and the template's ink elsewhere. Returns its box, for what is
 * set beside and under it.
 */
export function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  brand: BrandKit,
  { onPhoto, ink, ...place }: MarkPlace & { onPhoto: boolean; ink: string },
): MarkBox {
  const { x, u, align } = place;
  const color = logoColor(brand.logoTint, { onPhoto, ink });
  const box = brandMarkBox(brand, place);
  ctx.save();
  if (brand.logo) {
    const { w, h } = markSize(brand, place, brand.logoScale);
    const mark = logoInk(brand.logo);
    // Prepare the logo at the pixels it will cover (the canvas may be scaled).
    const m = typeof ctx.getTransform === "function" ? ctx.getTransform() : null;
    const k = m ? Math.hypot(m.a, m.b) || 1 : 1;
    // Rounded up to 16px steps, so a logo that grows or shrinks during an
    // animation reuses a few prepared sizes instead of one per frame.
    const pixelW = Math.ceil((w * k) / 16) * 16;
    const image = preparedLogo(brand.logo, color, pixelW, (pixelW * h) / w);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    const markW = w * mark.w;
    const left = align === "right" ? x - markW : align === "center" ? x - markW / 2 : x;
    ctx.drawImage(image, left - w * mark.x, box.top - h * mark.y, w, h);
    ctx.restore();
    return box;
  }
  ctx.fillStyle = color ?? ink;
  ctx.font = font(NAME_SIZE * u * brand.logoScale, STUDIO_FONTS.displayLatin, 600, "italic");
  ctx.direction = textDirection(brand.name);
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(brand.name, x, box.middle);
  ctx.restore();
  return box;
}
