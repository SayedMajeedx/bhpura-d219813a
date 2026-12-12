/**
 * A product card's photos on a phone (the owner's request of 2026-12-12: a phone had no way to
 * see a product's other photos from the grid; 20 of Pura's 25 pieces have more than one). A
 * finger swipes the card's photo itself, as the great shops' apps do: the browser's own scroll
 * snapping (smooth, one photo a swipe, and it tells a sideways swipe from scrolling the page),
 * thin lines under the photo saying where it is, the first photo only with the page, the next
 * one once the card is seen and the browser idle, and the product page opening on the photo
 * that was shown. A tap still opens the product; a laptop keeps its hover (card-hover.ts).
 */

/** At most this many photos on a card: more is the product page's work, and the phone's data. */
export const CARD_PHOTO_LIMIT = 5;

interface MediaItem {
  type?: string | null;
  url?: string | null;
}

/**
 * A card's photos, in order: its cover, then its gallery's pictures (a video's entry is skipped,
 * a picture with no type counts), then its sizes' own pictures, each once, at most `limit`.
 * None without a cover (the card draws the store's initials).
 */
export function cardPhotos(
  media: readonly MediaItem[] | null | undefined,
  variants: readonly { image_url?: string | null }[] | null | undefined,
  cover: string | null,
  limit = CARD_PHOTO_LIMIT,
): string[] {
  if (!cover) return [];
  const photos = [cover];
  const add = (url: string | null | undefined) => {
    if (url && photos.length < limit && !photos.includes(url)) photos.push(url);
  };
  for (const item of media ?? []) {
    if (item?.type === "image" || !item?.type) add(item?.url);
  }
  for (const variant of variants ?? []) add(variant?.image_url);
  return photos;
}

/**
 * Which photo a card's track shows, from how far it has scrolled. A right-to-left track scrolls
 * to the left, below zero, so the distance is what counts.
 */
export function slideAt(scrollLeft: number, width: number, count: number): number {
  if (!(width > 0) || count <= 1) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(Math.abs(scrollLeft) / width)));
}

/**
 * How many of a card's photos are drawn: the first with the page; the second once the card has
 * been seen and the browser is idle (`warm`), so a first swipe never waits on the network; and
 * once a swipe has begun (`furthest`, the furthest photo it reached, null before), always the one
 * after it. The rest are never fetched for a card nobody swipes.
 */
export function photosToDraw(count: number, warm: boolean, furthest: number | null): number {
  if (count <= 1) return count;
  if (furthest === null) return warm ? 2 : 1;
  return Math.min(count, furthest + 2);
}

/** The visit's note that the swipe hint has been shown (`sessionStorage`). */
export const PEEK_KEY = "sf-card-peek";

/** How long a card stays in view before it hints, so a card scrolled past does not move. */
export const PEEK_AFTER_MS = 600;

let peekShown = false;
let swipedOnce = false;

/** A shopper swiped a card: she knows the photos move, so no card hints again. */
export function noteCardSwiped(): void {
  swipedOnce = true;
}

/**
 * Whether this card may hint that its photos swipe, by moving a little and back: once a visit,
 * on the first card with photos to swipe that rests in view, never once the shopper has swiped,
 * and never when she asked for less motion. The first card to ask takes it.
 */
export function claimCardPeek(
  storage: Pick<Storage, "getItem" | "setItem"> | null | undefined,
  reducedMotion: boolean,
): boolean {
  if (peekShown || swipedOnce || reducedMotion) return false;
  peekShown = true;
  try {
    if (storage?.getItem(PEEK_KEY)) return false;
    storage?.setItem(PEEK_KEY, "1");
  } catch {
    // A browser that keeps nothing (private mode): the page's own note is enough.
  }
  return true;
}

/** For tests: a new visit. */
export function resetCardPeek(): void {
  peekShown = false;
  swipedOnce = false;
}
