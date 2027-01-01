import { orderHandedOver } from "@/features/order-receipt/lib/order-track";
import type { OrderRow } from "./account-shared";

/** A purchase history, not an assertion that a shopper still owns a returned or gifted item. */
export function receivedPurchases(orders: readonly OrderRow[] = []) {
  return orders.flatMap((order) => {
    if (
      !["delivery", "pickup"].includes(order.fulfillment_method ?? "delivery") ||
      !orderHandedOver(order.status, order.fulfillment_status) ||
      order.payment_status?.toLowerCase() === "refunded"
    )
      return [];
    return order.order_items
      .filter((line) => line.product_id && line.quantity > 0)
      .map((line) => ({ order, line, productId: line.product_id! }));
  });
}

/** Only explicit historical measurement answers, never today's catalogue size or a guess. */
export function purchaseMeasurements(raw: unknown) {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((field) => {
    if (!field || typeof field.key !== "string" || typeof field.value !== "string") return [];
    if (!field.key.startsWith("fit_passport_") || /_(unit|profile|version)$/.test(field.key))
      return [];
    if (!/^\d+(?:\.\d+)?\s+(?:in|cm)$/.test(field.value.trim())) return [];
    return [
      {
        key: field.key as string,
        value: field.value.trim() as string,
        label_ar: typeof field.label_ar === "string" ? field.label_ar : undefined,
        label_en: typeof field.label_en === "string" ? field.label_en : undefined,
      },
    ];
  });
}
