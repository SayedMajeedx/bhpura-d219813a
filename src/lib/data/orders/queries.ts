import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { localDayRange } from "@/lib/day-range";
import { getCurrentUser } from "@/lib/auth/session";
import { readAll } from "../read-all";
import { orderPollInterval } from "./poll-interval";
import { NOT_SOLD_ORDER_FILTER } from "./sold-orders";
import { ordersKeys } from "./keys";
import {
  ORDER_COGS_SELECT,
  ORDER_DETAIL_SELECT,
  ORDER_FINANCE_SELECT,
  ORDER_LIST_SELECT,
  ORDER_RECENT_SELECT,
  ORDER_RECONCILIATION_SELECT,
} from "./selects";
import type { OrderDetail, OrderListRow, OrderScope } from "./types";
import {
  fetchCustomerMetricOrders,
  fetchCustomerOrders,
  fetchOrderForStory,
  fetchOrderInvoiceNumber,
  fetchOrdersForExport,
  fetchPromoOrders,
  fetchVariantSales,
} from "./readers";

/**
 * Admin order reads. Every fetcher filters by `brand_id` on top of RLS. A
 * courier only gets deliveries assigned to them. Screens use
 * `ordersQueries.*` so a key is always filled by the same fetcher.
 */

/**
 * Orders change while staff work: poll as a fallback for realtime, faster for couriers whose
 * phones drop the realtime socket. While the live connection is up it brings every change, so
 * the whole list is read again only every few minutes (it was every 30 seconds whatever the
 * connection, the speed review of 2026-11-22).
 */
const pollingFor = (scope: OrderScope) =>
  ({
    refetchInterval: () => orderPollInterval(scope, supabase.realtime.isConnected()),
    refetchOnWindowFocus: true,
  }) as const;

async function currentUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}

/** The brand's orders, newest first; a courier gets only their assigned deliveries. */
export async function fetchOrderList(brandId: string, scope: OrderScope): Promise<OrderListRow[]> {
  const courierId = scope === "assigned-courier" ? await currentUserId() : null;
  if (scope === "assigned-courier" && !courierId) return [];
  return readAll((from, to) => {
    let query = supabase
      .from("orders")
      .select(ORDER_LIST_SELECT, { count: "exact" })
      .eq("brand_id", brandId);
    if (courierId) {
      query = query.eq("assigned_to", courierId).eq("fulfillment_method", "delivery");
    }
    return query.order("created_at", { ascending: false }).order("id").range(from, to);
  });
}

/** One order of the brand; a courier can only open deliveries assigned to them. */
export async function fetchOrderDetail(
  brandId: string,
  orderId: string,
  scope: OrderScope,
): Promise<OrderDetail> {
  let query = supabase
    .from("orders")
    .select(ORDER_DETAIL_SELECT)
    .eq("id", orderId)
    .eq("brand_id", brandId);
  if (scope === "assigned-courier") {
    const userId = await currentUserId();
    if (!userId) throw new Error("Not authenticated");
    query = query.eq("assigned_to", userId).eq("fulfillment_method", "delivery");
  }
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Order not found. It may have been deleted.");
  return data;
}

/** An order still open: not finished and not undone (`orderReleased`'s statuses). */
const OPEN_ORDER_FILTER = "status.not.in.(completed,cancelled,canceled,refunded,voided,failed)";

/**
 * The dashboard's orders, newest first: those placed since `since` (an ISO moment) and every
 * order still open, however old, so its work and what is owed on it are not missed. The
 * dashboard once read every order the store ever had, with their lines, on each visit.
 */
export async function fetchDashboardOrders(brandId: string, since: string) {
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select(ORDER_FINANCE_SELECT, { count: "exact" })
      .eq("brand_id", brandId)
      .or(`created_at.gte.${since},${OPEN_ORDER_FILTER},fulfillment_status.eq.DELIVERY_FAILED`)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}
export type OrderFinanceRow = Awaited<ReturnType<typeof fetchDashboardOrders>>[number];

/** How many orders the brand has ever had (a count only, no rows). */
export async function fetchOrderCount(brandId: string) {
  const { count, error } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId);
  if (error) throw error;
  return count ?? 0;
}

/** The brand's latest orders. */
export async function fetchRecentOrders(brandId: string, limit: number) {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_RECENT_SELECT)
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
export type OrderRecentRow = Awaited<ReturnType<typeof fetchRecentOrders>>[number];

/** The brand's latest orders with their cash reconciliation status. */
export async function fetchReconciliationOrders(brandId: string, limit: number) {
  const { data, error } = await supabase
    .from("orders")
    .select(ORDER_RECONCILIATION_SELECT)
    .eq("brand_id", brandId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data ?? [];
}
export type OrderReconciliationRow = Awaited<ReturnType<typeof fetchReconciliationOrders>>[number];

/**
 * Orders whose lines count as COGS (every order that counts as sold: `sold-orders.ts`), created
 * in `[from, to]` (whole days, `YYYY-MM-DD`, on the reader's own clock like the reports; an empty
 * bound is open), newest first.
 */
export async function fetchCogsOrders(brandId: string, from: string, to: string) {
  const { since, before } = localDayRange(from, to);
  return readAll((first, last) => {
    let query = supabase
      .from("orders")
      .select(ORDER_COGS_SELECT, { count: "exact" })
      .eq("brand_id", brandId)
      .not("status", "in", NOT_SOLD_ORDER_FILTER)
      .order("created_at", { ascending: false })
      .order("id");
    if (since) query = query.gte("created_at", since);
    if (before) query = query.lt("created_at", before);
    return query.range(first, last);
  });
}
export type OrderCogsRow = Awaited<ReturnType<typeof fetchCogsOrders>>[number];

/**
 * Ready-made `useQuery` options. Spread them and add screen-specific options;
 * never override `queryFn`.
 */
export const ordersQueries = {
  customerMetrics: (brandId: string) =>
    queryOptions({
      queryKey: ordersKeys.customerMetrics(brandId),
      queryFn: () => fetchCustomerMetricOrders(brandId),
      enabled: Boolean(brandId),
      staleTime: 30_000,
    }),
  customerOrders: (brandId: string, customerId: string) =>
    queryOptions({
      queryKey: ordersKeys.customerOrders(brandId, customerId),
      queryFn: () => fetchCustomerOrders(brandId, customerId),
      enabled: Boolean(brandId && customerId),
    }),
  promoOrders: (brandId: string) =>
    queryOptions({
      queryKey: ordersKeys.promoUsage(brandId),
      queryFn: () => fetchPromoOrders(brandId),
      enabled: Boolean(brandId),
    }),
  variantSales: (brandId: string, days: number) =>
    queryOptions({
      queryKey: ordersKeys.variantSales(brandId, days),
      queryFn: () => fetchVariantSales(brandId, days),
      enabled: Boolean(brandId),
      staleTime: 30_000,
    }),
  exportRows: (brandId: string) =>
    queryOptions({
      queryKey: ordersKeys.exportRows(brandId),
      queryFn: () => fetchOrdersForExport(brandId),
      enabled: Boolean(brandId),
    }),
  story: (brandId: string, orderId: string) =>
    queryOptions({
      queryKey: ordersKeys.story(brandId, orderId),
      queryFn: () => fetchOrderForStory(brandId, orderId),
      enabled: Boolean(brandId && orderId),
      staleTime: 60_000,
    }),
  invoiceNumber: (brandId: string, orderId: string) =>
    queryOptions({
      queryKey: ordersKeys.invoiceNumber(brandId, orderId),
      queryFn: () => fetchOrderInvoiceNumber(brandId, orderId),
      enabled: Boolean(brandId && orderId),
      staleTime: 5 * 60_000,
    }),
  list: (brandId: string, scope: OrderScope) =>
    queryOptions({
      queryKey: ordersKeys.list(brandId, scope),
      queryFn: () => fetchOrderList(brandId, scope),
      staleTime: 30_000,
      ...pollingFor(scope),
    }),

  dashboard: (brandId: string, since: string) =>
    queryOptions({
      queryKey: ordersKeys.dashboard(brandId, since),
      queryFn: () => fetchDashboardOrders(brandId, since),
      staleTime: 60_000,
    }),

  count: (brandId: string) =>
    queryOptions({
      queryKey: ordersKeys.count(brandId),
      queryFn: () => fetchOrderCount(brandId),
      staleTime: 60_000,
    }),

  recent: (brandId: string, limit: number) =>
    queryOptions({
      queryKey: ordersKeys.recent(brandId, limit),
      queryFn: () => fetchRecentOrders(brandId, limit),
      staleTime: 60_000,
    }),

  reconciliation: (brandId: string, limit: number) =>
    queryOptions({
      queryKey: ordersKeys.reconciliation(brandId, limit),
      queryFn: () => fetchReconciliationOrders(brandId, limit),
    }),

  cogs: (brandId: string, from: string, to: string) =>
    queryOptions({
      queryKey: ordersKeys.cogs(brandId, from, to),
      queryFn: () => fetchCogsOrders(brandId, from, to),
    }),

  detail: (brandId: string, orderId: string, scope: OrderScope) =>
    queryOptions({
      queryKey: ordersKeys.detail(brandId, orderId, scope),
      queryFn: () => fetchOrderDetail(brandId, orderId, scope),
      ...pollingFor(scope),
    }),
};
