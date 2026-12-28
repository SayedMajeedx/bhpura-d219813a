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
  product_id: string | null;
  archived_at?: string | null;
  selling_price?: Num;
  original_price?: Num;
  cost_price?: Num;
};

type CatalogProduct = {
  id: string;
  archived_at?: string | null;
  base_price?: Num;
  item_kind?: string | null;
};

export type OrderCopy = {
  order: Pick<
    DraftOrder,
    "customer_id" | "shipping_address_id" | "fulfillment_method" | "branch_id" | "delivery_notes"
  > & { customers?: unknown };
  items: OrderItem[];
  /** Lines that cannot be recreated safely, named so staff are told. */
  left: string[];
  /** Old custom answers, extras and hand-entered prices need staff review. */
  review: string[];
};

const firstLine = (text: string | null | undefined) =>
  String(text ?? "")
    .split("\n")[0]!
    .trim();

/** An order that can be started again: not an appointment, whose day has to be booked. */
export function canCopyOrder(order: Pick<Order, "id" | "fulfillment_method">): boolean {
  return (
    order.id !== "new" &&
    String(order.fulfillment_method ?? "")
      .trim()
      .toLowerCase() !== "appointment"
  );
}

export function copyOfOrder(
  source: Order,
  variants: readonly CatalogVariant[],
  products: readonly CatalogProduct[],
): OrderCopy {
  const byId = new Map(variants.filter((v) => !v.archived_at).map((v) => [v.id, v]));
  const byProduct = new Map(products.filter((p) => !p.archived_at).map((p) => [p.id, p]));
  const items: OrderItem[] = [];
  const left: string[] = [];
  const review: string[] = [];
  for (const row of source.order_items ?? []) {
    const name = firstLine(row.description) || row.name_en || row.name_ar || row.id;
    // System-generated charges, invalid quantities and gifts are not carried into a new order.
    if (
      row.gift_line ||
      (!row.product_id && (row.name_ar || row.name_en)) ||
      !Number.isSafeInteger(Number(row.quantity)) ||
      Number(row.quantity) < 1
    ) {
      left.push(name);
      continue;
    }
    const { id: _id, revision: _revision, ...line } = orderItemFromRow(row);
    if (!line.product_id) {
      if (!Number.isFinite(line.unit_price) || line.unit_price < 0) {
        left.push(name);
        continue;
      }
      review.push(name);
      items.push(recalcOrderItem({ ...line, unit_cost: null }));
      continue;
    }
    const variant = line.variant_id ? byId.get(line.variant_id) : undefined;
    const product = byProduct.get(line.product_id);
    const priceValue = variant?.selling_price ?? product?.base_price;
    const price = Number(priceValue);
    if (
      !product ||
      product.item_kind === "service" ||
      !variant ||
      variant.product_id !== product.id ||
      priceValue == null ||
      String(priceValue).trim() === "" ||
      !Number.isFinite(price) ||
      price < 0
    ) {
      left.push(name);
      continue;
    }
    if (
      line.location === "custom" ||
      line.customizations.length ||
      line.custom_field_values?.length
    )
      review.push(name);
    const was = Number(variant.original_price ?? 0);
    items.push(
      recalcOrderItem({
        ...line,
        unit_price: price,
        original_price: Number.isFinite(was) && was > price ? was : null,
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
    },
    items,
    left,
    review,
  };
}

const copyKey = (brandId: string) => `boutq_order_copy_${brandId}`;

/** Keeps the copy for the new order's page, in this tab only. */
export function keepOrderCopy(brandId: string, copy: OrderCopy): void {
  sessionStorage.setItem(copyKey(brandId), JSON.stringify(copy));
}

/** A failed navigation must not leave a copy waiting for an unrelated new order. */
export function discardOrderCopy(brandId: string, copy: OrderCopy): void {
  if (sessionStorage.getItem(copyKey(brandId)) === JSON.stringify(copy)) {
    sessionStorage.removeItem(copyKey(brandId));
  }
}

/** The copy waiting for the new order's page, once: a later new order opens blank. */
function takeOrderCopy(brandId: string): OrderCopy | null {
  try {
    const kept = sessionStorage.getItem(copyKey(brandId));
    if (!kept) return null;
    // Removed a moment later: React may run the page's opening step twice, and the second run
    // once found no copy and opened the order with its pieces and no customer.
    setTimeout(() => {
      if (sessionStorage.getItem(copyKey(brandId)) === kept)
        sessionStorage.removeItem(copyKey(brandId));
    }, 0);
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
  // A historical delivery discount/fee belongs to the old order, not the new one.
  const {
    customer_id,
    customers,
    shipping_address_id,
    fulfillment_method,
    branch_id,
    delivery_notes,
  } = copy.order;
  const method = ["delivery", "pickup", "digital"].includes(String(fulfillment_method))
    ? fulfillment_method
    : blank.fulfillment_method;
  const fee =
    method === "delivery" ? Number((settings as { delivery_fee?: unknown })?.delivery_fee ?? 0) : 0;
  const shipping = Number.isFinite(fee) && fee >= 0 ? fee : 0;
  return {
    order: {
      ...blank,
      customer_id,
      customers: customers as DraftOrder["customers"],
      shipping_address_id: method === "delivery" ? shipping_address_id : null,
      fulfillment_method: method,
      branch_id,
      delivery_notes: method === "delivery" ? delivery_notes : "",
      shipping,
      total: shipping,
    },
    items: copy.items,
  };
}
