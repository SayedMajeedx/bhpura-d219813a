import {
  addressLines,
  addressOf,
  type CourierOrder,
} from "@/features/courier-delivery/lib/courier-delivery";
import { formatDate } from "@/lib/format";
import { getOrderCustomerName, getOrderCustomerPhone } from "@/lib/order-customer-snapshot";
import { orderLineName, type NamedOrderLine } from "@/lib/order-line-name";
import type { OrderNumberFormat } from "@/lib/order-number";
import { getFulfillmentBadgeDetails } from "@/lib/status-labels";
import type { DeliveryNoteArgs } from "@/lib/thermal-print";

/**
 * What an order's delivery note says, for one order or many printed together. The address is the
 * courier page's own reading of the order. The note once read address and courier fields an order
 * does not have, so every delivery was printed "Store pickup" with nobody assigned.
 */
type NoteLine = NamedOrderLine & {
  quantity?: number | string | null;
  selected_variant?: DeliveryNoteArgs["items"][number]["selected_variant"];
  product?: unknown;
  products?: unknown;
};

export type NoteOrder = Omit<CourierOrder, "invoice_number"> & {
  invoice_number?: number | string | null;
  created_at?: string | null;
  assigned_to?: string | null;
  fulfillment_method?: string | null;
};

export type NoteStore = {
  name: string;
  logoUrl?: string | null;
  numberFormat?: OrderNumberFormat | null;
  brandAddons?: any[] | null;
  storeVertical?: string | null;
  couriers?: ReadonlyArray<{ id: string; name?: string | null; email?: string | null }>;
};

/** Whether an order has a delivery note: not an appointment nor a file sent online. */
export function hasDeliveryNote(order: Pick<NoteOrder, "fulfillment_method">): boolean {
  return !["appointment", "digital"].includes(String(order.fulfillment_method ?? "").toLowerCase());
}

export function deliveryNoteArgs(
  order: NoteOrder,
  lines: readonly NoteLine[],
  store: NoteStore,
  lang: "ar" | "en",
): DeliveryNoteArgs {
  const delivered = String(order.fulfillment_method || "delivery").toLowerCase() === "delivery";
  const address = addressOf(order);
  const balanceDue = Math.max(0, Number(order.total ?? 0) - Number(order.advance_paid ?? 0));
  const courier = store.couriers?.find((c) => c.id === order.assigned_to);
  const noAddress = lang === "ar" ? "لم يُسجّل عنوان" : "No address recorded";
  return {
    brand: store.name,
    logoUrl: store.logoUrl,
    orderNumber: order.invoice_number || order.id.slice(0, 8),
    numberFormat: store.numberFormat,
    orderDate: formatDate(order.created_at || new Date().toISOString(), lang),
    fulfillmentStatus: order.fulfillment_status || order.status || undefined,
    fulfillmentStatusLabel: getFulfillmentBadgeDetails(
      order.fulfillment_status || order.status,
      lang,
      order.fulfillment_method,
    ).label,
    customerName: getOrderCustomerName(order) || null,
    customerPhone: getOrderCustomerPhone(order) || null,
    // A delivery with no address says so: "Store pickup" would send nobody out with it.
    deliveryAddress: delivered
      ? addressLines(address, lang).join(lang === "ar" ? "، " : ", ") || noAddress
      : null,
    courierName: courier ? courier.name || courier.email || null : null,
    deliveryNotes:
      [order.delivery_notes, address?.delivery_notes, order.notes]
        .map((note) => String(note ?? "").trim())
        .find(Boolean) ?? null,
    items: lines.map((line) => ({
      description: orderLineName(line, lang),
      quantity: Number(line.quantity || 1),
      selected_variant: line.selected_variant ?? null,
      product: line.product ?? line.products ?? null,
    })),
    isPaid: order.payment_status === "paid" || balanceDue <= 0,
    balanceDue,
    currency: order.currency ?? undefined,
    lang,
    brandAddons: store.brandAddons,
    storeVertical: store.storeVertical,
  };
}
