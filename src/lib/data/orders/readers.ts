import { foldSearchText, phoneRegex, regexFilters } from "@/lib/search-terms";
import { supabase } from "@/integrations/supabase/client";
import { readAll } from "../read-all";
import { NOT_SOLD_ORDER_FILTER } from "./sold-orders";

/**
 * Order reads for screens outside the order editor and queue: customer
 * metrics, a customer's history, promo usage, variant sales, the data export,
 * the review story, the breadcrumb, the command palette and the inventory
 * history. Each is scoped by brand; the ones that used to swallow errors still
 * do (documented per function), because their screens show a fallback.
 */

/** Every order's customer, total and statuses (customer CRM stats in customers and campaigns). */
export async function fetchCustomerMetricOrders(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select(
        "id, customer_id, total, currency, created_at, status, payment_status, fulfillment_status, advance_paid, payment_method",
        {
          count: "exact",
        },
      )
      .eq("brand_id", brandId)
      .order("id")
      .range(from, to),
  );
}
export type CustomerMetricOrderRow = Awaited<ReturnType<typeof fetchCustomerMetricOrders>>[number];

/** One customer's orders, newest first (customer profile). */
export async function fetchCustomerOrders(brandId: string, customerId: string) {
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select(
        "id, invoice_number, order_date, created_at, status, fulfillment_status, payment_status, fulfillment_method, advance_paid, payment_method, total, currency",
        { count: "exact" },
      )
      .eq("brand_id", brandId)
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/** Orders that used a promo code (discount analytics). */
export async function fetchPromoOrders(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select("promo_code_id, total, status", { count: "exact" })
      .eq("brand_id", brandId)
      .not("promo_code_id", "is", null)
      .order("id")
      .range(from, to),
  );
}

export type OrderPromoRow = Awaited<ReturnType<typeof fetchPromoOrders>>[number];

/** Sold orders of the last `days` days with their variant quantities (inventory velocity). */
export async function fetchVariantSales(brandId: string, days: number, now = new Date()) {
  const since = new Date(now);
  since.setDate(since.getDate() - days);
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select("id, created_at, order_items(variant_id, quantity)", { count: "exact" })
      .eq("brand_id", brandId)
      .not("status", "in", NOT_SOLD_ORDER_FILTER)
      .gte("created_at", since.toISOString())
      .order("id")
      .range(from, to),
  );
}

/**
 * Every order with its lines, newest first (data export and backup). A
 * failure is logged and reads as no orders, so the other exports still work.
 */
export async function fetchOrdersForExport(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("orders")
      .select(
        `
          id, invoice_number, total, subtotal, shipping, discount, tax_amount,
          payment_method, payment_status, status, fulfillment_status, delivery_notes, created_at, customer_id,
          order_items (
            id, description, quantity, unit_price, unit_cost, line_total
          )
        `,
        { count: "exact" },
      )
      .eq("brand_id", brandId)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  ).catch((error: unknown) => {
    console.error("Failed to query orders for export:", error);
    return [];
  });
}

/**
 * A reviewed order's date and product media (review story). A failure is
 * logged and reads as null, so the story still renders without photos.
 */
export async function fetchOrderForStory(brandId: string, orderId: string) {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_date, created_at, delivered_at, completed_at, order_items(id, description, name_ar, name_en, product_id, products(id, name, name_ar, name_en, image_url, media))",
    )
    .eq("brand_id", brandId)
    .eq("id", orderId)
    .maybeSingle();
  if (error) {
    console.warn("Could not fetch order items for review story:", error);
    return null;
  }
  return data;
}

/** An order's invoice number for the breadcrumb; a failure reads as none. */
export async function fetchOrderInvoiceNumber(brandId: string, orderId: string) {
  const { data } = await supabase
    .from("orders")
    .select("invoice_number, id")
    .eq("brand_id", brandId)
    .eq("id", orderId)
    .maybeSingle();
  return data;
}

/** Invoice numbers of some orders (inventory history); a failure reads as none. */
export async function fetchInvoiceNumbers(brandId: string, orderIds: string[]) {
  const { data } = await supabase
    .from("orders")
    .select("id, invoice_number")
    .eq("brand_id", brandId)
    .in("id", orderIds);
  return data ?? [];
}

/**
 * Up to six orders matching `query` (command palette), newest first: a number is an order's
 * number or a phone (from four digits, however it is kept), words are the customer's name with
 * or without its diacritics. A failure reads as no results.
 */
export async function searchOrders(brandId: string, query: string) {
  const number = foldSearchText(query).trim();
  const phone = phoneRegex(query);
  const filters: string[] = [];
  // Nine digits at most: a longer one is a phone, and more than an order's number can hold.
  if (/^\d{1,9}$/.test(number)) filters.push(`invoice_number.eq.${Number(number)}`);
  if (phone) filters.push(`customer_phone_snapshot.imatch."${phone}"`);
  // A number is an order's or a phone; words are looked for in the name, all of them.
  const wanted =
    filters.length > 0 ? [filters.join(",")] : regexFilters(query, ["customer_name_snapshot"]);
  if (wanted.length === 0) return [];
  let request = supabase
    .from("orders")
    .select("id, invoice_number, total, currency, created_at, customer_name_snapshot")
    .eq("brand_id", brandId);
  for (const filter of wanted) request = request.or(filter);
  const { data } = await request.order("created_at", { ascending: false }).limit(6);
  return data ?? [];
}
