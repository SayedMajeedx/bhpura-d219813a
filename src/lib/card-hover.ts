/**
 * A product card's hover look (the owner's request of 2026-12-12: the photo change on hover
 * felt quick and abrupt, not world-class). A card is calm: it changes only once a mouse rests
 * on it (`HOVER_INTENT_MS`), its second photo is fetched before that rest on a screen that can
 * hover (so the first rest does not wait on the network and then snap the photo in), shown only
 * once decoded, and crossfaded slowly; the buttons follow the photo.
 */

import { cardPhotos } from "@/lib/card-photos";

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

/**
 * The photo a card shows on a rest: its photos' second (`cardPhotos`: the gallery's first picture
 * that is not its cover, a video's entry skipped, else a size's own picture); none when there is
 * no other picture. It once took the gallery's second entry whatever it was, so a product whose
 * cover was that entry changed to the same photo. A phone swipes through the same photos.
 */
export function hoverPhoto(
  media: Parameters<typeof cardPhotos>[0],
  variants: Parameters<typeof cardPhotos>[1],
  cover: string | null,
): string | null {
  return cardPhotos(media, variants, cover)[1] ?? null;
}
