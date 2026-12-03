import type { BaseScene, Drawable } from "@/features/content-studio/engine/scene";
import { REVIEW_HIGHLIGHT_LABELS, type OrderReviewAdminRow } from "@/lib/order-reviews";
import {
  contrastRatio,
  mixColours,
  readableInk,
  type StoreColours,
} from "@/features/content-studio/lib/studio-styles";
import {
  afterReceiptText,
  contactLine,
  isolate,
  reviewDateText,
  storeReviewsLine,
  storyComment,
  type ProductMediaItem,
  type StoreReviews,
} from "@/features/review-story/lib/story-facts";

export type { ProductMediaItem, StoreReviews };

/** The story's size: an Instagram story. */
export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

/** The story's three grounds: warm paper, white, and night in the store's own colour. */
export type StoryLook = "paper" | "white" | "night";
export const STORY_LOOKS: readonly StoryLook[] = ["paper", "white", "night"];

/** Everything the review story draws, already made safe to publish. */
export type ReviewScene = BaseScene & {
  look: StoryLook;
  lang: "ar" | "en";
  /** The store's colour (a #rrggbb hex), readable on the light grounds. */
  primary: string;
  brandName: string;
  logo: Drawable | null;
  /** The customer's first name, or null when the merchant hides it. */
  customer: string | null;
  /** Who wrote it, as signed under the quote: her first name, or "من عملاء بيورا". */
  byline: string;
  /** 1 to 5; 0 draws no stars (a rating that is not one). */
  rating: number;
  /** The customer's own words, or "" when she wrote none: the story never writes for her. */
  comment: string;
  /** Up to three of the things she ticked, in the story's language. */
  highlights: string[];
  /** The facts under her name: the piece, how long after it arrived, the day she wrote it. */
  details: string[];
  /** "واحد من 11 تقييمًا في بيورا · المعدل 5.0 من 5", or null. */
  storeLine: string | null;
  /** The store's Instagram and phone, in the story's language, or null. */
  contact: string | null;
};

/** A brand colour the story can use: a #rrggbb hex, or the house maroon. */
export function safeColor(value?: string | null) {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#330a0a";
}

/**
 * The deepest of the story's light grounds (the paper's foot): ink that reads
 * on it reads on every lighter one too.
 */
const DEEPEST_LIGHT_GROUND = "#cfc0b0";

/**
 * The story's colour: the store's own (the colour its storefront wears), as
 * the ink of the quote and the name on the light grounds. A colour too light
 * to read there gives way to the storefront's text colour, else is deepened
 * until it reads. Never chosen by the store's name: every store gets its own
 * colours by the same rule.
 */
export function storyColor(colours: StoreColours): string {
  const accent = colours.accent && /^#[0-9a-f]{6}$/i.test(colours.accent) ? colours.accent : null;
  const base = accent ?? "#330a0a";
  const text = colours.text && /^#[0-9a-f]{6}$/i.test(colours.text) ? colours.text : null;
  return readableInk(DEEPEST_LIGHT_GROUND, [base, text], base);
}

/** What a story is painted with, for one look. */
export type StoryPalette = {
  /** The ground at the top and at the foot. */
  ground: readonly [string, string];
  /** The quote, the name and the logo. */
  ink: string;
  /** The facts, the store's line and the contacts: quieter, still readable. */
  muted: string;
  /** The stars and the fine frame: a flat gold. */
  metal: string;
  dark: boolean;
};

const PAPER = "#f3ede6";
const LIGHT_GOLD = "#8f6f38";
const NIGHT_GOLD = "#d9b47c";

/** The story's paints for a look, from the store's colour. */
export function storyPalette(look: StoryLook, primary: string): StoryPalette {
  const ink = safeColor(primary);
  if (look === "night") {
    // The store's colour taken down to night, deep enough for paper-white words on it.
    let top = mixColours(ink, "#000000", 0.6);
    for (let amount = 0.6; contrastRatio(PAPER, top) < 9 && amount < 0.95; amount += 0.05) {
      top = mixColours(ink, "#000000", amount);
    }
    const foot = mixColours(top, "#000000", 0.45);
    return {
      ground: [top, foot],
      ink: PAPER,
      muted: readableInk(top, [mixColours(PAPER, top, 0.3)], PAPER),
      metal: NIGHT_GOLD,
      dark: true,
    };
  }
  const ground: readonly [string, string] =
    look === "paper" ? ["#f6f0e8", "#ebe1d4"] : ["#ffffff", "#f5f1eb"];
  return {
    ground,
    ink,
    muted: readableInk(ground[1], [mixColours(ink, ground[1], 0.32)], ink),
    metal: LIGHT_GOLD,
    dark: false,
  };
}

/** The first name only: a published story never shows a full name. */
export function publicFirstName(name: string) {
  return name.trim().split(/\s+/)[0] || "";
}

/** What the merchant chose to show. */
export type StoryShows = {
  name: boolean;
  piece: boolean;
  /** The day she wrote it, and how long after the order arrived. */
  when: boolean;
  highlights: boolean;
  /** The store's count of reviews and its average. */
  store: boolean;
  contact: boolean;
};

/**
 * The review's words and facts as the story shows them. Only what is safe to
 * publish gets through (her first name or none, the stars, her own words, up
 * to three things she ticked, the piece, the days, the store's real count and
 * its contacts), never the order number, her phone or the reward code; and
 * nothing she did not write: a merchant's edit counts only when it shortens
 * her words, and a review with no words is quoted as none.
 */
export function reviewStoryFields({
  review,
  comment,
  isAr,
  brandName,
  show,
  piece,
  receivedAt,
  storeReviews,
  brandPhone,
  brandInstagram,
}: {
  review: OrderReviewAdminRow;
  /** The comment as the merchant left it in the dialog. */
  comment: string;
  isAr: boolean;
  brandName: string;
  show: StoryShows;
  piece: string | null;
  /** When the order reached her (delivered, else completed), or null. */
  receivedAt: string | null;
  storeReviews: StoreReviews | null;
  brandPhone: string;
  brandInstagram: string;
}): Pick<
  ReviewScene,
  "customer" | "byline" | "rating" | "comment" | "highlights" | "details" | "storeLine" | "contact"
> {
  const firstName = show.name ? publicFirstName(review.customer_name) : "";
  const stars = Math.round(Number(review.rating));
  const details = [
    show.piece ? piece?.trim() : "",
    show.when ? afterReceiptText(receivedAt, review.reviewed_at, isAr) : "",
    show.when ? reviewDateText(review.reviewed_at, isAr) : "",
  ].filter((fact): fact is string => Boolean(fact));
  return {
    customer: firstName || null,
    byline:
      firstName ||
      (isAr ? `من عملاء ${isolate(brandName.trim())}` : `A ${brandName.trim()} customer`),
    rating: stars >= 1 && stars <= 5 ? stars : 0,
    comment: storyComment(review.comment, comment),
    highlights: show.highlights
      ? (review.highlights || [])
          .slice(0, 3)
          .map((h) => REVIEW_HIGHLIGHT_LABELS[h]?.[isAr ? "ar" : "en"] ?? h)
      : [],
    details,
    storeLine: show.store ? storeReviewsLine(storeReviews, brandName, isAr) : null,
    contact: show.contact ? contactLine(brandInstagram, brandPhone, isAr) : null,
  };
}
