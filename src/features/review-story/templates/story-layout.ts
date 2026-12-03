import type { Box } from "@/features/content-studio/engine/draw";
import { STUDIO_FONTS } from "@/features/content-studio/engine/fonts";
import { textDirection, wrapText } from "@/features/content-studio/engine/text-layout";
import { STORY_WIDTH, type ReviewScene } from "@/features/review-story/lib/review-story";

/**
 * Where everything sits on a review story, in story pixels (1080 x 1920): the
 * product's photo whole in its frame above, then the stars, her words as a
 * quote, her name, the facts and what she ticked; the store's line and its
 * contacts at the foot, clear of Instagram's reply bar. The quote takes the
 * largest size that leaves the photo room, and the photo the room the words
 * leave. Pure: the same scene always lays out the same.
 */

/** Her words in Arabic: the platform's display face; in English, its serif. */
export const QUOTE_FONT_AR = '"29LT Zarid Display", "Readex Pro", Tahoma, serif';
export const QUOTE_FONT_EN = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
export const BODY_FONT = STUDIO_FONTS.body;

/** Every face the story draws with, for loading before the first frame. */
export const STORY_FACES = [
  '400 64px "29LT Zarid Display"',
  '500 64px "Cormorant Garamond"',
  '400 64px "Readex Pro"',
  '500 64px "Readex Pro"',
];

export const TEXT_W = 880;
export const CENTER_X = STORY_WIDTH / 2;
/** The logo's box, under Instagram's own header. */
export const LOGO_BOX = { top: 150, h: 128, w: 420 } as const;
const TOP = 336;
const FOOT_TOP = 1530;
const FOOT_NONE = 1660;
const PHOTO_MAX_W = 820;
const PHOTO_MAX_H = 860;
const PHOTO_MIN_H = 470;

const GAP_PHOTO = 70;
const GAP_STARS = 48;
const GAP_QUOTE = 44;
const NAME_H = 60;
const GAP_NAME = 14;
const DETAIL_H = 40;
const GAP_DETAILS = 26;
export const CHIP_H = 46;

/** A width measured in a font: `measure(font)(text)`. */
export type MeasureIn = (font: string) => (text: string) => number;

export type StoryLayout = {
  photo: Box | null;
  /** The stars' centre line and their outer radius; 0 when there are none. */
  starsY: number;
  starR: number;
  quote: {
    font: string;
    size: number;
    lineH: number;
    dir: "rtl" | "ltr";
    lines: string[];
    /** The first line's centre. */
    top: number;
  } | null;
  /** The name row's centre. */
  nameY: number;
  details: { lines: string[]; top: number };
  /** The highlight chips' centre, or null. */
  chipsY: number | null;
  /** The foot: the rule, the store's line and the contacts (null when not shown). */
  ruleY: number | null;
  storeY: number | null;
  contactY: number | null;
};

/** The quote as printed, with her words between the marks of its language. */
export function quoted(comment: string): string {
  const words = comment.trim();
  if (!words) return "";
  return textDirection(words) === "rtl" ? `«${words}»` : `“${words}”`;
}

/** The facts on as few lines as fit, never a fact cut in two. */
export function factLines(facts: string[], width: number, measure: (text: string) => number) {
  const lines: string[] = [];
  for (const fact of facts) {
    const last = lines[lines.length - 1];
    const joined = last ? `${last} · ${fact}` : fact;
    if (last && measure(joined) <= width) lines[lines.length - 1] = joined;
    else lines.push(fact);
  }
  return lines;
}

const SIZES = {
  rtl: [66, 60, 54, 48, 44, 40],
  ltr: [70, 64, 58, 52, 46, 42],
} as const;
const LEADING = { rtl: 1.55, ltr: 1.28 } as const;

export function layoutStory(
  scene: Pick<
    ReviewScene,
    "media" | "rating" | "comment" | "details" | "highlights" | "storeLine" | "contact"
  >,
  measureIn: MeasureIn,
  aspect: number,
): StoryLayout {
  const hasPhoto = Boolean(scene.media);
  const words = quoted(scene.comment);
  const dir = textDirection(scene.comment || "ا");
  const foot = scene.storeLine || scene.contact;
  const bottom = foot ? FOOT_TOP : FOOT_NONE;
  const room = bottom - TOP;

  const starR = scene.rating > 0 ? (words ? 30 : 40) : 0;
  const details = factLines(scene.details, TEXT_W, measureIn(`400 26px ${BODY_FONT}`));
  const fixed =
    (starR ? starR * 2 : 0) +
    NAME_H +
    (details.length ? GAP_NAME + details.length * DETAIL_H : 0) +
    (scene.highlights.length ? GAP_DETAILS + CHIP_H : 0);

  // The quote: the largest size whose lines fit and leave the photo its room.
  let quote: StoryLayout["quote"] = null;
  let textH = fixed + (starR ? GAP_STARS : 0);
  if (words) {
    const sizes = SIZES[dir];
    const family = dir === "rtl" ? QUOTE_FONT_AR : QUOTE_FONT_EN;
    const weight = dir === "rtl" ? 400 : 500;
    for (const [index, size] of sizes.entries()) {
      const font = `${weight} ${size}px ${family}`;
      const lines = wrapText(words, TEXT_W, measureIn(font));
      const last = index === sizes.length - 1;
      const lineH = Math.round(size * LEADING[dir]);
      const height = fixed + (starR ? GAP_STARS : 0) + lines.length * lineH + GAP_QUOTE;
      const photoRoom = room - height - (hasPhoto ? GAP_PHOTO : 0);
      const fits = lines.length <= (last ? 7 : 5);
      const leavesRoom = hasPhoto ? photoRoom >= PHOTO_MIN_H : photoRoom >= 0;
      if ((fits && leavesRoom) || last) {
        quote = { font, size, lineH, dir, lines, top: 0 };
        textH = height;
        break;
      }
    }
  } else {
    textH = fixed + (starR ? GAP_QUOTE : 0);
  }

  // The photo: whole, in its own shape, as tall as the words leave it.
  let photo: Box | null = null;
  let used = textH;
  if (hasPhoto) {
    const shape = Math.min(1.25, Math.max(0.6, aspect || 0.8));
    let h = Math.min(PHOTO_MAX_H, Math.max(360, room - textH - GAP_PHOTO));
    const w = Math.min(PHOTO_MAX_W, h * shape);
    h = Math.min(h, w / shape);
    photo = { x: Math.round(CENTER_X - w / 2), y: 0, w: Math.round(w), h: Math.round(h) };
    used += photo.h + GAP_PHOTO;
  }

  // Centred in the room between the logo and the foot.
  let y = TOP + Math.max(0, (room - used) / 2);
  if (photo) {
    photo.y = Math.round(y);
    y += photo.h + GAP_PHOTO;
  }
  const starsY = starR ? y + starR : y;
  if (starR) y += starR * 2 + (quote ? GAP_STARS : GAP_QUOTE);
  if (quote) {
    quote.top = y + quote.lineH / 2;
    y += quote.lines.length * quote.lineH + GAP_QUOTE;
  }
  const nameY = y + NAME_H / 2;
  y += NAME_H;
  const detailsTop = y + GAP_NAME + DETAIL_H / 2;
  if (details.length) y += GAP_NAME + details.length * DETAIL_H;
  const chipsY = scene.highlights.length ? y + GAP_DETAILS + CHIP_H / 2 : null;

  return {
    photo,
    starsY,
    starR,
    quote,
    nameY,
    details: { lines: details, top: detailsTop },
    chipsY,
    ruleY: foot ? 1584 : null,
    storeY: scene.storeLine ? 1632 : null,
    contactY: scene.contact ? (scene.storeLine ? 1686 : 1636) : null,
  };
}
