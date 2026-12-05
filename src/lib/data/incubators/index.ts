import { isRowId } from "@/lib/row-id";
import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { readAll } from "../read-all";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { fetchVariantCosts, withVariantCosts } from "@/lib/data/catalog/costs";

/**
 * Incubators (consignment partners): the partners, the stock held at each,
 * their sales and the payments received, plus the stock moves between the
 * store and a partner. Everything sits under `["incubators", brandId]`, so one
 * `invalidateIncubators` refreshes the page and the batch transfer modal.
 * Stock moves also change the variants' main stock: refresh the catalog too.
 */

export const incubatorsKeys = {
  all: (brandId: string) => ["incubators", brandId] as const,
  list: (brandId: string) => [...incubatorsKeys.all(brandId), "list"] as const,
  active: (brandId: string) => [...incubatorsKeys.all(brandId), "active"] as const,
  inventory: (brandId: string) => [...incubatorsKeys.all(brandId), "inventory"] as const,
  sales: (brandId: string) => [...incubatorsKeys.all(brandId), "sales"] as const,
  payments: (brandId: string) => [...incubatorsKeys.all(brandId), "payments"] as const,
  /** Which sales each payment settled. */
  allocations: (brandId: string) => [...incubatorsKeys.all(brandId), "allocations"] as const,
  /** Every partner's figures and settlement, as of a day on the reader's calendar. */
  summaries: (brandId: string, today: string, timeZone: string) =>
    [...incubatorsKeys.all(brandId), "summaries", today, timeZone] as const,
  /** One partner's history, a page at a time. */
  movements: (brandId: string, incubatorId: string, page: number, pageSize: number) =>
    [...incubatorsKeys.all(brandId), "movements", incubatorId, page, pageSize] as const,
  /** The pieces orders have taken from partners (who hands over what). */
  orderHolds: (brandId: string) => [...incubatorsKeys.all(brandId), "order-holds"] as const,
  orderPickups: (brandId: string, orderId: string) =>
    [...incubatorsKeys.orderHolds(brandId), orderId] as const,
  /** Every numbered transfer with its lines (send, return, move), newest first. */
  transfers: (brandId: string) => [...incubatorsKeys.all(brandId), "transfers"] as const,
  /** Variants with a quantity at partners, to check against what the partners hold. */
  partnerTotals: (brandId: string) => [...incubatorsKeys.all(brandId), "partner-totals"] as const,
  /** Some products' variants with what each incubator holds (batch transfer). */
  batchVariants: (brandId: string, productIds: readonly string[]) =>
    [...incubatorsKeys.all(brandId), "batch-variants", productIds.join(",")] as const,
};

// ── Reads ───────────────────────────────────────────────────────────────────

/** The brand's incubators by name. */
export async function fetchIncubators(brandId: string) {
  const { data, error } = await supabase
    .from("incubators")
    .select("*")
    .eq("brand_id", brandId)
    .order("name");
  if (error) throw error;
  return data ?? [];
}

/** The brand's active incubators, oldest first, with their commission terms. */
export async function fetchActiveIncubators(brandId: string) {
  const { data, error } = await supabase
    .from("incubators")
    .select(
      "id, name, commission_type, commission_value, currency, settlement_day, is_active, code_prefix",
    )
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** Stock held at every incubator with its variant and product, latest change first. */
export async function fetchIncubatorInventory(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("incubator_inventory")
      .select(
        "*, product_variants(id,sku,barcode,size,color,stock_main,stock_incubator,selling_price,products(id,name,name_ar,name_en,image_url))",
        { count: "exact" },
      )
      .eq("brand_id", brandId)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/**
 * Every numbered transfer of the brand with a copy of its lines (migration 20261212100000),
 * newest first, read to its end: the partner page lists a partner's and makes their sheets.
 */
export async function fetchIncubatorTransfers(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("incubator_transfers")
      .select("*, incubator_transfer_items(*)", { count: "exact" })
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/** Every incubator sale with the piece that was sold, newest first. */
export async function fetchIncubatorSales(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("incubator_sales")
      .select("*, product_variants(sku,size,color,products(name,name_ar))", { count: "exact" })
      .eq("brand_id", brandId)
      .order("sold_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/** Every payment received from incubators, newest first. */
export async function fetchIncubatorPayments(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("incubator_payments")
      .select("*", { count: "exact" })
      .eq("brand_id", brandId)
      .order("payment_date", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/**
 * Which sales each payment settled. A payment is spread over the partner's oldest unpaid
 * sales by the database when it is recorded; the rows have no brand of their own, so they
 * are read through their payment's.
 */
export async function fetchIncubatorPaymentAllocations(brandId: string) {
  const data = await readAll((from, to) =>
    supabase
      .from("incubator_payment_allocations")
      .select("payment_id, sale_id, amount, incubator_payments!inner(brand_id)", {
        count: "exact",
      })
      .eq("incubator_payments.brand_id", brandId)
      .order("id")
      .range(from, to),
  );
  return data.map((row) => ({
    payment_id: row.payment_id,
    sale_id: row.sale_id,
    amount: Number(row.amount),
  }));
}

/**
 * One page of a partner's history, newest first, with how many lines there are in all: every
 * time pieces went to the partner, came back, were sold there or were taken by a store order.
 */
export async function fetchIncubatorMovements(args: {
  brandId: string;
  incubatorId: string;
  page: number;
  pageSize: number;
}) {
  const from = (Math.max(1, args.page) - 1) * args.pageSize;
  const { data, count, error } = await supabase
    .from("incubator_movements")
    .select(
      "id, incubator_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, notes, occurred_at, product_variants(sku,size,color,products(name,name_ar))",
      { count: "exact" },
    )
    .eq("brand_id", args.brandId)
    .eq("incubator_id", args.incubatorId)
    .order("occurred_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, from + args.pageSize - 1);
  if (error) throw error;
  return { rows: data ?? [], total: count ?? 0 };
}

const PARTNER_HOLD_SELECT =
  "order_id, variant_id, incubator_id, quantity, incubators(name, phone), product_variants(sku, size, color, products(name, name_ar)), orders(invoice_number, status, fulfillment_status, pickup_incubator_id, customer_name_snapshot)";

/**
 * The pieces orders have taken from partners. When the store's own stock runs out, an order
 * takes a piece held at a partner (the order engine picks the partner and lowers its count):
 * each row says which partner is to hand over what, for which order.
 */
export async function fetchPartnerOrderHolds(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("order_incubator_allocations")
      .select(PARTNER_HOLD_SELECT, { count: "exact" })
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .order("order_id")
      .order("variant_id")
      .order("incubator_id")
      .range(from, to),
  );
}

/** The pieces one order takes from partners. */
export async function fetchOrderPartnerPickups(brandId: string, orderId: string) {
  const { data, error } = await supabase
    .from("order_incubator_allocations")
    .select(PARTNER_HOLD_SELECT)
    .eq("brand_id", brandId)
    .eq("order_id", orderId);
  if (error) throw error;
  return data ?? [];
}

/**
 * The brand's variants that say they have pieces at partners. Compared with what the partners
 * hold (`partnerStockMismatches`): the two are kept equal by the database, and the partners'
 * page says so if they ever differ.
 */
export async function fetchPartnerTotals(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("product_variants")
      .select("id, sku, size, color, stock_incubator, products(name, name_ar)", { count: "exact" })
      .eq("brand_id", brandId)
      .gt("stock_incubator", 0)
      .order("id")
      .range(from, to),
  );
}

/** More product ids than this are not put in the address: the whole brand is read instead. */
export const BATCH_VARIANTS_ID_LIMIT = 60;

/**
 * Some products' variants with the stock each incubator holds of them. A long list of products
 * (the partners' page offers the whole catalog) is not sent as ids: hundreds of them make an
 * address the server refuses, so the brand's variants are read and the wanted ones kept.
 */
export async function fetchBatchTransferVariants(brandId: string, productIds: readonly string[]) {
  if (productIds.length === 0) return [];
  const byIds = productIds.length <= BATCH_VARIANTS_ID_LIMIT;
  const data = await readAll((from, to) => {
    const base = supabase
      .from("product_variants")
      .select(
        "id, product_id, sku, barcode, size, color, stock_main, stock_incubator, selling_price, incubator_inventory(quantity, incubator_id)",
        { count: "exact" },
      )
      .eq("brand_id", brandId)
      .is("archived_at", null);
    return (byIds ? base.in("product_id", [...productIds]) : base).order("id").range(from, to);
  });
  const wanted = new Set(productIds);
  const rows = byIds ? data : data.filter((row) => wanted.has(row.product_id));
  return withVariantCosts(rows, await fetchVariantCosts(brandId));
}

/**
 * Every partner's figures, added up by the database (so they do not depend on how many sales
 * the page has loaded), with its settlement: when the last and the next one fall, and what is
 * overdue. `today` and `timeZone` are the reader's own calendar day and zone.
 */
export async function fetchIncubatorSummaries(brandId: string, today: string, timeZone: string) {
  const { data, error } = await supabase.rpc("incubator_summaries", {
    p_brand_id: brandId,
    p_today: today,
    p_tz: timeZone,
  });
  if (error) throw error;
  return data ?? [];
}

export const incubatorsQueries = {
  batchVariants: (brandId: string, productIds: readonly string[]) =>
    queryOptions({
      queryKey: incubatorsKeys.batchVariants(brandId, productIds),
      queryFn: () => fetchBatchTransferVariants(brandId, productIds),
      enabled: Boolean(brandId) && productIds.length > 0,
      staleTime: 10_000,
    }),
  list: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.list(brandId),
      queryFn: () => fetchIncubators(brandId),
      enabled: Boolean(brandId),
    }),
  active: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.active(brandId),
      queryFn: () => fetchActiveIncubators(brandId),
      enabled: Boolean(brandId),
      staleTime: 30_000,
    }),
  inventory: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.inventory(brandId),
      queryFn: () => fetchIncubatorInventory(brandId),
      enabled: Boolean(brandId),
    }),
  sales: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.sales(brandId),
      queryFn: () => fetchIncubatorSales(brandId),
      enabled: Boolean(brandId),
    }),
  payments: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.payments(brandId),
      queryFn: () => fetchIncubatorPayments(brandId),
      enabled: Boolean(brandId),
    }),
  allocations: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.allocations(brandId),
      queryFn: () => fetchIncubatorPaymentAllocations(brandId),
      enabled: Boolean(brandId),
    }),
  movements: (brandId: string, incubatorId: string, page: number, pageSize: number) =>
    queryOptions({
      queryKey: incubatorsKeys.movements(brandId, incubatorId, page, pageSize),
      queryFn: () => fetchIncubatorMovements({ brandId, incubatorId, page, pageSize }),
      enabled: Boolean(brandId && incubatorId),
    }),
  summaries: (brandId: string, today: string, timeZone: string) =>
    queryOptions({
      queryKey: incubatorsKeys.summaries(brandId, today, timeZone),
      queryFn: () => fetchIncubatorSummaries(brandId, today, timeZone),
      enabled: Boolean(brandId),
    }),
  orderHolds: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.orderHolds(brandId),
      queryFn: () => fetchPartnerOrderHolds(brandId),
      enabled: Boolean(brandId),
    }),
  orderPickups: (brandId: string, orderId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.orderPickups(brandId, orderId),
      queryFn: () => fetchOrderPartnerPickups(brandId, orderId),
      enabled: Boolean(brandId) && isRowId(orderId),
      staleTime: 15_000,
    }),
  transfers: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.transfers(brandId),
      queryFn: () => fetchIncubatorTransfers(brandId),
      enabled: Boolean(brandId),
    }),
  partnerTotals: (brandId: string) =>
    queryOptions({
      queryKey: incubatorsKeys.partnerTotals(brandId),
      queryFn: () => fetchPartnerTotals(brandId),
      enabled: Boolean(brandId),
    }),
};

// ── Writes ──────────────────────────────────────────────────────────────────

export type NewIncubator = TablesInsert<"incubators">;
export type IncubatorPatch = TablesUpdate<"incubators">;

/** Everything cached about the brand's incubators is stale after a write. */
export function invalidateIncubators(qc: QueryClient, brandId: string) {
  return qc.invalidateQueries({ queryKey: incubatorsKeys.all(brandId) });
}

export async function createIncubator(brandId: string, values: NewIncubator) {
  const { error } = await supabase.from("incubators").insert({ ...values, brand_id: brandId });
  if (error) throw error;
}

export async function updateIncubator(brandId: string, incubatorId: string, patch: IncubatorPatch) {
  const { error } = await supabase
    .from("incubators")
    .update(patch)
    .eq("id", incubatorId)
    .eq("brand_id", brandId);
  if (error) throw error;
}

/**
 * Stock moves and money, each one server transaction (the server checks the
 * incubator's brand). Optional text left empty is omitted: the functions
 * default it to NULL.
 */
export async function transferStockToIncubator(args: {
  incubatorId: string;
  variantId: string;
  quantity: number;
  externalCode?: string | null;
  price?: number;
  commissionType?: string;
  commissionValue?: number;
  notes?: string | null;
}) {
  const { error } = await supabase.rpc("transfer_stock_to_incubator", {
    p_incubator_id: args.incubatorId,
    p_variant_id: args.variantId,
    p_quantity: args.quantity,
    p_external_code: args.externalCode ?? undefined,
    p_price: args.price,
    p_commission_type: args.commissionType,
    p_commission_value: args.commissionValue,
    p_notes: args.notes ?? undefined,
  });
  if (error) throw error;
}

/**
 * A numbered batch the database wrote (`incubator_transfers`, migration 20261212100000): every
 * send, return and move between partners is one, with a copy of its lines.
 */
export type TransferDone = { transferId: string; number: number; pieces: number };

function transferDone(data: unknown): TransferDone {
  const row = (data ?? {}) as { transfer_id?: unknown; number?: unknown; pieces?: unknown };
  return {
    transferId: String(row.transfer_id ?? ""),
    number: Number(row.number ?? 0),
    pieces: Number(row.pieces ?? 0),
  };
}

/**
 * Brings a partner's pieces back to the store, as one numbered batch: every size named, or none
 * (the database refuses the whole batch when one size is more than the partner holds).
 */
export async function returnStockToStore(args: {
  incubatorId: string;
  items: ReadonlyArray<{ variantId: string; quantity: number }>;
  notes?: string | null;
}): Promise<TransferDone> {
  const { data, error } = await supabase.rpc("return_stock_to_store", {
    p_incubator_id: args.incubatorId,
    p_items: args.items.map((item) => ({ variant_id: item.variantId, quantity: item.quantity })),
    p_notes: args.notes ?? undefined,
  });
  if (error) throw error;
  return transferDone(data);
}

/** One line of a move between partners: the price and code at the partner receiving it. */
export type MoveItem = {
  variantId: string;
  quantity: number;
  price: number;
  externalCode: string | null;
};

/**
 * Moves pieces from one partner to another in one transaction: all of them, or none. Only what
 * the first partner holds free moves; a refusal names the piece (`<code>:<variant id>`).
 */
export async function moveStockBetweenIncubators(args: {
  fromIncubatorId: string;
  toIncubatorId: string;
  items: readonly MoveItem[];
  notes?: string | null;
}): Promise<TransferDone> {
  const { data, error } = await supabase.rpc("move_stock_between_incubators", {
    p_from_incubator_id: args.fromIncubatorId,
    p_to_incubator_id: args.toIncubatorId,
    p_items: args.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
      price: item.price,
      external_code: item.externalCode ?? "",
    })),
    p_notes: args.notes ?? undefined,
  });
  if (error) throw error;
  return transferDone(data);
}

export async function recordIncubatorSale(args: {
  incubatorId: string;
  variantId: string;
  quantity: number;
  unitPrice: number;
  soldAt: string;
}) {
  const { error } = await supabase.rpc("record_incubator_sale", {
    p_incubator_id: args.incubatorId,
    p_variant_id: args.variantId,
    p_quantity: args.quantity,
    p_unit_price: args.unitPrice,
    p_sold_at: args.soldAt,
  });
  if (error) throw error;
}

/** Undoes a sale and puts the stock back at the incubator. */
export async function reverseIncubatorSale(saleId: string, reason: string) {
  const { error } = await supabase.rpc("reverse_incubator_sale", {
    p_sale_id: saleId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function recordIncubatorPayment(args: {
  incubatorId: string;
  amount: number;
  paymentDate: string;
  paymentMethod?: string | null;
  reference?: string | null;
  notes?: string | null;
}) {
  const { error } = await supabase.rpc("record_incubator_payment", {
    p_incubator_id: args.incubatorId,
    p_amount: args.amount,
    p_payment_date: args.paymentDate,
    p_payment_method: args.paymentMethod ?? undefined,
    p_reference: args.reference ?? undefined,
    p_notes: args.notes ?? undefined,
  });
  if (error) throw error;
}

/**
 * Takes a payment back: the sales it settled owe their part again, and the payment stays on
 * record as voided with the reason.
 */
export async function voidIncubatorPayment(paymentId: string, reason: string) {
  const { error } = await supabase.rpc("void_incubator_payment", {
    p_payment_id: paymentId,
    p_reason: reason,
  });
  if (error) throw error;
}

export type BatchTransferItem = {
  variantId: string;
  quantity: number;
  externalCode?: string | null;
  price: number;
  commissionType: string;
  commissionValue: number;
};

/**
 * Sends several pieces to a partner in one transaction: all of them, or none. A refusal names
 * the piece it happened on (`<code>:<variant id>`). Answers the batch's number and pieces.
 */
export async function transferStockBatchToIncubator(args: {
  incubatorId: string;
  items: readonly BatchTransferItem[];
  notes?: string | null;
}): Promise<TransferDone> {
  const { data, error } = await supabase.rpc("send_stock_to_incubator", {
    p_incubator_id: args.incubatorId,
    p_items: args.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
      external_code: item.externalCode ?? "",
      price: item.price,
      commission_type: item.commissionType,
      commission_value: item.commissionValue,
    })),
    p_notes: args.notes ?? undefined,
  });
  if (error) throw error;
  return transferDone(data);
}

/** Changes a stock line's code, consignment price and commission. */
export async function updateIncubatorItem(args: {
  inventoryId: string;
  externalCode: string;
  consignmentPrice: number;
  commissionType: string;
  commissionValue: number;
}) {
  const { error } = await supabase.rpc("update_incubator_inventory_item", {
    p_inventory_id: args.inventoryId,
    p_external_code: args.externalCode,
    p_consignment_price: args.consignmentPrice,
    p_commission_type: args.commissionType,
    p_commission_value: args.commissionValue,
  });
  if (error) throw error;
}

/** Brings the incubator's consignment prices in line with the store's; returns how many changed. */
export async function syncIncubatorPrices(incubatorId: string): Promise<number> {
  const { data, error } = await supabase.rpc("sync_incubator_inventory_prices", {
    p_incubator_id: incubatorId,
  });
  if (error) throw error;
  return Number(data ?? 0);
}
