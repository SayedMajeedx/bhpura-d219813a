import { orderPurchaseEligible } from "@/lib/payments/order-purchase.server";
import { orderHandedOver } from "@/features/order-receipt/lib/order-track";
import { createServerFn } from "@tanstack/react-start";
import { allowTry, clientIp } from "@/lib/request-tries";
import { z } from "zod";
import {
  phoneMatches,
  returnOpen,
  receiptOpen,
  typedOrderNumber,
  type OrderReceipt,
  type ReceiptLine,
} from "@/features/order-receipt/lib/order-receipt";
import { estimateDays } from "@/lib/delivery-estimate";

/**
 * A shopper's own order, read by the server with the service role (a visitor reads no order):
 * the thank-you page's receipt, from the order's id while it is fresh (`receiptOpen`), and the
 * order tracking page, from its number and the phone it was placed with (`phoneMatches`). Both
 * answer null for anything else, so a wrong guess and a missing order look the same.
 */

const ORDER_COLUMNS = `
  id, brand_id, invoice_number, created_at, channel, currency, subtotal, discount, shipping,
  tax_amount, total, advance_paid, gift_card_paid, payment_method, payment_status, status, fulfillment_status,
  fulfillment_method, public_invoice_token, customer_phone_snapshot,
  delivered_at, completed_at,
  customers(phone),
  order_items(id, product_id, unit_price, description, name_ar, name_en, quantity, line_total, location, custom_field_values,
    products(name, name_ar, name_en))
`;

type OrderRow = {
  id: string;
  brand_id: string;
  invoice_number: number | null;
  created_at: string | null;
  channel: string | null;
  currency: string | null;
  subtotal: number | null;
  discount: number | null;
  shipping: number | null;
  tax_amount: number | null;
  total: number | null;
  advance_paid: number | null;
  gift_card_paid: number | null;
  payment_method: string | null;
  payment_status: string | null;
  status: string | null;
  fulfillment_status: string | null;
  fulfillment_method: string | null;
  public_invoice_token: string | null;
  customer_phone_snapshot: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  customers: { phone: string | null } | null;
  order_items: ReceiptLine[] | null;
};

type StoreRow = {
  brand_id: string;
  currency: string | null;
  order_number_prefix: string | null;
  order_number_digits: number | null;
  /** How long the store says a ready piece and a piece being made take, in its own words. */
  ready_estimate: string | null;
  tailored_estimate: string | null;
};

async function storeOf(slug: string): Promise<StoreRow | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: brand } = await supabaseAdmin
    .from("brands")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (!brand) return null;
  const { data: settings } = await supabaseAdmin
    .from("business_settings")
    .select(
      "currency, order_number_prefix, order_number_digits, delivery_estimate_ar, delivery_estimate_en, delivery_estimate_tailored_ar, delivery_estimate_tailored_en",
    )
    .eq("brand_id", brand.id)
    .maybeSingle();
  return {
    brand_id: brand.id,
    currency: settings?.currency ?? null,
    order_number_prefix: settings?.order_number_prefix ?? null,
    order_number_digits: settings?.order_number_digits ?? null,
    ready_estimate: settings?.delivery_estimate_ar || settings?.delivery_estimate_en || null,
    tailored_estimate:
      settings?.delivery_estimate_tailored_ar || settings?.delivery_estimate_tailored_en || null,
  };
}

const money = (value: number | null | undefined) => Number(value ?? 0) || 0;

function receiptOf(order: OrderRow, store: StoreRow): OrderReceipt {
  const lines = order.order_items ?? [];
  const tailored = lines.some((line) => line.location === "custom");
  return {
    invoiceNumber: order.invoice_number,
    numberFormat: {
      order_number_prefix: store.order_number_prefix,
      order_number_digits: store.order_number_digits,
    },
    createdAt: order.created_at ?? "",
    currency: order.currency || store.currency || "BHD",
    subtotal: money(order.subtotal),
    discount: money(order.discount),
    shipping: money(order.shipping),
    tax: money(order.tax_amount),
    total: money(order.total),
    paid: money(order.advance_paid),
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    status: order.status ?? "pending",
    fulfillmentStatus: order.fulfillment_status,
    fulfillmentMethod: order.fulfillment_method,
    invoiceToken: order.public_invoice_token,
    estimateDays: estimateDays(tailored ? store.tailored_estimate : store.ready_estimate),
    lines: lines.map((line) => ({
      id: line.id,
      product_id: line.product_id,
      unit_price: money(line.unit_price),
      description: line.description,
      name_ar: line.name_ar,
      name_en: line.name_en,
      products: line.products ?? null,
      quantity: Number(line.quantity ?? 0),
      line_total: money(line.line_total),
      location: line.location ?? null,
      custom_field_values: line.custom_field_values ?? null,
    })),
  };
}

export const getOrderReceipt = createServerFn({ method: "GET" })
  .validator((data: unknown) =>
    z.object({ slug: z.string().min(1).max(64), orderId: z.string().uuid() }).parse(data),
  )
  .handler(async ({ data }): Promise<OrderReceipt | null> => {
    const store = await storeOf(data.slug);
    if (!store) return null;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: order, error } = await supabaseAdmin
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", data.orderId)
      .eq("brand_id", store.brand_id)
      .maybeSingle();
    if (error) {
      console.error("[getOrderReceipt] order query failed", error);
      return null;
    }
    if (!order || !receiptOpen(order as unknown as OrderRow, Date.now())) return null;
    const row = order as unknown as OrderRow;
    return {
      ...receiptOf(row, store),
      purchaseEligible: await orderPurchaseEligible(supabaseAdmin, row),
    };
  });

/* Order tracking: a few tries an hour from one address, so neither a number nor a phone can be
   guessed by trying them all (`allowTry`). */

export type TrackResult =
  { found: true; receipt: OrderReceipt } | { found: false; limited: boolean };

const TrackInput = z.object({
  slug: z.string().min(1).max(64),
  number: z.string().min(1).max(32),
  phone: z.string().min(1).max(32),
});

/** The order a number and a phone name together, or null: the one way in without an account. */
async function matchedOrder(
  data: z.infer<typeof TrackInput>,
): Promise<{ store: StoreRow; row: OrderRow } | null> {
  const store = await storeOf(data.slug);
  if (!store) return null;
  const number = typedOrderNumber(data.number, store);
  if (number === null) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select(ORDER_COLUMNS)
    .eq("brand_id", store.brand_id)
    .eq("invoice_number", number)
    .maybeSingle();
  if (error || !order) return null;
  const row = order as unknown as OrderRow;
  const phone = row.customer_phone_snapshot || row.customers?.phone;
  return phoneMatches(phone, data.phone) ? { store, row } : null;
}

/** The order's parcels, and its returns when the store wrote a return policy. */
async function followUpOf(row: OrderRow): Promise<Pick<OrderReceipt, "parcels" | "returns">> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const handedOverAt = orderHandedOver(row.status ?? "", row.fulfillment_status)
    ? (row.delivered_at ?? row.completed_at)
    : null;
  const [parcels, policy, asked] = await Promise.all([
    supabaseAdmin
      .from("order_parcels")
      .select("number, carrier, tracking_number, tracking_url, created_at")
      .eq("order_id", row.id)
      .order("number")
      .limit(50),
    handedOverAt
      ? supabaseAdmin
          .from("brand_return_policies")
          .select("return_window_days")
          .eq("brand_id", row.brand_id)
          .maybeSingle()
      : null,
    handedOverAt
      ? supabaseAdmin
          .from("return_requests")
          .select("id", { count: "exact", head: true })
          .eq("order_id", row.id)
          .not("status", "in", "(cancelled,rejected)")
      : null,
  ]);
  const days = policy?.data?.return_window_days;
  return {
    parcels: (parcels.data ?? []).map((p) => ({
      number: p.number,
      carrier: p.carrier,
      trackingNumber: p.tracking_number,
      trackingUrl: p.tracking_url,
      createdAt: p.created_at,
    })),
    returns: handedOverAt && days ? { handedOverAt, days, asked: asked?.count ?? 0 } : null,
  };
}

export const trackOrder = createServerFn({ method: "POST" })
  .validator((data: unknown) => TrackInput.parse(data))
  .handler(async ({ data }): Promise<TrackResult> => {
    if (!allowTry(`track:${clientIp()}`, Date.now())) return { found: false, limited: true };
    const match = await matchedOrder(data);
    if (!match) return { found: false, limited: false };
    const receipt = { ...receiptOf(match.row, match.store), ...(await followUpOf(match.row)) };
    return { found: true, receipt };
  });

const ReturnInput = TrackInput.extend({
  lines: z
    .array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(999) }))
    .min(1)
    .max(100),
  reason: z.string().trim().min(1).max(200),
  details: z.string().trim().max(1000).optional(),
  compensation: z.enum(["refund_original", "store_credit", "exchange"]),
});

export type TrackedReturnResult =
  { ok: true; number: string } | { ok: false; code: "limited" | "late" | "asked" | "failed" };

/**
 * A return asked for from the tracking page, by the number and the phone that opened it: checked
 * again here, then written by the same database function as an account's request, which holds the
 * store's days, its left-out products and how many of each piece can still come back.
 */
export const requestTrackedReturn = createServerFn({ method: "POST" })
  .validator((data: unknown) => ReturnInput.parse(data))
  .handler(async ({ data }): Promise<TrackedReturnResult> => {
    if (!allowTry(`return:${clientIp()}`, Date.now())) return { ok: false, code: "limited" };
    const match = await matchedOrder(data);
    if (!match) return { ok: false, code: "failed" };
    const { returns } = await followUpOf(match.row);
    if (!returnOpen(returns, Date.now())) return { ok: false, code: "late" };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: answer, error } = await supabaseAdmin.rpc("rpc_create_return_request", {
      p_brand_id: match.store.brand_id,
      p_order_id: match.row.id,
      p_requested_by: "customer",
      p_reason: data.reason,
      p_reason_details: data.details ?? "",
      p_preferred_compensation: data.compensation,
      p_items: data.lines.map((l) => ({
        order_item_id: l.id,
        quantity: l.quantity,
        action_type: "return",
      })),
    });
    const result = answer as { success?: boolean; return_number?: string; error?: string } | null;
    if (!error && result?.success) return { ok: true, number: result.return_number ?? "" };
    if (error?.message.includes("EXCEEDS_PURCHASED_QUANTITY")) return { ok: false, code: "asked" };
    if (result?.error === "RETURN_WINDOW_EXPIRED") return { ok: false, code: "late" };
    console.error("[requestTrackedReturn] failed", error ?? result?.error);
    return { ok: false, code: "failed" };
  });
