import { Link } from "@tanstack/react-router";
import { Tag } from "lucide-react";
import { ProductPhotoPlaceholder } from "@/components/storefront/ProductPhotoPlaceholder";
import { useCheckoutOffers } from "@/features/checkout/hooks/use-checkout-offers";
import {
  offerGap,
  piecesOfCart,
  type OfferGap,
  type SetProduct,
} from "@/features/product-page/lib/offer-sets";
import { choiceLabel } from "@/features/product-page/lib/quick-add";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import { bookingOfCart } from "@/lib/bookings/cart";
import { buildCartItem } from "@/lib/cart/add-to-cart";
import type { ProductRow } from "@/lib/data/storefront";
import { cloudflareImageUrl } from "@/lib/media-delivery";
import { offerWording } from "@/lib/offers";
import { postName } from "@/lib/product-name";
import { hasProductPhoto, productCover } from "@/lib/product-photo";
import { useStoreCollectionsSource } from "@/lib/store-collections";
import { formatPrice, pickName, useStoreModules, useStorefront } from "@/lib/storefront-context";

type StoreProduct = ProductRow & SetProduct;
type Piece = OfferGap<StoreProduct>["pieces"][number];

/**
 * In the bag, when a few more pieces would complete one of the store's live offers ("Add 1 more
 * piece to complete the offer: Any 2 for 41.000 BHD"): how many, and up to three pieces ready now
 * that would, each at what it adds to this bag. Nothing while no offer is waiting for a piece.
 */
export function OfferSetNudge({
  now,
  onClose,
}: {
  /** What the bag costs now after its offers; null until the store has answered. */
  now: number | null;
  onClose: () => void;
}) {
  const { cart, currency, lang, settings, t } = useStorefront();
  const offers = useLiveOffers();
  const modules = useStoreModules();
  const products = (useStoreCollectionsSource()?.products ?? []) as StoreProduct[];
  if (offers.length === 0 || cart.length === 0 || bookingOfCart(cart)) return null;
  const gap = offerGap({
    offers,
    chosen: piecesOfCart(cart, products),
    products: products.filter(hasProductPhoto),
    madeToOrderModule: Boolean(modules.made_to_order),
  });
  if (!gap) return null;

  const wording = offerWording(gap.offer, lang, (n) => formatPrice(n, currency, lang));
  return (
    <section
      className="space-y-2 rounded-lg border border-border p-3"
      aria-label={t("أكمل العرض", "Complete the offer")}
    >
      <p className="flex items-start gap-2 text-sm">
        <Tag
          className="mt-0.5 size-4 shrink-0"
          style={{ color: settings.primary_color }}
          aria-hidden
        />
        <span className="min-w-0">
          {t(
            `أضف ${arNounOblique(gap.missing, "piece")} ليكتمل العرض: `,
            `Add ${countOf(gap.missing, "piece", "en")} to complete the offer: `,
          )}
          <strong className="font-semibold">{wording}</strong>
        </span>
      </p>
      <ul className="grid grid-cols-3 gap-2">
        {gap.pieces.map((piece) => (
          <li key={piece.variant.id} className="min-w-0">
            <PieceTile
              piece={piece}
              // What one piece adds is the offer's price only when it is the last one needed.
              now={gap.missing === 1 ? now : null}
              onClose={onClose}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A stored price as a number; none stays none. */
const amount = (value: string | number | null | undefined) =>
  value === null || value === undefined ? null : Number(value);

function PieceTile({
  piece: { product, variant },
  now,
  onClose,
}: {
  piece: Piece;
  now: number | null;
  onClose: () => void;
}) {
  const { brand, cart, currency, lang, t } = useStorefront();
  const line = buildCartItem({
    product: {
      ...product,
      base_price: amount(product.base_price),
      custom_fields: product.custom_fields?.map(({ key, required }) => ({
        key,
        required: Boolean(required),
      })),
    },
    variant: {
      ...variant,
      selling_price: amount(variant.selling_price),
      original_price: amount(variant.original_price),
      price: amount(variant.price),
    },
    qty: 1,
  });
  const withPiece = [...cart, product.is_made_to_order ? { ...line, tailored: false } : line];
  const outcome = useCheckoutOffers({
    brand,
    cart: withPiece,
    appliedPromo: null,
    fulfillment: "delivery",
    country: null,
    enabled: now !== null,
  });
  const whole = withPiece.reduce((sum, item) => sum + item.price * item.qty, 0);
  const adds = outcome && now !== null ? whole - outcome.offer_discount - now : null;
  const cover = productCover(product);
  const name = pickName(lang, product);
  const size = choiceLabel(variant, lang);
  return (
    <Link
      to="/$slug/product/$id"
      params={{ slug: brand.slug, id: product.id }}
      search={{ variant: variant.id }}
      onClick={onClose}
      className="block rounded-md"
    >
      <span className="block aspect-[4/5] overflow-hidden rounded-md bg-muted">
        {cover ? (
          <img
            src={cloudflareImageUrl(cover, 240)}
            alt=""
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        ) : (
          <ProductPhotoPlaceholder />
        )}
      </span>
      <span className="mt-1 line-clamp-2 break-words text-xs font-medium">
        {postName(name).name}
      </span>
      {size && <span className="block text-xs text-muted-foreground">{size}</span>}
      {adds !== null && (
        <span className="block text-xs font-semibold">
          {adds < 0.0005 ? t("مجانًا", "Free") : formatPrice(adds, currency, lang)}
          {adds < line.price - 0.0005 && (
            <s className="block font-normal text-muted-foreground">
              {formatPrice(line.price, currency, lang)}
            </s>
          )}
        </span>
      )}
    </Link>
  );
}
