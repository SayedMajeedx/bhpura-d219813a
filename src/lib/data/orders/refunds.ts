import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isRowId } from "@/lib/row-id";
import { ordersKeys } from "./keys";
import type { OrderRefund } from "@/features/orders/lib/refunds";

/**
 * Refunds of a cancelled order (migration 20270106100000): read by the store's staff, written only
 * by `record_order_refund`, the card refund's server step (`refundOrderToCard`) and an admin's
 * `resolve_pending_order_refund`. Under the order's keys, so refreshing the order refreshes them.
 */

export const refundKeys = {
  forOrder: (brandId: string, orderId: string) =>
    [...ordersKeys.all(brandId), "refunds", orderId] as const,
};

export async function fetchOrderRefunds(orderId: string): Promise<OrderRefund[]> {
  const { data, error } = await supabase
    .from("order_refunds")
    .select("id, amount, currency, method, status, reference, note, failure, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    amount: Number(row.amount),
    currency: row.currency,
    method: row.method,
    status: row.status,
    reference: row.reference,
    note: row.note,
    failure: row.failure,
    createdAt: row.created_at,
  }));
}

export const refundQueries = {
  forOrder: (brandId: string, orderId: string, enabled = true) =>
    queryOptions({
      queryKey: refundKeys.forOrder(brandId, orderId),
      queryFn: () => fetchOrderRefunds(orderId),
      enabled: enabled && isRowId(orderId),
      staleTime: 30_000,
    }),
};

export async function recordOrderRefund(input: {
  orderId: string;
  amount: number;
  method: string;
  reference?: string;
  note?: string;
  requestId: string;
}) {
  const { data, error } = await supabase.rpc("record_order_refund", {
    p_order_id: input.orderId,
    p_amount: input.amount,
    p_method: input.method,
    p_reference: input.reference?.trim() || undefined,
    p_note: input.note?.trim() || undefined,
    p_request_id: input.requestId,
  });
  if (error) throw error;
  return data;
}

export async function resolvePendingRefund(
  refundId: string,
  refunded: boolean,
  reference?: string,
) {
  const { error } = await supabase.rpc("resolve_pending_order_refund", {
    p_refund_id: refundId,
    p_refunded: refunded,
    p_reference: reference?.trim() || undefined,
  });
  if (error) throw error;
}
