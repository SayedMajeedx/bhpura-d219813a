import { companionVariant } from "@/lib/cart/bundle-offer";
import { realSize } from "@/lib/default-variant";
import { offeredPiecePrice, lowersThePrice, pieceSaving } from "@/lib/offer-price";
import { offerReaches, type StoreOffer } from "@/lib/offers";
import { variantDiscounted, type PricedProduct, type PricedVariant } from "@/lib/product-price";
import { quickAddPlan, type QuickAddProduct, type QuickAddVariant } from "./quick-add";

/**
 * Offers a shopper gets only with several pieces, sold as such: the product page suggests pieces
 * of the same offer, and the bag says how many are missing and which would complete it. Any live
 * offer of these kinds is read, whatever its numbers and pieces, so a new one works the moment it
 * is switched on: any N pieces for a price, buy X get Y, a discount from N pieces up.
 *
 * This file says which pieces an offer needs, never what an order gets: a price shown for them is
 * the database's (`storefront_offers_preview`, `useCheckoutOffers`). The bundle's own price is read
 * only to leave out a piece that would save nothing (two cheap pieces already under it).
 */

type SetVariant = QuickAddVariant & PricedVariant;
export type SetProduct = QuickAddProduct &
  PricedProduct & {
    id: string;
    category?: string | null;
    product_variants?: readonly SetVariant[] | null;
  };

/** Pieces already chosen: a bag's line, or the piece on the product page. */
export type ChosenPieces = {
  productId: string;
  category: string | null;
  onSale: boolean;
  madeToOrder: boolean;
  /** One piece's price, before the store's offers. */
  price: number;
  qty: number;
  size?: string | null;
};

export type OfferGap<P> = {
  offer: StoreOffer;
  /** How many more pieces complete the offer. */
  missing: number;
  /** Pieces ready now that bring it nearer. */
  pieces: Array<{ product: P; variant: SetVariant }>;
};

export const SET_PIECES_SHOWN = 3;

const named = (list: readonly unknown[] | null | undefined) => (list ?? []).length > 0;
const whole = (value: unknown) => Math.floor(Number(value) || 0);

/** The offer read for the pieces it gives (buy X get Y), which may be named apart from those bought. */
const givingSide = (offer: StoreOffer): StoreOffer => ({
  ...offer,
  product_ids: offer.get_product_ids ?? [],
  category_slugs: offer.get_category_slugs ?? [],
});

const reached = (offer: StoreOffer, piece: ChosenPieces) =>
  offerReaches(offer, {
    id: piece.productId,
    category: piece.category,
    onSale: piece.onSale,
    madeToOrder: piece.madeToOrder,
  });

/** What an offer still needs beside the chosen pieces: how many, and from which of its pieces. */
function missingFrom(
  offer: StoreOffer,
  chosen: readonly ChosenPieces[],
): { missing: number; from: StoreOffer; leftOver: number } | null {
  const mine = chosen.filter((piece) => piece.qty > 0 && reached(offer, piece));
  const count = mine.reduce((sum, piece) => sum + piece.qty, 0);
  const spent = mine.reduce((sum, piece) => sum + piece.qty * piece.price, 0);
  const open = (sets: number) => offer.max_sets == null || sets < whole(offer.max_sets);

  if (offer.kind === "bundle_price" || offer.kind === "buy_x_get_y") {
    const buy = whole(offer.buy_quantity);
    const get = whole(offer.get_quantity);
    const size = offer.kind === "bundle_price" ? whole(offer.bundle_quantity) : buy + get;
    if (size < 2 || (offer.kind === "bundle_price" && !(Number(offer.bundle_price) > 0))) {
      return null;
    }
    if (offer.kind === "buy_x_get_y" && (buy < 1 || get < 1)) return null;

    const givesOthers =
      offer.kind === "buy_x_get_y" &&
      (named(offer.get_product_ids) || named(offer.get_category_slugs));
    if (givesOthers) {
      const giving = givingSide(offer);
      const given = chosen
        .filter((piece) => piece.qty > 0 && !reached(offer, piece) && reached(giving, piece))
        .reduce((sum, piece) => sum + piece.qty, 0);
      const sets = Math.min(Math.floor(count / buy), Math.floor(given / get));
      const bought = count - sets * buy;
      const got = given - sets * get;
      if ((bought === 0 && got === 0) || !open(sets)) return null;
      const toBuy = Math.max(buy - bought, 0);
      const toGet = Math.max(get - got, 0);
      return { missing: toBuy + toGet, from: toBuy > 0 ? offer : giving, leftOver: 0 };
    }
    const leftOver = count % size;
    if (leftOver === 0 || !open(Math.floor(count / size))) return null;
    return { missing: size - leftOver, from: offer, leftOver };
  }

  if (offer.kind === "discount") {
    const least = whole(offer.min_items);
    if (least < 2 || !(Number(offer.discount_value) > 0)) return null;
    // It also asks an amount the pieces do not reach: another piece would not be all it takes.
    if (Number(offer.min_subtotal) > spent) return null;
    if (count === 0 || count >= least) return null;
    return { missing: least - count, from: offer, leftOver: count };
  }
  return null;
}

/** A chosen piece's price after the offers that lower one piece's price. */
function pieceNow(offers: readonly StoreOffer[], piece: ChosenPieces): number {
  const saving = offers
    .filter((offer) => lowersThePrice(offer) && reached(offer, piece))
    .map((offer) => pieceSaving(offer, piece.price));
  return piece.price - Math.max(0, ...saving);
}

/** Whether a bundle's price is under what its pieces cost without it. */
function bundleSaves(
  offers: readonly StoreOffer[],
  offer: StoreOffer,
  chosen: readonly ChosenPieces[],
  need: { missing: number; leftOver: number },
  added: number,
): boolean {
  if (offer.kind !== "bundle_price") return true;
  // The dearest pieces make the sets, so those left over are the cheapest.
  const waiting = chosen
    .filter((piece) => piece.qty > 0 && reached(offer, piece))
    .flatMap((piece) =>
      Array.from({ length: Math.min(piece.qty, need.leftOver) }, () => pieceNow(offers, piece)),
    )
    .sort((a, b) => a - b)
    .slice(0, need.leftOver)
    .reduce((sum, price) => sum + price, 0);
  return waiting + need.missing * added > Number(offer.bundle_price) + 0.0005;
}

/** Whether an offer reaches a piece, to be bought or given. */
export const offerTouches = (offer: StoreOffer, piece: ChosenPieces) =>
  reached(offer, piece) || (offer.kind === "buy_x_get_y" && reached(givingSide(offer), piece));

/** Whether this piece is the last one an offer waits for beside the pieces already in the bag. */
export function completesOffer(
  offers: readonly StoreOffer[],
  offer: StoreOffer,
  bag: readonly ChosenPieces[],
  piece: ChosenPieces,
): boolean {
  const need = missingFrom(offer, bag);
  return (
    need?.missing === 1 &&
    reached(need.from, piece) &&
    bundleSaves(offers, offer, bag, need, pieceNow(offers, piece))
  );
}

/** The second piece a tap adds for the shopper's size, as the product page's pair names it. */
export function pairVariant<V extends SetVariant>(
  product: QuickAddProduct & { custom_fields?: unknown; product_variants?: readonly V[] | null },
  mainVariant: { id: string; size?: string | null } | null | undefined,
  madeToOrderModule: boolean,
): V | null {
  // A piece that can also be tailored is offered in a ready size; one that is only made to
  // measure, or asks for details of its own, needs its own page.
  const plan = quickAddPlan(product, product.product_variants, { madeToOrderModule });
  if (plan.kind === "page" && plan.reason !== "tailor") return null;
  const readyOnly = plan.kind === "add" && plan.tailorToo;
  return companionVariant<V>(product, mainVariant, { readyOnly });
}

/**
 * The live offer the chosen pieces are nearest to completing, and the pieces ready now that would:
 * in the shopper's own size when one of them has it, their own categories first. Null when no
 * offer needs more pieces, or none the store has ready would complete it.
 */
export function offerGap<P extends SetProduct>({
  offers,
  chosen,
  products,
  madeToOrderModule,
  pick,
  only,
  limit = SET_PIECES_SHOWN,
}: {
  offers: readonly StoreOffer[];
  chosen: readonly ChosenPieces[];
  products: readonly P[];
  madeToOrderModule: boolean;
  /** Names the piece a product would add (the product page's pair); a size the shopper wears else. */
  pick?: (product: P) => SetVariant | null;
  /** The offers worth completing here; every live one else. */
  only?: (offer: StoreOffer) => boolean;
  limit?: number;
}): OfferGap<P> | null {
  const taken = new Set(chosen.map((piece) => piece.productId));
  const sizes = new Set(chosen.map((piece) => realSize(piece.size)).filter(Boolean));
  const categories = new Set(chosen.map((piece) => piece.category).filter(Boolean));
  let best: OfferGap<P> | null = null;

  for (const offer of offers) {
    if (only && !only(offer)) continue;
    const need = missingFrom(offer, chosen);
    if (!need || (best && best.missing <= need.missing)) continue;

    const found: Array<{ product: P; variant: SetVariant; fits: boolean }> = [];
    for (const product of products) {
      if (taken.has(product.id)) continue;
      const plan = quickAddPlan(product, product.product_variants, { madeToOrderModule });
      if (plan.kind !== "add") continue;
      const named = pick?.(product);
      if (pick && !named) continue;
      const fitting = plan.choices.filter((v) => {
        const size = realSize(v.size);
        return size !== null && sizes.has(size);
      });
      const usable = (named ? [named] : [...fitting, ...plan.choices]).filter(
        (variant) =>
          offerReaches(need.from, {
            id: product.id,
            category: product.category ?? null,
            onSale: variantDiscounted(variant, product),
            madeToOrder: false,
          }) &&
          bundleSaves(
            offers,
            offer,
            chosen,
            need,
            offeredPiecePrice(offers, product, variant, false).price,
          ),
      );
      const variant = usable[0];
      if (variant) found.push({ product, variant, fits: fitting.includes(variant) });
    }
    if (found.length === 0) continue;
    const inSize = found.filter((piece) => piece.fits);
    const near = (piece: { product: P }) =>
      piece.product.category && categories.has(piece.product.category) ? 0 : 1;
    const pieces = (inSize.length > 0 ? inSize : found)
      .map((piece, index) => ({ piece, index }))
      .sort((a, b) => near(a.piece) - near(b.piece) || a.index - b.index)
      .slice(0, limit)
      .map(({ piece }) => ({ product: piece.product, variant: piece.variant }));
    best = { offer, missing: need.missing, pieces };
  }
  return best;
}

/** The product on its page as one chosen piece: the size chosen, else its dearest ready size. */
export function pieceOnPage(
  product: SetProduct,
  variant: SetVariant | null | undefined,
  madeToOrderModule: boolean,
): ChosenPieces | null {
  const plan = quickAddPlan(product, product.product_variants, { madeToOrderModule });
  if (plan.kind !== "add") return null;
  const price = (v: SetVariant) =>
    Number(v.selling_price ?? v.price ?? 0) || Number(product.base_price ?? 0);
  const piece =
    variant ??
    plan.choices.reduce<SetVariant>((a, b) => (price(b) > price(a) ? b : a), plan.choices[0]);
  return {
    productId: product.id,
    category: product.category ?? null,
    onSale: variantDiscounted(piece, product),
    madeToOrder: false,
    price: price(piece),
    qty: 1,
    size: variant?.size ?? null,
  };
}

/** A bag's lines as chosen pieces, each read as the order builder will write it. */
export function piecesOfCart(
  cart: ReadonlyArray<{
    product_id: string;
    price: number;
    original_price?: number | null;
    qty: number;
    size: string | null;
    tailored?: boolean;
  }>,
  products: readonly SetProduct[],
): ChosenPieces[] {
  const byId = new Map(products.map((product) => [product.id, product]));
  return cart.map((line) => {
    const product = byId.get(line.product_id);
    return {
      productId: line.product_id,
      category: product?.category ?? null,
      onSale: Number(line.original_price ?? 0) > line.price,
      madeToOrder: line.tailored ?? Boolean(product?.is_made_to_order),
      price: line.price,
      qty: line.qty,
      size: line.size,
    };
  });
}
