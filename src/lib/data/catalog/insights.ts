import { regexFilters } from "@/lib/search-terms";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { catalogKeys } from "./keys";
import { readAll } from "../read-all";
import { hasProductPhoto } from "@/lib/product-photo";

/**
 * Smaller catalog reads around the product list: the inventory screen's
 * back-in-stock count and stock-movement history, the readiness checklist's
 * active-product count, the command palette's product search and the content
 * studio's product picker. Keys sit under the product list's prefix, so a
 * catalog write refreshes them.
 */

export const catalogInsightKeys = {
  backInStockCount: (brandId: string) =>
    [...catalogKeys.products(brandId), "back-in-stock-count"] as const,
  activeCount: (brandId: string) => [...catalogKeys.products(brandId), "active-count"] as const,
  withoutPhoto: (brandId: string) => [...catalogKeys.products(brandId), "without-photo"] as const,
  withoutDescription: (brandId: string) =>
    [...catalogKeys.products(brandId), "without-description"] as const,
  contentStudio: (brandId: string) => [...catalogKeys.products(brandId), "content-studio"] as const,
};

/** Shoppers waiting to hear a variant is back. A failed read counts none. */
export async function countPendingBackInStock(brandId: string) {
  const { count, error } = await supabase
    .from("back_in_stock_requests")
    .select("*", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .is("notified_at", null);
  if (error) return 0;
  return count ?? 0;
}

/** The brand's active products. A failed read counts none. */
export async function countActiveProducts(brandId: string) {
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .eq("is_active", true);
  if (error) return 0;
  return count ?? 0;
}

/**
 * How many of the brand's active products have no photo at all (`hasProductPhoto`: the main
 * picture, a gallery picture or a size's). The launch checklist of a services store asks for a
 * photo of every service and package. Read up to 500: a services store lists far fewer.
 */
export async function countActiveWithoutPhoto(brandId: string) {
  const { data, error } = await supabase
    .from("products")
    .select("id, image_url, media, product_variants(image_url)")
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .is("product_variants.archived_at", null)
    .order("id")
    .limit(500);
  if (error) return 0;
  return (data ?? []).filter(
    (product) => !hasProductPhoto(product as Parameters<typeof hasProductPhoto>[0]),
  ).length;
}

/**
 * How many of the brand's active products have no description in either language (the product
 * page's snippet then has only what the page says, `productSnippet`). A failed read counts none.
 */
export async function countActiveWithoutDescription(brandId: string) {
  const { count, error } = await supabase
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .or("description.is.null,description.eq.")
    .or("description_ar.is.null,description_ar.eq.")
    .or("description_en.is.null,description_en.eq.");
  if (error) return 0;
  return count ?? 0;
}

/** Up to six products whose name holds every word of the text, with or without diacritics. A failed read finds none. */
export async function searchProducts(brandId: string, text: string) {
  const filters = regexFilters(text, ["name", "name_en", "name_ar"]);
  if (filters.length === 0) return [];
  let request = supabase
    .from("products")
    .select("id, name_en, name_ar, base_price, image_url, product_variants(selling_price)")
    .eq("brand_id", brandId)
    .is("product_variants.archived_at", null)
    .is("archived_at", null);
  for (const filter of filters) request = request.or(filter);
  const { data } = await request.limit(6);
  return data ?? [];
}

/**
 * The brand's products for the content studio, most recently edited first:
 * the live ones, and the hidden ones a Coming Soon post may tease (the studio
 * offers those to that template alone, `is_active` says which is which).
 */
export async function fetchContentStudioProducts(brandId: string) {
  return readAll((from, to) =>
    supabase
      .from("products")
      .select(
        "id,name,name_ar,name_en,description,description_ar,image_url,media,base_price,fabric_type,occasion,category,is_active,is_made_to_order,created_at,item_kind,made_to_order_available,made_to_order_paused_at,unavailable_until,category_unavailable_until",
        { count: "exact" },
      )
      .eq("brand_id", brandId)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(from, to),
  );
}

/** One page of the brand's stock movements, newest first, with the total for paging. */
export async function fetchInventoryMovements(args: {
  brandId: string;
  variantId?: string | null;
  reason?: string;
  location?: string;
  page: number;
  pageSize: number;
}) {
  let query = supabase
    .from("inventory_movements")
    .select("*", { count: "exact" })
    .eq("brand_id", args.brandId)
    .order("created_at", { ascending: false });
  if (args.variantId) query = query.eq("variant_id", args.variantId);
  if (args.reason && args.reason !== "all") query = query.eq("reason", args.reason);
  if (args.location && args.location !== "all") query = query.eq("location", args.location);
  const from = args.page * args.pageSize;
  const { data, count, error } = await query.range(from, from + args.pageSize - 1);
  if (error) throw error;
  return { rows: data ?? [], count: count ?? 0 };
}

/** One stock movement; `actor_id` is who made it (null for system runs such as reconciliation). */
export type InventoryMovementRow = Awaited<
  ReturnType<typeof fetchInventoryMovements>
>["rows"][number];

export const catalogInsightQueries = {
  backInStockCount: (brandId: string) =>
    queryOptions({
      queryKey: catalogInsightKeys.backInStockCount(brandId),
      queryFn: () => countPendingBackInStock(brandId),
      enabled: Boolean(brandId),
      staleTime: 60_000,
    }),
  activeCount: (brandId: string) =>
    queryOptions({
      queryKey: catalogInsightKeys.activeCount(brandId),
      queryFn: () => countActiveProducts(brandId),
      enabled: Boolean(brandId),
    }),
  withoutPhoto: (brandId: string) =>
    queryOptions({
      queryKey: catalogInsightKeys.withoutPhoto(brandId),
      queryFn: () => countActiveWithoutPhoto(brandId),
      enabled: Boolean(brandId),
    }),
  withoutDescription: (brandId: string) =>
    queryOptions({
      queryKey: catalogInsightKeys.withoutDescription(brandId),
      queryFn: () => countActiveWithoutDescription(brandId),
      enabled: Boolean(brandId),
    }),
  contentStudio: (brandId: string) =>
    queryOptions({
      queryKey: catalogInsightKeys.contentStudio(brandId),
      queryFn: () => fetchContentStudioProducts(brandId),
      enabled: Boolean(brandId),
    }),
};
