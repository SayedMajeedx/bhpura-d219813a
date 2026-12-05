import { arNoun, arNounOblique, countOf } from "@/lib/arabic-count";
import { displayPhone } from "@/lib/invoice-display";
import { orderLineName, type NamedOrderLine } from "@/lib/order-line-name";
import { postName } from "@/lib/product-name";

/**
 * The facts a review story states, each one read from the order and the
 * review, never typed: they are what makes a review believable (a person
 * inventing one does not bother with the piece, the day it arrived or how
 * many reviews the store has). Everything here is pure.
 */

/** A run kept in its own direction inside a line of the other one ("@pura.bh" in Arabic). */
export const isolate = (text: string) => `\u2068${text}\u2069`;

const DAY = 86_400_000;

/** A moment's calendar day on the reader's clock, as a day number. */
function localDay(value: string | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY);
}

/**
 * How long after the order reached the customer the review was written:
 * "بعد الاستلام بـ3 أيام", "3 days after it arrived". Null when the order has
 * no hand-over recorded, or the dates do not make sense.
 */
export function afterReceiptText(
  receivedAt: string | null | undefined,
  reviewedAt: string | null | undefined,
  isAr: boolean,
): string | null {
  const received = localDay(receivedAt);
  const reviewed = localDay(reviewedAt);
  if (received === null || reviewed === null) return null;
  const days = reviewed - received;
  if (days < 0) return null;
  if (isAr) {
    if (days === 0) return "في يوم الاستلام";
    if (days === 1) return "بعد الاستلام بيوم";
    if (days === 2) return "بعد الاستلام بيومين";
    return `بعد الاستلام بـ${arNoun(days, "day")}`;
  }
  if (days === 0) return "the day it arrived";
  return `${days} ${days === 1 ? "day" : "days"} after it arrived`;
}

/** The day the review was written, as people write a date: "2 ديسمبر 2026", "2 December 2026". */
export function reviewDateText(reviewedAt: string | null | undefined, isAr: boolean): string {
  if (!reviewedAt) return "";
  const date = new Date(reviewedAt);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(isAr ? "ar-BH-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** The store's reviews as a whole, from the Reviews page's own list. */
export type StoreReviews = { total: number; average: number };

/**
 * Where this review stands among the store's: "واحد من 11 تقييمًا في بيورا ·
 * المعدل 5.0 من 5". The numbers are the store's real ones, so they move by
 * themselves; a store with one review says nothing (one of one says nothing).
 */
export function storeReviewsLine(
  reviews: StoreReviews | null | undefined,
  brandName: string,
  isAr: boolean,
): string | null {
  const total = Math.floor(Number(reviews?.total) || 0);
  const average = Number(reviews?.average);
  if (total < 2 || !Number.isFinite(average) || average <= 0) return null;
  const brand = isolate(brandName.trim());
  const rated = average.toFixed(1);
  return isAr
    ? `واحد من ${arNounOblique(total, "review")} في ${brand} · المعدل ${rated} من 5`
    : `One of ${countOf(total, "review", "en")} at ${brand} · ${rated} out of 5 on average`;
}

/** The store's own contacts in the story's language, or null when there are none. */
export function contactLine(
  instagram: string | null | undefined,
  phone: string | null | undefined,
  isAr: boolean,
): string | null {
  const parts: string[] = [];
  const handle = (instagram ?? "").trim();
  const number = displayPhone(phone);
  if (handle) parts.push(`${isAr ? "إنستقرام" : "Instagram"} ${isolate(handle)}`);
  if (number) parts.push(`${isAr ? "هاتف" : "Phone"} ${isolate(number)}`);
  return parts.length > 0 ? parts.join("   ·   ") : null;
}

/**
 * The words of a text as they are compared: no diacritics, tatweel or
 * punctuation, Latin in lower case.
 */
function wordsOf(text: string): string[] {
  return text
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/\.\.\.|…/g, " ")
    .replace(/[.,!?؟،؛:;"'«»“”‘’()[\]{}\-–—_*]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Whether `edited` only shortens the customer's own words: every word left is
 * hers, in her order, with words dropped or a "…" in their place. A review
 * story never says what the customer did not write.
 */
export function onlyShortens(original: string, edited: string): boolean {
  const kept = wordsOf(edited);
  const hers = wordsOf(original);
  let at = 0;
  for (const word of kept) {
    while (at < hers.length && hers[at] !== word) at += 1;
    if (at === hers.length) return false;
    at += 1;
  }
  return true;
}

/** What the story quotes: the merchant's shortening, or her words as written when it is not one. */
export function storyComment(original: string | null | undefined, edited: string): string {
  const hers = (original ?? "").trim();
  return onlyShortens(hers, edited) ? edited.trim() : hers;
}

/** A photo or video from the order's products, or one the merchant uploads. */
export type ProductMediaItem = {
  url: string;
  type: "image" | "video";
  /** The piece it shows, as the story names it ("عباية غُصن"); none for an upload. */
  piece?: string | null;
};

type StoryProduct = {
  name?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
  image_url?: string | null;
  media?: unknown;
};
type StoryLine = NamedOrderLine & { products?: StoryProduct | null };

const VIDEO = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

/** One media entry of a product (a URL, or `{ url, type }`), or null. */
function mediaEntry(entry: unknown): { url: string; type: "image" | "video" } | null {
  if (typeof entry === "string" && entry.trim()) {
    const url = entry.trim();
    return { url, type: VIDEO.test(url) ? "video" : "image" };
  }
  if (entry && typeof entry === "object") {
    const { url, type } = entry as { url?: unknown; type?: unknown };
    if (typeof url === "string" && url.trim()) {
      const clean = url.trim();
      return { url: clean, type: type === "video" || VIDEO.test(clean) ? "video" : "image" };
    }
  }
  return null;
}

/** The piece an order line names, as the story says it: "عباية غُصن", never "عباية | غُصن". */
export function pieceName(line: StoryLine, lang: "ar" | "en"): string | null {
  const name = postName(orderLineName(line, lang)).label;
  return name || null;
}

/**
 * The order's photos and videos for the story, each with the piece it shows:
 * every product's main picture and its gallery, once each, in the order's order.
 */
export function orderStoryMedia(
  lines: readonly StoryLine[] | null | undefined,
  lang: "ar" | "en",
): ProductMediaItem[] {
  const items: ProductMediaItem[] = [];
  const seen = new Set<string>();
  for (const line of lines ?? []) {
    const product = line.products;
    if (!product) continue;
    const piece = pieceName(line, lang);
    const entries = [product.image_url, ...(Array.isArray(product.media) ? product.media : [])];
    for (const entry of entries) {
      const media = mediaEntry(entry);
      if (!media || seen.has(media.url)) continue;
      seen.add(media.url);
      items.push({ ...media, piece });
    }
  }
  return items;
}

/** The order's one piece, when it has only one (the story can name it with any photo). */
export function onlyPiece(
  lines: readonly StoryLine[] | null | undefined,
  lang: "ar" | "en",
): string | null {
  const names = new Set(
    (lines ?? []).map((line) => pieceName(line, lang)).filter((name): name is string => !!name),
  );
  return names.size === 1 ? [...names][0] : null;
}
