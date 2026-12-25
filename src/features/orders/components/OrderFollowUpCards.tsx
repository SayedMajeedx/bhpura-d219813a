import { OrderParcelsCard } from "@/features/orders/components/OrderParcelsCard";
import { PaymentLinkCard } from "@/features/orders/components/PaymentLinkCard";
import {
  CustomerUpdateCard,
  type UpdateStore,
} from "@/features/orders/components/CustomerUpdateCard";
import { OrderBookingCard } from "@/features/orders/components/OrderBookingCard";
import { OrderDeliveryCard } from "@/features/orders/components/OrderDeliveryCard";
import { OrderRefundCard } from "@/features/orders/components/OrderRefundCard";
import type { Order } from "@/features/orders/types";

/**
 * What happens to a saved order after it is placed, on the order page: the money given back once it
 * is cancelled, the link to pay it, telling the customer where it is, its parcels, its delivery (attempts that failed, "Couldn't deliver", back at the store) and its
 * appointment. Each draws nothing when it
 * has nothing to say.
 */
export function OrderFollowUpCards({
  order,
  brand,
  lang,
  currency,
  onChanged,
}: {
  order: Order;
  brand: UpdateStore;
  lang: "ar" | "en";
  currency: string;
  onChanged: () => void | Promise<unknown>;
}) {
  return (
    <>
      <OrderRefundCard order={order} brandId={brand.id} lang={lang} onChanged={onChanged} />
      <PaymentLinkCard order={order} brand={brand} lang={lang} />
      <CustomerUpdateCard order={order} brand={brand} lang={lang} />
      <OrderParcelsCard order={order} brandId={brand.id} lang={lang} onChanged={onChanged} />
      <OrderDeliveryCard order={order} brandId={brand.id} lang={lang} onChanged={onChanged} />
      <OrderBookingCard
        brandId={brand.id}
        slug={brand.slug}
        orderId={order.id}
        isAr={lang === "ar"}
        currency={currency}
      />
    </>
  );
}
