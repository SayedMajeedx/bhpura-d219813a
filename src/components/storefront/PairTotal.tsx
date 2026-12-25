import { SoftText } from "@/components/motion/SoftText";
import { useCheckoutOffers } from "@/features/checkout/hooks/use-checkout-offers";
import { formatPrice, useStorefront, type CartItem } from "@/lib/storefront-context";

/**
 * What these pieces add to the bag: the database's own answer for the bag with them less its
 * answer for the bag as it is (as the bag and checkout read it), with what they cost one by one
 * struck through when an offer takes more off.
 */
export function PairTotal({
  items,
  bag,
  apart,
}: {
  items: CartItem[];
  bag: CartItem[];
  apart: number;
}) {
  const { brand, currency, lang, t } = useStorefront();
  const ask = { brand, appliedPromo: null, fulfillment: "delivery", country: null };
  const after = useCheckoutOffers({ ...ask, cart: [...bag, ...items], enabled: items.length > 0 });
  const before = useCheckoutOffers({
    ...ask,
    cart: bag,
    enabled: items.length > 0 && bag.length > 0,
  });
  const whole = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const known = after && (bag.length === 0 || before);
  const total = known
    ? Math.max(whole - after.offer_discount + (before?.offer_discount ?? 0), 0)
    : apart;
  return (
    <div>
      <span className="block text-xs text-muted-foreground">
        {items.length === 1
          ? t("يضاف إلى سلتك:", "Adds to your bag:")
          : t("السعر معاً:", "Combined price:")}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-bold text-foreground">
        <SoftText
          value={total < 0.0005 ? t("مجانًا", "Free") : formatPrice(total, currency, lang)}
        />
        {total < apart - 0.0005 && (
          <s className="text-xs font-normal text-muted-foreground">
            {formatPrice(apart, currency, lang)}
          </s>
        )}
      </span>
    </div>
  );
}
