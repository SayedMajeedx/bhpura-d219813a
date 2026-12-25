import { SoftText } from "@/components/motion/SoftText";
import { useCheckoutOffers } from "@/features/checkout/hooks/use-checkout-offers";
import { formatPrice, useStorefront, type CartItem } from "@/lib/storefront-context";

/**
 * What two pieces cost together: the database's own answer for a bag holding them (as the bag and
 * checkout read it), with what they cost one by one struck through when an offer takes more off.
 */
export function PairTotal({ items, apart }: { items: CartItem[]; apart: number }) {
  const { brand, currency, lang, t } = useStorefront();
  const outcome = useCheckoutOffers({
    brand,
    cart: items,
    appliedPromo: null,
    fulfillment: "delivery",
    country: null,
    enabled: items.length > 0,
  });
  const whole = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const total = outcome ? Math.max(whole - outcome.offer_discount, 0) : apart;
  return (
    <div>
      <span className="block text-xs text-muted-foreground">
        {t("السعر معاً:", "Combined price:")}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-foreground">
        <SoftText value={formatPrice(total, currency, lang)} />
        {total < apart - 0.0005 && (
          <s className="text-xs font-normal text-muted-foreground">
            {formatPrice(apart, currency, lang)}
          </s>
        )}
      </span>
    </div>
  );
}
