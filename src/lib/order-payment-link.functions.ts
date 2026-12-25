import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { allowTry, clientIp } from "@/lib/request-tries";
import type { OrderNumberFormat } from "@/lib/order-number";

/**
 * An order's payment page, read and written by the server with the service role (a visitor reads
 * no order). The link holds the invoice's own token; it shows the amount and the order's number,
 * and never the customer's name, phone or address. Nothing here records a payment: the receipt
 * waits for the team's check (`attach_order_transfer_receipt`).
 */

export type OrderPayment = {
  state: "open" | "paid" | "checking" | "closed";
  /** What is asked for now; 0 unless `open`. */
  due: number;
  /** The amount is an advance: the rest is paid later. */
  part: boolean;
  total: number;
  currency: string;
  number: number | null;
  numberFormat: OrderNumberFormat;
};

const LinkInput = z.object({ slug: z.string().min(1).max(64), token: z.string().uuid() });

async function orderOf(slug: string, token: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: order, error } = await supabaseAdmin
    .from("orders")
    .select("id, brand_id, invoice_number, total, currency, brands!inner(slug)")
    .eq("public_invoice_token", token)
    .eq("brands.slug", slug)
    .maybeSingle();
  if (error) {
    console.error("[orderPayment] order query failed", error);
    throw new Error("PAYMENT_PAGE_UNAVAILABLE");
  }
  return order ? { admin: supabaseAdmin, order } : null;
}

export const getOrderPayment = createServerFn({ method: "GET" })
  .validator((data: unknown) => LinkInput.parse(data))
  .handler(async ({ data }): Promise<OrderPayment | null> => {
    const found = await orderOf(data.slug, data.token);
    if (!found) return null;
    const { admin, order } = found;
    const [{ data: due, error }, { data: settings }] = await Promise.all([
      admin.rpc("order_payment_link_due", { p_order_id: order.id }),
      admin
        .from("business_settings")
        .select("currency, order_number_prefix, order_number_digits, benefit_enabled")
        .eq("brand_id", order.brand_id)
        .maybeSingle(),
    ]);
    if (error) {
      console.error("[orderPayment] amount query failed", error);
      throw new Error("PAYMENT_PAGE_UNAVAILABLE");
    }
    const answer = due as { state?: string; due?: number; part?: boolean } | null;
    const state = answer?.state;
    if (state !== "open" && state !== "paid" && state !== "checking" && state !== "closed")
      return null;
    // A store that stopped taking transfers has no payment page to offer.
    if (state === "open" && !settings?.benefit_enabled) return null;
    return {
      state,
      due: state === "open" ? Number(answer?.due ?? 0) : 0,
      part: Boolean(answer?.part),
      total: Number(order.total ?? 0),
      currency: order.currency || settings?.currency || "BHD",
      number: order.invoice_number,
      numberFormat: {
        order_number_prefix: settings?.order_number_prefix ?? null,
        order_number_digits: settings?.order_number_digits ?? null,
      },
    };
  });

export type SendReceiptResult =
  { ok: true } | { ok: false; code: "limited" | "changed" | "failed" };

export const sendOrderReceipt = createServerFn({ method: "POST" })
  .validator((data: unknown) => LinkInput.extend({ receiptId: z.string().uuid() }).parse(data))
  .handler(async ({ data }): Promise<SendReceiptResult> => {
    if (!allowTry(`pay:${clientIp()}`, Date.now())) return { ok: false, code: "limited" };
    const found = await orderOf(data.slug, data.token);
    if (!found) return { ok: false, code: "failed" };
    const { error } = await found.admin.rpc("attach_order_transfer_receipt", {
      p_invoice_token: data.token,
      p_receipt_id: data.receiptId,
    });
    if (!error) return { ok: true };
    // Paid, cancelled or already sent since the page opened: the page reads it again.
    if (error.message.includes("NOTHING_TO_PAY")) return { ok: false, code: "changed" };
    console.error("[sendOrderReceipt] failed", error);
    return { ok: false, code: "failed" };
  });
