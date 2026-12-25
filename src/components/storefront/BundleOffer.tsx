import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice, pickName, useStorefront, type CartItem } from "@/lib/storefront-context";
import { buildCartItem } from "@/lib/cart/add-to-cart";
import { PairTotal } from "@/components/storefront/PairTotal";
import { bundleBlock } from "@/lib/cart/bundle-offer";
import { offeredCardPrice, offeredPiecePrice } from "@/lib/offer-price";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { pairVariant } from "@/features/product-page/lib/offer-sets";
import type { PageSet } from "@/features/product-page/lib/page-set";
import { bookingOfCart } from "@/lib/bookings/cart";
import { offerWording } from "@/lib/offers";
import { toast } from "sonner";
import { Plus, Check, ShoppingBag, Sparkles, Image as ImageIcon } from "lucide-react";

/** A second piece's variant as the bundle prices and adds it. */
type BundleVariant = {
  id: string;
  size?: string | null;
  color?: string | null;
  selling_price?: number | null;
  original_price?: number | null;
  stock_main?: number | null;
  stock_incubator?: number | null;
};

interface BundleOfferProps {
  mainProduct: any;
  mainVariant?: any;
  /** The shopper is having the piece made to order: its details are taken by the page, not here. */
  madeToOrderChoice?: boolean;
  /** The store makes to order: a second piece that can be tailored is offered in a ready size. */
  madeToOrderModule?: boolean;
  /** What to offer beside the piece for this shopper's bag (`pageSet`). */
  set: PageSet<any, CartItem>;
}

/**
 * "Complete your order": the piece on the page and a second one in one tap.
 * It adds only what the shopper chose and what can be bought (rules in
 * lib/cart/bundle-offer): until the piece's options are chosen it asks for
 * them, it steps aside while the piece is out of stock or made to order, and
 * it offers only second pieces it can name (one variant, or the shopper's size).
 * **It never adds a piece already in the bag**: when the page's piece is in it, only the second is
 * added, and when the page's piece completes an offer with the bag, that piece alone.
 */
export function BundleOffer({
  mainProduct,
  mainVariant,
  madeToOrderChoice = false,
  madeToOrderModule = false,
  set: current,
}: BundleOfferProps) {
  const { addToCart, cart, currency, lang, t } = useStorefront();
  const offers = useLiveOffers();
  const [selectedComplementaryId, setSelectedComplementaryId] = useState<string | null>(null);
  // What was just added stays on screen while its button says so: the bag changed under it.
  const [held, setHeld] = useState<{ set: typeof current; bag: CartItem[] } | null>(null);
  const added = held !== null;
  const { items, offer, alone, inBag } = held?.set ?? current;
  const bag = held?.bag ?? (bookingOfCart(cart) ? [] : cart);

  const block = bundleBlock({ mainProduct, mainVariant, madeToOrderChoice });
  // Out of stock (the page offers "notify me") or made to order: the bundle steps aside.
  if (block === "out" || block === "made_to_order") return null;
  // A piece already in the bag has its size.
  const choosing = block === "choose" && !inBag;
  const worn =
    mainVariant ??
    (mainProduct.product_variants ?? []).find((v: BundleVariant) => v.id === inBag?.variant_id);
  // Until the size is chosen every piece is shown; then only those one tap can name.
  const offered = items
    .map((item) => ({ item, variant: pairVariant<BundleVariant>(item, worn, madeToOrderModule) }))
    .filter((entry) => choosing || entry.variant);
  if (offered.length === 0 && !alone) return null;

  const second = alone
    ? null
    : (offered.find((entry) => entry.item.id === selectedComplementaryId) ?? offered[0]);

  // What a shopper pays, the store's offers taken off, as on a card and on the product's own page
  // (a pair read 49 here while the same two pieces cost 39.2 in the bag). Until a size names the
  // variant, a piece costs what its card says: the product's `base_price` is not a price anyone
  // pays (Pura's Sabeeka read 30 here and 24 on its card).
  const piecePrice = (product: any, variant: BundleVariant | null | undefined) =>
    variant
      ? offeredPiecePrice(offers, product, variant).price
      : offeredCardPrice(product, product.product_variants, offers).from;
  const mainPrice = piecePrice(mainProduct, worn);
  const secondPrice = second ? piecePrice(second.item, second.variant) : 0;

  // Each piece in a ready size: a made-to-order product's line says so.
  const readyLine = (product: any, variant: BundleVariant): CartItem => {
    const line = buildCartItem({ product, variant, qty: 1 });
    return product.is_made_to_order ? { ...line, tailored: false } : line;
  };
  const lines: CartItem[] = [];
  if (!choosing) {
    if (!inBag) lines.push(readyLine(mainProduct, worn));
    if (second?.variant) lines.push(readyLine(second.item, second.variant));
  }
  const single = alone || inBag !== null;

  const handleAddBundle = () => {
    if (lines.length === 0) return;
    setHeld({ set: current, bag });
    for (const line of lines) addToCart(line);
    toast.success(
      single
        ? t("تمت الإضافة إلى السلة", "Added to cart")
        : t("تمت إضافة العرض إلى السلة بنجاح!", "Bundle added to cart successfully!"),
    );
    setTimeout(() => setHeld(null), 1500);
  };

  return (
    <div className="rounded-xl border border-border bg-card/60 p-4 sm:p-5 my-6 space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">
            {offer ? t("أكمل العرض", "Complete the offer") : t("أكمل طلبك", "Complete your order")}
          </h3>
          {offer && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {offerWording(offer, lang, (n) => formatPrice(n, currency, lang))}
            </p>
          )}
        </div>
      </div>

      {/* The two pieces share the row (min-w-0), so long names wrap onto a second line instead
          of pushing the pair off a phone screen. */}
      <div className="flex items-center gap-3">
        <PairPiece
          product={mainProduct}
          note={inBag ? t("في سلتك", "In your bag") : formatPrice(mainPrice, currency, lang)}
        />
        <Plus className="h-4 w-4 text-muted-foreground shrink-0" aria-hidden="true" />
        {second ? (
          <PairPiece product={second.item} note={formatPrice(secondPrice, currency, lang)} />
        ) : (
          <p className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium">
            <ShoppingBag className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {t("ما في سلتك", "What is in your bag")}
          </p>
        )}
      </div>

      {/* Alternative Matches Picker if > 1 complementary items */}
      {offered.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto py-1">
          <span className="text-xs text-muted-foreground shrink-0">
            {t("أضف معه:", "Add with it:")}
          </span>
          {offered.map(({ item }) => {
            const isChosen = item.id === second?.item.id;
            return (
              <Button
                key={item.id}
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setSelectedComplementaryId(item.id)}
                className={`h-auto rounded-md text-xs px-2.5 py-1 rounded-md border font-medium transition shrink-0 ${
                  isChosen
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:border-primary/50"
                }`}
              >
                {pickName(lang, item)}
              </Button>
            );
          })}
        </div>
      )}

      {/* Total & Action */}
      <div className="pt-3 border-t border-border flex items-center justify-between gap-4">
        <PairTotal items={lines} bag={bag} apart={(inBag ? 0 : mainPrice) + secondPrice} />

        <Button
          type="button"
          size="sm"
          disabled={added || choosing}
          onClick={handleAddBundle}
          className="h-9 px-4 text-xs font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5"
        >
          {choosing ? (
            <span>{t("اختر المقاس أولاً", "Choose your size first")}</span>
          ) : added ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>
                {single ? t("تمت الإضافة", "Added") : t("تمت إضافة العرض", "Bundle added")}
              </span>
            </>
          ) : (
            <>
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>
                {single
                  ? t("أضف إلى السلة", "Add to cart")
                  : t("إضافة العرض للسلة", "Add bundle to cart")}
              </span>
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

/** One piece of the pair: its photo, name and price, or that it is in the bag. */
function PairPiece({ product, note }: { product: any; note: string }) {
  const { lang } = useStorefront();
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <div className="h-16 w-14 rounded-lg overflow-hidden bg-muted border border-border shrink-0">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={pickName(lang, product)}
            width={240}
            height={240}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="h-full w-full grid place-items-center text-muted-foreground">
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
          </div>
        )}
      </div>
      <div className="min-w-0 text-start">
        <p className="text-xs font-medium line-clamp-2 break-words">{pickName(lang, product)}</p>
        <p className="text-xs font-semibold text-primary">{note}</p>
      </div>
    </div>
  );
}
