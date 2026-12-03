import { drawCover, mediaSize, withAlpha } from "@/features/content-studio/engine/draw";
import { preparedLogo } from "@/features/content-studio/engine/brand-mark";
import type { StudioTemplate } from "@/features/content-studio/engine/scene";
import { textDirection } from "@/features/content-studio/engine/text-layout";
import { ease, mix, presence, progress, stagger } from "@/features/content-studio/engine/timeline";
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  storyPalette,
  type ReviewScene,
  type StoryPalette,
} from "@/features/review-story/lib/review-story";
import {
  BODY_FONT,
  CENTER_X,
  CHIP_H,
  LOGO_BOX,
  QUOTE_FONT_AR,
  QUOTE_FONT_EN,
  STORY_FACES,
  layoutStory,
  type MeasureIn,
  type StoryLayout,
} from "@/features/review-story/templates/story-layout";
import {
  diamond,
  goldFrame,
  star,
  storyGround,
  tick,
  trimmedLogo,
} from "@/features/review-story/templates/story-parts";

const DURATION = 8;
const STAR_GAP = 22;

/** Loads the story's faces before the first frame (a canvas does not wait for web fonts). */
export async function loadReviewStoryFonts(
  fonts: FontFaceSet | undefined = globalThis.document?.fonts,
) {
  if (!fonts) return;
  await Promise.all(STORY_FACES.map((face) => fonts.load(face).catch(() => [])));
}

/** One line of text, centred, in its own direction. */
function centred(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  ctx.direction = textDirection(text);
  ctx.textAlign = "center";
  ctx.fillText(text, x, y);
}

/** When each part arrives, from how much there is to show. */
function timings(scene: ReviewScene, layout: StoryLayout) {
  const stars = 1.1;
  const quote = scene.rating > 0 ? stars + 5 * 0.14 + 0.15 : 1.1;
  const name = quote + (layout.quote?.lines.length ?? 0) * 0.16 + 0.25;
  return { stars, quote, name, details: name + 0.2, chips: name + 0.4, foot: name + 0.75 };
}

function drawLogo(ctx: CanvasRenderingContext2D, scene: ReviewScene, palette: StoryPalette) {
  ctx.fillStyle = palette.ink;
  ctx.textBaseline = "middle";
  const centre = LOGO_BOX.top + LOGO_BOX.h / 2;
  if (scene.logo) {
    const mark = trimmedLogo(scene.logo);
    const { w: lw, h: lh } = mediaSize(mark);
    if (lw && lh) {
      const fit = Math.min(LOGO_BOX.w / lw, LOGO_BOX.h / lh);
      const w = lw * fit;
      const h = lh * fit;
      const k = scene.width / STORY_WIDTH;
      const logo = preparedLogo(mark, palette.ink, Math.round(w * k), Math.round(h * k));
      ctx.drawImage(logo, CENTER_X - w / 2, centre - h / 2, w, h);
      return;
    }
  }
  const name = scene.brandName.trim();
  ctx.font = `400 46px ${textDirection(name) === "rtl" ? QUOTE_FONT_AR : QUOTE_FONT_EN}`;
  centred(ctx, name, CENTER_X, centre);
}

function drawStars(
  ctx: CanvasRenderingContext2D,
  t: number,
  scene: ReviewScene,
  layout: StoryLayout,
  palette: StoryPalette,
  start: number,
) {
  const r = layout.starR;
  if (!r) return;
  const step = r * 2 + STAR_GAP;
  const first = CENTER_X + (scene.lang === "ar" ? 2 : -2) * step;
  for (let index = 0; index < 5; index++) {
    const pop = progress(t, stagger(start, index, 0.14), 0.45, ease.outBack);
    if (pop <= 0) continue;
    // From the reading's start: the right in Arabic.
    const x = first + (scene.lang === "ar" ? -index : index) * step;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, pop);
    ctx.translate(x, layout.starsY);
    ctx.scale(mix(0.4, 1, pop), mix(0.4, 1, pop));
    star(ctx, 0, 0, r, palette.metal, index < scene.rating);
    ctx.restore();
  }
}

function drawName(
  ctx: CanvasRenderingContext2D,
  scene: ReviewScene,
  layout: StoryLayout,
  palette: StoryPalette,
) {
  ctx.font = `500 34px ${BODY_FONT}`;
  const nameW = ctx.measureText(scene.byline).width;
  if (!scene.customer) {
    ctx.fillStyle = palette.ink;
    centred(ctx, scene.byline, CENTER_X, layout.nameY);
    return;
  }
  // Her initial in a gold ring, then her name: the ring at the reading's start.
  const ring = 30;
  const gap = 18;
  const rowW = ring * 2 + gap + nameW;
  const rtl = scene.lang === "ar";
  const ringX = rtl ? CENTER_X + rowW / 2 - ring : CENTER_X - rowW / 2 + ring;
  ctx.strokeStyle = palette.metal;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ringX, layout.nameY, ring, 0, Math.PI * 2);
  ctx.stroke();
  const initial = Array.from(scene.customer)[0] ?? "";
  ctx.fillStyle = palette.ink;
  ctx.font = `400 32px ${textDirection(initial) === "rtl" ? QUOTE_FONT_AR : QUOTE_FONT_EN}`;
  centred(ctx, initial, ringX, layout.nameY + 2);
  ctx.font = `500 34px ${BODY_FONT}`;
  ctx.direction = textDirection(scene.byline);
  ctx.textAlign = rtl ? "right" : "left";
  const nameX = rtl ? ringX - ring - gap : ringX + ring + gap;
  ctx.fillText(scene.byline, nameX, layout.nameY);
}

function drawChips(
  ctx: CanvasRenderingContext2D,
  t: number,
  scene: ReviewScene,
  layout: StoryLayout,
  palette: StoryPalette,
  start: number,
) {
  if (layout.chipsY === null) return;
  ctx.font = `500 22px ${BODY_FONT}`;
  const chips = scene.highlights.map((label) => ({
    label,
    w: 20 + 18 + 10 + ctx.measureText(label).width + 22,
  }));
  while (chips.length > 1 && chips.reduce((sum, c) => sum + c.w + 12, -12) > 920) chips.pop();
  const total = chips.reduce((sum, c) => sum + c.w + 12, -12);
  const rtl = scene.lang === "ar";
  let edge = rtl ? CENTER_X + total / 2 : CENTER_X - total / 2;
  chips.forEach(({ label, w }, index) => {
    const x = rtl ? edge - w : edge;
    edge = rtl ? edge - w - 12 : edge + w + 12;
    const p = presence(t, { start: stagger(start, index, 0.1), end: DURATION, enter: 0.5 });
    if (p <= 0) return;
    const y = layout.chipsY! - CHIP_H / 2;
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.fillStyle = withAlpha(palette.metal, palette.dark ? 0.16 : 0.12);
    ctx.beginPath();
    ctx.roundRect(x, y, w, CHIP_H, CHIP_H / 2);
    ctx.fill();
    ctx.strokeStyle = palette.metal;
    const tickX = rtl ? x + w - 20 - 9 : x + 20 + 9;
    tick(ctx, tickX, layout.chipsY!, 16);
    ctx.fillStyle = palette.ink;
    ctx.direction = textDirection(label);
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillText(label, rtl ? tickX - 9 - 10 : tickX + 9 + 10, layout.chipsY! + 1);
    ctx.restore();
  });
}

function drawFoot(
  ctx: CanvasRenderingContext2D,
  scene: ReviewScene,
  layout: StoryLayout,
  palette: StoryPalette,
) {
  if (layout.ruleY !== null) {
    ctx.fillStyle = palette.metal;
    ctx.fillRect(CENTER_X - 96, layout.ruleY - 0.75, 74, 1.5);
    ctx.fillRect(CENTER_X + 22, layout.ruleY - 0.75, 74, 1.5);
    diamond(ctx, CENTER_X, layout.ruleY, 6);
  }
  ctx.fillStyle = palette.muted;
  if (scene.storeLine && layout.storeY !== null) {
    ctx.font = `400 27px ${BODY_FONT}`;
    centred(ctx, scene.storeLine, CENTER_X, layout.storeY);
  }
  if (scene.contact && layout.contactY !== null) {
    ctx.font = `500 25px ${BODY_FONT}`;
    centred(ctx, scene.contact, CENTER_X, layout.contactY);
  }
}

function render(ctx: CanvasRenderingContext2D, t: number, scene: ReviewScene) {
  const palette = storyPalette(scene.look, scene.primary);
  const measureIn: MeasureIn = (font) => (text) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const size = scene.media ? mediaSize(scene.media) : { w: 0, h: 0 };
  const layout = layoutStory(scene, measureIn, size.h ? size.w / size.h : 0.8);
  const at = timings(scene, layout);
  const whole = presence(t, { start: 0, end: DURATION, enter: 0.5 });
  const shown = (start: number) =>
    presence(t, { start, end: DURATION, enter: 0.6 }) * Math.min(1, whole * 2);

  ctx.save();
  // Everything is laid out in story pixels, then scaled to the output.
  ctx.scale(scene.width / STORY_WIDTH, scene.height / STORY_HEIGHT);
  ctx.fillStyle = palette.ground[0];
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  const ground = storyGround(palette);
  if (ground) ctx.drawImage(ground, 0, 0, STORY_WIDTH, STORY_HEIGHT);
  ctx.textBaseline = "middle";

  ctx.save();
  ctx.globalAlpha = shown(0.1);
  drawLogo(ctx, scene, palette);
  ctx.restore();

  // The piece, whole, settling slowly into its frame.
  if (layout.photo && scene.media) {
    const box = layout.photo;
    const arrive = progress(t, 0.25, 0.9, ease.outCubic) * whole;
    ctx.save();
    ctx.globalAlpha = arrive;
    ctx.translate(0, (1 - arrive) * 28);
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
    const zoom = mix(1.06, 1, progress(t, 0, DURATION, ease.outCubic));
    drawCover(ctx, scene.media, box, { zoom });
    ctx.restore();
    goldFrame(ctx, box, palette.metal, shown(0.6));
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = whole;
  drawStars(ctx, t, scene, layout, palette, at.stars);
  ctx.restore();

  // Her words, line by line.
  if (layout.quote) {
    const quote = layout.quote;
    ctx.save();
    ctx.font = quote.font;
    ctx.fillStyle = palette.ink;
    quote.lines.forEach((line, index) => {
      const p = shown(stagger(at.quote, index, 0.16));
      if (p <= 0) return;
      ctx.globalAlpha = p;
      ctx.direction = quote.dir;
      ctx.textAlign = "center";
      ctx.fillText(line, CENTER_X, quote.top + index * quote.lineH + (1 - p) * 16);
    });
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = shown(at.name);
  drawName(ctx, scene, layout, palette);
  ctx.restore();

  if (layout.details.lines.length) {
    ctx.save();
    ctx.globalAlpha = shown(at.details);
    ctx.fillStyle = palette.muted;
    ctx.font = `400 26px ${BODY_FONT}`;
    layout.details.lines.forEach((line, index) => {
      centred(ctx, line, CENTER_X, layout.details.top + index * 40);
    });
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = whole;
  drawChips(ctx, t, scene, layout, palette, at.chips);
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = shown(at.foot);
  drawFoot(ctx, scene, layout, palette);
  ctx.restore();
  ctx.restore();
}

/**
 * The customer review story: the piece whole in a fine gold frame, the stars
 * filling one by one, her own words large as a quote, signed with her first
 * name, and under it what makes it believable: the piece, how long after it
 * arrived she wrote it, the day, and where it stands among the store's reviews.
 */
export const reviewStory: StudioTemplate<ReviewScene> = {
  id: "review-story",
  name: { en: "Review story", ar: "ستوري التقييم" },
  goal: { en: "Customer review", ar: "تقييم عميل" },
  duration: DURATION,
  posterTime: 6.5,
  render,
};
