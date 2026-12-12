/**
 * A product card's hover look (the owner's request of 2026-12-12: the photo change on hover
 * felt quick and abrupt, not world-class). A card is calm: it changes only once a mouse rests
 * on it (`HOVER_INTENT_MS`), its second photo is fetched before that rest on a screen that can
 * hover (so the first rest does not wait on the network and then snap the photo in), shown only
 * once decoded, and crossfaded slowly; the buttons follow the photo.
 */

/**
 * How long a mouse rests on a card before it changes: a pointer sweeping across a grid on its
 * way somewhere changes nothing (every card it crossed swapped its photo).
 */
export const HOVER_INTENT_MS = 120;

/**
 * Whether a pointer may show a product card's hover look (its second photo). Only a mouse rests
 * on a card: a finger's tap also fires `pointerenter`, so on a phone the second photo flashed
 * in on the same tap that opened the product page. A pen counts as a finger.
 */
export function cardHoverPointer(pointerType: string): boolean {
  return pointerType === "mouse";
}

/** The media query of a screen whose pointer can rest on a card (a laptop's mouse or trackpad). */
export const HOVER_SCREEN_QUERY = "(hover: hover) and (pointer: fine)";

/** Whether this screen can hover, so a card's second photo is worth fetching before a rest. */
export function screenCanHover(
  matchMedia: ((query: string) => { matches: boolean }) | undefined,
): boolean {
  return typeof matchMedia === "function" && matchMedia(HOVER_SCREEN_QUERY).matches;
}

interface MediaItem {
  type?: string | null;
  url?: string | null;
}

/**
 * The photo a card shows on a rest: the product's first gallery picture that is not its cover
 * (a video's own entry is skipped), else a size's own picture that is not the cover; none when
 * there is no other picture. It once took the gallery's second entry whatever it was, so a
 * product whose cover was that entry changed to the same photo.
 */
export function hoverPhoto(
  media: readonly MediaItem[] | null | undefined,
  variants: readonly { image_url?: string | null }[] | null | undefined,
  cover: string | null,
): string | null {
  const other = (url: string | null | undefined): url is string => Boolean(url) && url !== cover;
  const fromGallery = (media ?? []).find(
    (item) => (item?.type === "image" || !item?.type) && other(item?.url),
  );
  if (fromGallery?.url) return fromGallery.url;
  return (variants ?? []).find((variant) => other(variant?.image_url))?.image_url ?? null;
}
