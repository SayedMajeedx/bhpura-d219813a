import type { StoreOffer } from "@/lib/offers";
import {
  completesOffer,
  offerGap,
  offerTouches,
  pairVariant,
  pieceOnPage,
  piecesOfCart,
  SET_PIECES_SHOWN,
  type SetProduct,
} from "./offer-sets";

/** A bag's line, as far as this rule reads it. */
type BagLine = Parameters<typeof piecesOfCart>[0][number] & { variant_id: string | null };

/**
 * What the product page's "Complete your order" says for this bag, so a tap never adds a piece
 * the shopper already has: the page's piece alone when it completes an offer with the bag, only
 * the second piece when the page's is already in it, else the two.
 */
export type PageSet<P, L = BagLine> = {
  /** The second pieces offered beside the page's; none when the page's piece is all it takes. */
  items: P[];
  /** The live offer of several pieces they are part of. */
  offer: StoreOffer | null;
  /** The page's piece completes the offer with what is in the bag. */
  alone: boolean;
  /** The page's piece, a ready one, as it already is in the bag. */
  inBag: L | null;
};

export function pageSet<P extends SetProduct, L extends BagLine>({
  offers,
  cart,
  product,
  variant,
  products,
  related,
  madeToOrderModule,
}: {
  offers: readonly StoreOffer[];
  cart: readonly L[];
  product: SetProduct;
  /** The size chosen on the page; none until the shopper chooses. */
  variant: NonNullable<SetProduct["product_variants"]>[number] | null | undefined;
  /** The store's goods that may be suggested. */
  products: readonly P[];
  /** Offered when no offer needs more pieces: the same category's. */
  related: readonly P[];
  madeToOrderModule: boolean;
}): PageSet<P, L> {
  const inBag =
    cart.find(
      (line) =>
        line.product_id === product.id &&
        // A piece being tailored is not the ready one this page's pair adds.
        (line.tailored === false || !product.is_made_to_order) &&
        (!variant || line.variant_id === variant.id),
    ) ?? null;
  const main = pieceOnPage(product, variant, madeToOrderModule);
  const bag = piecesOfCart(cart, [...products, product]);

  if (main && !inBag) {
    const offer = offers.find((each) => completesOffer(offers, each, bag, main));
    if (offer) return { items: [], offer, alone: true, inBag };
  }

  const worn =
    variant ?? (product.product_variants ?? []).find((each) => each.id === inBag?.variant_id);
  const gap =
    main &&
    offerGap({
      offers,
      chosen: inBag ? bag : [...bag, main],
      products,
      madeToOrderModule,
      pick: worn ? (item) => pairVariant(item, worn, madeToOrderModule) : undefined,
      only: (offer) => offerTouches(offer, main),
    });
  if (gap) {
    return {
      items: gap.pieces.map((piece) => piece.product),
      offer: gap.offer,
      alone: false,
      inBag,
    };
  }
  const had = new Set(cart.map((line) => line.product_id));
  return {
    items: related.filter((item) => !had.has(item.id)).slice(0, SET_PIECES_SHOWN),
    offer: null,
    alone: false,
    inBag,
  };
}
