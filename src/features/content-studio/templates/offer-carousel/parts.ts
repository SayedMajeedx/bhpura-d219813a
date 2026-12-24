import { font, roundedRect, type Box } from "@/features/content-studio/engine/draw";
import { drawBrandMark } from "@/features/content-studio/engine/brand-mark";
import { displayFont, STUDIO_FONTS } from "@/features/content-studio/engine/fonts";
import type { DeckNumber, DeckPiece, OfferDeck } from "@/features/content-studio/engine/offer-deck";
import { drawPiecePhoto } from "@/features/content-studio/engine/photo-frame";
import type { SceneData } from "@/features/content-studio/engine/scene";
import { fitText, textDirection } from "@/features/content-studio/engine/text-layout";
import { ease, mix, progress } from "@/features/content-studio/engine/timeline";
import { mixColours } from "@/features/content-studio/lib/studio-styles";

/** The colours one slide is drawn in. */
export type Paint = { ground: string; ink: string; soft: string; line: string };

/** What a slide draws with: the canvas, the page, the store, and how far in the slide is. */
export type Stage = {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  u: number;
  rtl: boolean;
  scene: SceneData;
  deck: OfferDeck;
  /** Seconds since the slide began to arrive. */
  at: number;
  /** The style as chosen, and turned round (its ink as the ground) for the slides that shout. */
  base: Paint;
  bold: Paint;
  page: { index: number; total: number };
};

/** The space a slide's own content has between the logo and the store's line. */
export type Area = { top: number; bottom: number };

const paint = (ground: string, ink: string): Paint => ({
  ground,
  ink,
  soft: mixColours(ink, ground, 0.28),
  line: mixColours(ink, ground, 0.78),
});

export function paints(scene: SceneData): { base: Paint; bold: Paint } {
  const { ground, ink } = scene.brand.palette;
  return { base: paint(ground, ink), bold: paint(ink, ground) };
}

export const WHITE: Paint = {
  ground: "#000000",
  ink: "#ffffff",
  soft: "rgba(255,255,255,0.82)",
  line: "rgba(255,255,255,0.32)",
};

/** The side of the page reading starts from, `inset` in; and the far one. */
export const startX = ({ rtl, W }: Stage, inset: number) => (rtl ? W - inset : inset);
export const endX = ({ rtl, W }: Stage, inset: number) => (rtl ? inset : W - inset);

/** How far an element that arrives `after` seconds in has come (0 to 1). */
export const arrive = (stage: Stage, after: number, over = 0.7) =>
  progress(stage.at, after, over, ease.outExpo);

export type Side = "start" | "center" | "end";

/** Which way a canvas aligns text for a side of the page. */
export function alignOf(stage: Stage, side: Side): "left" | "right" | "center" {
  if (side === "center") return "center";
  return (side === "start") === stage.rtl ? "right" : "left";
}

type TextStyle = {
  x: number;
  y: number;
  size: number;
  color: string;
  weight?: number;
  /** A headline's face, or the clear one everything else is set in. */
  face?: "display" | "body";
  side?: Side;
  alpha?: number;
  baseline?: CanvasTextBaseline;
};

const familyOf = (stage: Stage, text: string, face: "display" | "body") =>
  face === "body"
    ? STUDIO_FONTS.body
    : displayFont(textDirection(text) === "rtl" ? "ar" : "en", stage.scene.brand.displayFamilies);

/** Sets the font for `text` and gives a way to measure at a size (in reference pixels). */
export function measureAt(
  stage: Stage,
  text: string,
  { weight = 500, face = "body" as "display" | "body" } = {},
) {
  const family = familyOf(stage, text, face);
  return (size: number) => {
    stage.ctx.font = font(size * stage.u, family, weight);
    return (line: string) => stage.ctx.measureText(line).width;
  };
}

/** One line of text, in its own direction. */
export function drawText(stage: Stage, text: string, style: TextStyle) {
  const { ctx, u } = stage;
  const { x, y, size, color, weight = 500, face = "body", side = "center", alpha = 1 } = style;
  if (!text || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.font = font(size * u, familyOf(stage, text, face), weight);
  ctx.direction = textDirection(text);
  ctx.textAlign = alignOf(stage, side);
  ctx.textBaseline = style.baseline ?? "top";
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Text fitted into lines of `maxWidth`; `height` is what they take. */
export function fitLines(
  stage: Stage,
  text: string,
  {
    maxWidth,
    maxLines,
    min,
    max,
    weight = 600,
    face = "display" as "display" | "body",
    leading = 1.22,
  }: {
    maxWidth: number;
    maxLines: number;
    min: number;
    max: number;
    weight?: number;
    face?: "display" | "body";
    leading?: number;
  },
) {
  if (!text) return { lines: [] as string[], size: min, height: 0, weight, face, leading };
  const fit = fitText(
    text,
    { maxWidth, maxLines, min, max },
    measureAt(stage, text, { weight, face }),
  );
  const lines = fit.lines.slice(0, maxLines);
  return {
    lines,
    size: fit.size,
    height: lines.length * fit.size * leading * stage.u,
    weight,
    face,
    leading,
  };
}

export function drawFitted(
  stage: Stage,
  fit: ReturnType<typeof fitLines>,
  {
    x,
    y,
    color,
    side = "center",
    alpha = 1,
  }: { x: number; y: number; color: string; side?: Side; alpha?: number },
) {
  fit.lines.forEach((line, index) =>
    drawText(stage, line, {
      x,
      y: y + index * fit.size * fit.leading * stage.u,
      size: fit.size,
      weight: fit.weight,
      face: fit.face,
      color,
      side,
      alpha,
    }),
  );
}

type Run = { text: string; size: number; weight: number; color: string; strike?: boolean };

/**
 * Pieces of one line in reading order on one baseline, each in its own direction, so a price never
 * reorders into the word beside it. Shrunk together when wider than `maxWidth`. Returns its width.
 */
export function drawRow(
  stage: Stage,
  runs: readonly Run[],
  {
    x,
    y,
    side = "center",
    gap = 14,
    maxWidth = Infinity,
    alpha = 1,
  }: { x: number; y: number; side?: Side; gap?: number; maxWidth?: number; alpha?: number },
): number {
  const { ctx, u, rtl } = stage;
  const shown = runs.filter((run) => run.text);
  if (shown.length === 0 || alpha <= 0) return 0;
  const set = (run: Run, k: number) => {
    ctx.font = font(run.size * k * u, STUDIO_FONTS.body, run.weight);
  };
  const measure = (k: number) => {
    const widths = shown.map((run) => {
      set(run, k);
      return ctx.measureText(run.text).width;
    });
    const total = widths.reduce((sum, w) => sum + w, 0) + gap * k * u * (shown.length - 1);
    return { widths, total };
  };
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const natural = measure(1).total;
  const k = natural > maxWidth ? maxWidth / natural : 1;
  const { widths, total } = measure(k);
  const align = alignOf(stage, side);
  let left = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
  const order = shown.map((_, index) => index);
  if (rtl) order.reverse();
  for (const index of order) {
    const run = shown[index];
    set(run, k);
    ctx.fillStyle = run.color;
    ctx.direction = textDirection(run.text);
    ctx.fillText(run.text, left, y);
    if (run.strike) {
      const thick = Math.max(2 * u, run.size * k * 0.07 * u);
      ctx.fillRect(left - 3 * u, y - run.size * k * 0.36 * u, widths[index] + 6 * u, thick);
    }
    left += widths[index] + gap * k * u;
  }
  ctx.restore();
  return total;
}

/** What the piece was, struck through, then what it is now and the currency. `size` is the price's. */
export function drawPrice(
  stage: Stage,
  piece: DeckPiece,
  at: { x: number; y: number; size: number; side?: Side; maxWidth?: number; alpha?: number },
  colors: Paint,
): number {
  if (!piece.now) return 0;
  return drawRow(
    stage,
    [
      {
        text: piece.was ?? "",
        size: at.size * 0.52,
        weight: 500,
        color: colors.soft,
        strike: true,
      },
      { text: piece.from ?? "", size: at.size * 0.42, weight: 500, color: colors.ink },
      { text: piece.now, size: at.size, weight: 700, color: colors.ink },
      { text: stage.deck.currency, size: at.size * 0.42, weight: 500, color: colors.ink },
    ],
    { ...at, gap: at.size * 0.2 },
  );
}

/** The saving on a disc: the number, and "off" under it. */
export function drawDisc(
  stage: Stage,
  percent: string | null,
  { x, y, r, alpha = 1 }: { x: number; y: number; r: number; alpha?: number },
  colors: Paint,
) {
  if (!percent || alpha <= 0) return;
  const { ctx, u, deck } = stage;
  const grow = progress(stage.at, 0.45, 0.55, ease.outBack);
  if (grow <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.scale(grow, grow);
  ctx.beginPath();
  ctx.arc(0, 0, r * u, 0, Math.PI * 2);
  ctx.fillStyle = colors.ground;
  ctx.fill();
  drawText(stage, percent, {
    x: 0,
    y: -r * 0.17 * u,
    size: r * 0.52,
    weight: 700,
    color: colors.ink,
    baseline: "middle",
  });
  drawText(stage, deck.words.off, {
    x: 0,
    y: r * 0.38 * u,
    size: r * 0.34,
    weight: 400,
    color: colors.ink,
    baseline: "middle",
  });
  ctx.restore();
}

/** A few words on a pill ("آخر قطعة"), its edge at `x` on that side of the page. */
export function drawPill(
  stage: Stage,
  text: string | null,
  {
    x,
    y,
    size,
    side = "center",
    alpha = 1,
  }: { x: number; y: number; size: number; side?: Side; alpha?: number },
  colors: Paint,
) {
  if (!text || alpha <= 0) return;
  const { ctx, u } = stage;
  const w = measureAt(stage, text, { weight: 600 })(size)(text) + size * 1.5 * u;
  const h = size * 2 * u;
  const align = alignOf(stage, side);
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundedRect(ctx, { x: left, y: y - h / 2, w, h }, h / 2);
  ctx.fillStyle = colors.ground;
  ctx.fill();
  ctx.restore();
  drawText(stage, text, {
    x: left + w / 2,
    y: y + size * 0.04 * u,
    size,
    weight: 600,
    color: colors.ink,
    baseline: "middle",
    alpha,
  });
}

/** A piece's photo in a box with rounded corners, settling as the slide arrives. */
export function drawPhoto(
  stage: Stage,
  piece: DeckPiece | undefined,
  box: Box,
  { radius = 0, after = 0 }: { radius?: number; after?: number } = {},
) {
  const { ctx, u, base, at } = stage;
  ctx.save();
  if (radius > 0) roundedRect(ctx, box, radius * u);
  else {
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
  }
  ctx.clip();
  // Under a photo still loading, or a piece with none, a quiet shade of the page.
  ctx.fillStyle = mixColours(base.ground, base.ink, 0.12);
  ctx.fillRect(box.x, box.y, box.w, box.h);
  if (piece?.media) {
    const settle = progress(at, after, 2.2, ease.outCubic);
    drawPiecePhoto(ctx, piece.media, box, mix(1.06, 1, settle));
  }
  ctx.restore();
}

const HEAD = { story: 0.098, portrait: 0.08, square: 0.09 } as const;
const FOOT = { story: 0.848, portrait: 0.953, square: 0.947 } as const;

/** The height the logo and the slide's number stand at. */
export const headY = ({ scene, H }: Stage) => HEAD[scene.format] * H;

/** The height of the line the store's contact is on. */
export const footY = ({ scene, H }: Stage) => FOOT[scene.format] * H;

/** The store's phone and handle on one line, each kept in its own order. */
export function drawContact(
  stage: Stage,
  colors: Paint,
  at: { x: number; y: number; size?: number; side?: Side; maxWidth?: number },
) {
  const { brand } = stage.scene;
  const size = at.size ?? 28;
  const line = [brand.contact, brand.contact && brand.handle ? "·" : null, brand.handle];
  drawRow(
    stage,
    line
      .filter((text): text is string => Boolean(text))
      .map((text, index) => ({
        text,
        size,
        weight: index === 0 ? 600 : 400,
        color: colors.ink,
      })),
    { ...at, y: at.y + size * 0.35 * stage.u, gap: size * 0.7 },
  );
}

/**
 * What every slide carries: the logo in the middle at the head, the slide's place in the post at
 * the reading end, and the store's phone and handle at the foot (a slide is shared without the
 * rest). Returns the space between them.
 */
export function drawChrome(
  stage: Stage,
  colors: Paint,
  { onPhoto = false, rule = true }: { onPhoto?: boolean; rule?: boolean } = {},
): Area {
  const { ctx, W, u, scene, page } = stage;
  const markY = headY(stage);
  const mark = drawBrandMark(ctx, scene.brand, {
    x: W / 2,
    y: markY,
    u,
    align: "center",
    height: 116,
    maxWidth: 460,
    limit: 660,
    minTop: 50,
    onPhoto,
    ink: colors.ink,
  });
  if (page.total > 1) {
    drawText(stage, `${page.index + 1}/${page.total}`, {
      x: endX(stage, 64 * u),
      y: markY,
      size: 26,
      color: colors.soft,
      side: "end",
      baseline: "middle",
    });
  }
  const foot = footY(stage);
  if (rule) {
    ctx.fillStyle = colors.line;
    ctx.fillRect(0, foot - 46 * u, W, Math.max(1, 1.5 * u));
  }
  drawContact(stage, colors, { x: W / 2, y: foot, maxWidth: W - 128 * u });
  return { top: mark.bottom + 32 * u, bottom: foot - (rule ? 76 : 56) * u };
}

export function fillGround({ ctx, W, H }: Stage, colors: Paint) {
  ctx.fillStyle = colors.ground;
  ctx.fillRect(0, 0, W, H);
}

/** The number's height on the page at a size: its digits, not its line. */
export const NUMBER_CAP = 0.72;

/**
 * The offer as a large number on a baseline at `y`, its unit beside it. The size gives way until it
 * fits `maxWidth`. Returns the size it took.
 */
export function drawNumber(
  stage: Stage,
  number: DeckNumber,
  at: { x: number; y: number; size: number; maxWidth: number; side?: Side; alpha?: number },
  colors: Paint,
) {
  drawRow(
    stage,
    [
      { text: number.value, size: at.size, weight: 600, color: colors.ink },
      { text: number.unit, size: at.size * 0.26, weight: 500, color: colors.ink },
    ],
    { ...at, gap: at.size * 0.1 },
  );
}

/** A piece's kind, small, over its name. Returns the height the two take. */
export function drawName(
  stage: Stage,
  piece: DeckPiece,
  at: {
    x: number;
    y: number;
    size: number;
    maxWidth: number;
    side: Side;
    lines?: number;
    alpha?: number;
  },
  colors: Paint,
): number {
  const { u } = stage;
  const small = Math.max(22, at.size * 0.42);
  let y = at.y;
  if (piece.kind) {
    drawText(stage, piece.kind, {
      ...at,
      y,
      size: small,
      weight: 400,
      color: colors.soft,
    });
    // Room for a name written with its marks ("غُصن").
    y += small * 1.62 * u;
  }
  const fit = fitLines(stage, piece.name, {
    maxWidth: at.maxWidth,
    maxLines: at.lines ?? 1,
    min: Math.max(22, at.size * 0.42),
    max: at.size,
  });
  drawFitted(stage, fit, { x: at.x, y, color: colors.ink, side: at.side, alpha: at.alpha });
  return y - at.y + fit.height;
}
