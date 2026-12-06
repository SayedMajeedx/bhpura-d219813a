import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isRowId } from "@/lib/row-id";
import { ordersKeys } from "./keys";
import type { DeliveryAttempt } from "@/features/orders/lib/delivery-failure";

/**
 * Deliveries that could not be made (migration 20270105100000): written only by
 * `record_failed_delivery` (the order's courier or its order staff), read by the store's staff and
 * by the courier who had it. Under the order's keys, so refreshing the order refreshes them.
 */

export const deliveryAttemptKeys = {
  forOrder: (brandId: string, orderId: string) =>
    [...ordersKeys.all(brandId), "delivery-attempts", orderId] as const,
};

export type FailedDeliveryResult = { order_id: string; attempt: number; reason: string };

export async function recordFailedDelivery(
  orderId: string,
  reason: string,
  note?: string | null,
): Promise<FailedDeliveryResult> {
  const { data, error } = await supabase.rpc("record_failed_delivery", {
    p_order_id: orderId,
    p_reason: reason,
    p_note: note?.trim() || undefined,
  });
  if (error) throw error;
  return data as unknown as FailedDeliveryResult;
}

export async function fetchDeliveryAttempts(orderId: string): Promise<DeliveryAttempt[]> {
  const { data, error } = await supabase
    .from("order_delivery_attempts")
    .select("id, reason, note, courier_id, created_at")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    reason: row.reason,
    note: row.note,
    courierId: row.courier_id,
    createdAt: row.created_at,
  }));
}

export const deliveryAttemptQueries = {
  forOrder: (brandId: string, orderId: string, enabled = true) =>
    queryOptions({
      queryKey: deliveryAttemptKeys.forOrder(brandId, orderId),
      queryFn: () => fetchDeliveryAttempts(orderId),
      enabled: enabled && isRowId(orderId),
      staleTime: 30_000,
    }),
};
