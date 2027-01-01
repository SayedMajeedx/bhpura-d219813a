import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isRowId } from "@/lib/row-id";
import { ordersKeys } from "./keys";
import { readAll } from "../read-all";
import type { Parcel, ParcelLine } from "@/features/orders/lib/parcels";

/**
 * An order's parcels (migration 20270110100000): written only by `record_order_parcel` and
 * `remove_order_parcel` (the store's order staff), read by the store's staff and by the order's
 * own customer. Under the order's keys, so refreshing the order refreshes them.
 */

export const PARCEL_SELECT =
  "id, number, carrier, tracking_number, tracking_url, created_at, order_parcel_lines(order_item_id, quantity)";

export type ParcelRow = {
  id: string;
  number: number;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  created_at: string;
  order_parcel_lines?: Array<{ order_item_id: string; quantity: number }> | null;
};

export function parcelOf(row: ParcelRow): Parcel {
  return {
    id: row.id,
    number: row.number,
    carrier: row.carrier,
    trackingNumber: row.tracking_number,
    trackingUrl: row.tracking_url,
    createdAt: row.created_at,
    lines: (row.order_parcel_lines ?? []).map((l) => ({
      orderItemId: l.order_item_id,
      quantity: l.quantity,
    })),
  };
}

export const parcelKeys = {
  forOrder: (brandId: string, orderId: string) =>
    [...ordersKeys.all(brandId), "parcels", orderId] as const,
};

export async function fetchOrderParcels(brandId: string, orderId: string): Promise<Parcel[]> {
  const rows = await readAll((from, to) =>
    supabase
      .from("order_parcels")
      .select(PARCEL_SELECT, { count: "exact" })
      .eq("brand_id", brandId)
      .eq("order_id", orderId)
      .order("number", { ascending: true })
      .range(from, to),
  );
  return rows.map((row) => parcelOf(row as unknown as ParcelRow));
}

export const parcelQueries = {
  forOrder: (brandId: string, orderId: string, enabled = true) =>
    queryOptions({
      queryKey: parcelKeys.forOrder(brandId, orderId),
      queryFn: () => fetchOrderParcels(brandId, orderId),
      enabled: enabled && isRowId(orderId),
      staleTime: 30_000,
    }),
};

export async function recordOrderParcel(input: {
  orderId: string;
  lines: ParcelLine[];
  carrier?: string;
  trackingNumber?: string;
  trackingUrl?: string;
  requestId: string;
}): Promise<{ parcel_id: string; number: number }> {
  const { data, error } = await supabase.rpc("record_order_parcel", {
    p_order_id: input.orderId,
    p_lines: input.lines.map((l) => ({ order_item_id: l.orderItemId, quantity: l.quantity })),
    p_carrier: input.carrier?.trim() || undefined,
    p_tracking_number: input.trackingNumber?.trim() || undefined,
    p_tracking_url: input.trackingUrl?.trim() || undefined,
    p_request_id: input.requestId,
  });
  if (error) throw error;
  return data as unknown as { parcel_id: string; number: number };
}

export async function removeOrderParcel(parcelId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_order_parcel", { p_parcel_id: parcelId });
  if (error) throw error;
}

/** The carrier, number and link of a parcel already recorded; its pieces are never changed. */
export async function correctParcelTracking(input: {
  parcelId: string;
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
}): Promise<void> {
  const { error } = await supabase.rpc("correct_order_parcel_tracking", {
    p_parcel_id: input.parcelId,
    p_carrier: input.carrier.trim() || undefined,
    p_tracking_number: input.trackingNumber.trim() || undefined,
    p_tracking_url: input.trackingUrl.trim() || undefined,
  });
  if (error) throw error;
}

/** The database holds the order lock while checking allocations and advancing its stage. */
export async function advanceOrderAfterParcels(
  orderId: string,
  expectedStage: string,
): Promise<void> {
  const { error } = await supabase.rpc("advance_order_after_parcels", {
    p_order_id: orderId,
    p_expected_stage: expectedStage,
  });
  if (error) throw error;
}
