import type { CSSProperties } from "react";

/**
 * A product's photo travels from its card to its page: the router starts a view transition
 * when the card's link says `viewTransition` (after the page's data has loaded, so nothing
 * waits on it), and the photo on both sides carries the same name.
 *
 * A name must be unique on a page, and a product can show twice on one (a rail and the full
 * grid), so a card names its photo only when it is tapped, and lets the name go once the
 * page has changed.
 */
export function productPhotoName(productId: string): string {
  return `product-img-${productId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

/**
 * The class both photos of the move carry, so the CSS can keep their crop as the frame changes
 * shape (`::view-transition-old(*.product-photo)` in motion.css): a card's portrait photo opening
 * a wider gallery was stretched for the move's length.
 */
export const PRODUCT_PHOTO_TRANSITION = "product-photo";

/** The product page's photo, named and classed to receive the card's. */
export function productPhotoStyle(productId: string): CSSProperties {
  return {
    viewTransitionName: productPhotoName(productId),
    viewTransitionClass: PRODUCT_PHOTO_TRANSITION,
  };
}

const RELEASE_AFTER_MS = 1200;

/** How long the product page may take to open on the tapped photo: a tap that went nowhere is forgotten. */
const HANDOFF_MS = 5000;

let tapped: { productId: string; url: string; at: number } | null = null;

/**
 * Names the photo a tapped card shows for the transition to come: the one it marks as shown
 * (`data-current-photo`: the photo a phone swiped to, or a laptop's second photo on a rest), else
 * its first `img`. Its address (`data-photo-url`) is kept for the product page, which opens on it
 * (`takeTappedPhoto`): the page once opened on its first photo whichever one was shown.
 */
export function nameTappedPhoto(card: Element | null, productId: string, now = Date.now()): void {
  const photo =
    card?.querySelector<HTMLElement>('img[data-current-photo="true"]') ??
    card?.querySelector<HTMLElement>("img");
  const url = photo?.dataset.photoUrl;
  tapped = url ? { productId, url, at: now } : null;
  if (!photo) return;
  photo.style.viewTransitionName = productPhotoName(productId);
  photo.style.viewTransitionClass = PRODUCT_PHOTO_TRANSITION;
  window.setTimeout(() => {
    photo.style.viewTransitionName = "";
    photo.style.viewTransitionClass = "";
  }, RELEASE_AFTER_MS);
}

/**
 * The photo the shopper was looking at on the card she tapped to open this product, for a few
 * seconds after the tap. It is not used up by reading it: the page can be drawn twice as it
 * opens (its data arriving, a development reload), and each drawing opens on it.
 */
export function tappedPhotoFor(productId: string, now = Date.now()): string | null {
  return tapped && tapped.productId === productId && now - tapped.at < HANDOFF_MS
    ? tapped.url
    : null;
}
