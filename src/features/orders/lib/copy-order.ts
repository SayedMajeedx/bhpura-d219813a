import type { DraftOrder, Order, OrderItem } from "@/features/orders/types";
import { newDraftOrder, orderItemFromRow, recalcOrderItem } from "./order-editor";
import { newLineCost } from "./line-costs";

/**
 * A new order started from an earlier one: the same customer, address and pieces at today's
 * prices, for staff to check and save. Nothing is saved until they do. What belonged to the first
 * order alone stays behind: its number, payments, discounts, stage, dates, and the lines that are
 * a gift's or an alteration's charge.
 */

type Num = number | string | null | undefined;
type CatalogVariant = {
  id: string;
  selling_price?: Num;
  original_price?: Num;
  cost_price?: Num;
};

export type OrderCopy = {
  order: Pick<
    DraftOrder,
    | "customer_id"
    | "shipping_address_id"
    | "fulfillment_method"
    | "branch_id"
    | "delivery_notes"
    | "shipping"
  > & { customers?: unknown };
  items: OrderItem[];
  /** The pieces the store no longer sells, left out: named so staff are told. */
  left: string[];
};

const firstLine = (text: string | null | undefined) =>
  String(text ?? "")
    .split("\n")[0]!
    .trim();

/** An order that can be started again: not an appointment, whose day has to be booked. */
export function canCopyOrder(order: Pick<Order, "id" | "fulfillment_method">): boolean {
  return order.id !== "new" && String(order.fulfillment_method ?? "") !== "appointment";
}

export function copyOfOrder(source: Order, variants: readonly CatalogVariant[]): OrderCopy {
  const byId = new Map(variants.map((v) => [v.id, v]));
  const items: OrderItem[] = [];
  const left: string[] = [];
  for (const row of source.order_items ?? []) {
    // The gift card, an add-on or an alteration's charge: written by the database, never sold alone.
    if (row.gift_line || (!row.product_id && (row.name_ar || row.name_en))) continue;
    const { id: _id, revision: _revision, ...line } = orderItemFromRow(row);
    if (!line.product_id) {
      items.push(recalcOrderItem(line as OrderItem));
      continue;
    }
    const variant = line.variant_id ? byId.get(line.variant_id) : undefined;
    if (!variant) {
      left.push(firstLine(line.description));
      continue;
    }
    const price = Number(variant.selling_price ?? 0);
    const was = Number(variant.original_price ?? 0);
    items.push(
      recalcOrderItem({
        ...line,
        unit_price: price,
        original_price: was > price ? was : null,
        unit_cost: newLineCost(variant.cost_price),
      } as OrderItem),
    );
  }
  return {
    order: {
      customer_id: source.customer_id ?? null,
      customers: source.customers ?? null,
      shipping_address_id: source.shipping_address_id ?? null,
      fulfillment_method: source.fulfillment_method,
      branch_id: source.branch_id ?? null,
      delivery_notes: source.delivery_notes ?? "",
      shipping: Number(source.shipping ?? 0),
    },
    items,
    left,
  };
}

const copyKey = (brandId: string) => `boutq_order_copy_${brandId}`;

/** Keeps the copy for the new order's page, in this tab only. */
export function keepOrderCopy(brandId: string, copy: OrderCopy): void {
  sessionStorage.setItem(copyKey(brandId), JSON.stringify(copy));
}

/** The copy waiting for the new order's page, once: a later new order opens blank. */
function takeOrderCopy(brandId: string): OrderCopy | null {
  try {
    const kept = sessionStorage.getItem(copyKey(brandId));
    if (!kept) return null;
    // Removed a moment later: React may run the page's opening step twice, and the second run
    // once found no copy and opened the order with its pieces and no customer.
    setTimeout(() => sessionStorage.removeItem(copyKey(brandId)), 0);
    const copy = JSON.parse(kept) as OrderCopy;
    return Array.isArray(copy?.items) && copy.order ? copy : null;
  } catch {
    return null;
  }
}

/** What `/orders/new` opens on: the copy staff just asked for, else the store's blank draft. */
export function openingDraft(
  settings: unknown,
  brandId: string,
  today: string,
): { order: DraftOrder; items: OrderItem[] } {
  const blank = newDraftOrder(settings, brandId, today);
  const copy = takeOrderCopy(brandId);
  if (!copy) return { order: blank, items: [] };
  return { order: { ...blank, ...(copy.order as Partial<DraftOrder>) }, items: copy.items };
}
