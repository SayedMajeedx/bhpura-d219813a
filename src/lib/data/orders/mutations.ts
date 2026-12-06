import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { ordersKeys } from "./keys";

/**
 * Admin order writes. Every write is scoped by `brand_id` on top of RLS and
 * typed against the generated schema, so a column that does not exist fails
 * the type check instead of the request. After a write, call
 * `invalidateOrders`: it refreshes the queue and any open order of the brand.
 */

export type OrderPatch = TablesUpdate<"orders">;
export type NewOrder = TablesInsert<"orders">;
export type NewOrderItem = TablesInsert<"order_items">;

/** The queue and every open order of the brand are stale after a write. */
export function invalidateOrders(qc: QueryClient, brandId: string) {
  return qc.invalidateQueries({ queryKey: ordersKeys.all(brandId) });
}

/** Changes columns of one order of the brand. */
export async function updateOrder(brandId: string, orderId: string, patch: OrderPatch) {
  const { error } = await supabase
    .from("orders")
    .update(patch)
    .eq("id", orderId)
    .eq("brand_id", brandId);
  if (error) throw error;
}

/** What may go with a stage change: see `set_order_stage` (migration 20270104100000). */
export type OrderStageOptions = {
  /** Present: assign this courier (null takes the courier off). Deliveries only. */
  courierId?: string | null;
  deliveryNotes?: string | null;
  /** An admin lets an order not yet paid up front go ahead. */
  override?: boolean;
  /** Why a closed order is reopened (needed for it). */
  reason?: string;
};

export type OrderStageResult = {
  order_id: string;
  fulfillment_status: string;
  status: string;
  changed: boolean;
};

/**
 * Moves an order to a stage. The only way a person changes an order's stage or status: the
 * database checks who may, which stages the order's kind has, that a closed order stays closed
 * and that what it owes up front is in, and sets `status` from the stage. A refusal is thrown
 * with its code (read it with `stageProblemWords`, `src/lib/order-stage-rules.ts`).
 */
export async function setOrderStage(
  orderId: string,
  stage: string,
  options: OrderStageOptions = {},
): Promise<OrderStageResult> {
  const payload: Record<string, Json> = {};
  if (options.courierId !== undefined) payload.courier_id = options.courierId;
  if (options.deliveryNotes !== undefined) payload.delivery_notes = options.deliveryNotes;
  if (options.override) payload.override = true;
  if (options.reason) payload.reason = options.reason;
  const { data, error } = await supabase.rpc("set_order_stage", {
    p_order_id: orderId,
    p_stage: stage,
    p_options: payload,
  });
  if (error) throw error;
  return data as unknown as OrderStageResult;
}

/** Points the brand's orders that ship to one saved address at another. */
export async function moveOrdersToAddress(
  brandId: string,
  fromAddressId: string,
  toAddressId: string,
) {
  const { error } = await supabase
    .from("orders")
    .update({ shipping_address_id: toAddressId })
    .eq("shipping_address_id", fromAddressId)
    .eq("brand_id", brandId);
  if (error) throw error;
}

/**
 * Creates an order with its lines. If the lines fail, the order is deleted
 * again so no empty order is left behind. Returns the new order's id.
 */
export async function createOrderWithItems(
  brandId: string,
  order: NewOrder,
  items: (orderId: string) => NewOrderItem[],
): Promise<string> {
  const { data: created, error } = await supabase
    .from("orders")
    .insert({ ...order, brand_id: brandId })
    .select("id")
    .single();
  if (error || !created) throw error ?? new Error("ORDER_CREATE_FAILED");

  const rows = items(created.id);
  if (rows.length > 0) {
    const { error: itemError } = await supabase.from("order_items").insert(rows);
    if (itemError) {
      await supabase.from("orders").delete().eq("id", created.id).eq("brand_id", brandId);
      throw itemError;
    }
  }
  return created.id;
}

/**
 * Replaces an order's lines in one transaction on the server (stock is
 * released and reserved again). Fails with INSUFFICIENT_STOCK when a line
 * cannot be reserved.
 */
export async function replaceOrderItems(orderId: string, items: NewOrderItem[]) {
  const { error } = await supabase.rpc("replace_order_items", {
    p_order_id: orderId,
    p_items: items as unknown as Json,
  });
  if (error) throw error;
}

/**
 * Approves a transfer (BenefitPay or bank). The database decides what it records: the advance
 * of an order placed under an advance rule (the balance stays due on delivery), or the whole
 * total, and whether a booking paid after its hold ran out lost its day meanwhile. This is the only way a transfer is validated, from the order page and from the list.
 */
export async function approveBenefitPayment(orderId: string) {
  const { data, error } = await supabase.rpc("approve_benefit_payment", { p_order_id: orderId });
  if (error) throw error;
  const result = (data ?? {}) as {
    advance_only?: boolean;
    already_paid?: boolean;
    slot_taken?: boolean;
  };
  return {
    advanceOnly: result.advance_only === true,
    alreadyPaid: result.already_paid === true,
    // Recorded, and the booking not confirmed: its day was taken after its hold ran out.
    slotTaken: result.slot_taken === true,
  };
}

/**
 * Completes a delivery and records the cash collected, in one server
 * transaction, for the assigned courier or the brand's staff (bug #14).
 * Returns the error instead of throwing.
 */
export async function courierCompleteDelivery(
  orderId: string,
  collectedAmount: number,
  notes: string | null,
) {
  const { error } = await supabase.rpc("courier_complete_delivery", {
    p_order_id: orderId,
    p_collected_amount: collectedAmount,
    p_notes: notes ?? undefined,
  });
  return error;
}
