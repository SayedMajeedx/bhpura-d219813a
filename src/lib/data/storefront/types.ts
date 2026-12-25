import type { SearchCategory, SearchMatch, SearchProduct } from "@/lib/product-search";

/**
 * Row shapes returned by the storefront catalog queries in this folder.
 * Each type matches a select constant in `selects.ts`; change them together.
 */

import { availabilityOf } from "@/lib/product-availability";

/** Identifies the store for a query: `id` scopes the rows, `slug` keys the cache. */
export type StorefrontBrandRef = { id: string; slug: string };

/** Product as shown in grids: home, category, search, wishlist, recently viewed. */
export type ProductRow = {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  description: string | null;
  description_ar: string | null;
  description_en: string | null;
  category: string | null;
  image_url: string | null;
  media: unknown;
  brand_id: string;
  created_at: string;
  featured_trending?: boolean;
  show_sale_badge?: boolean;
  is_made_to_order?: boolean;
  /** Pieces that can still be made to order (null: no limit). */
  made_to_order_available?: number | null;
  /** When the store paused making it to order (null: not paused). */
  made_to_order_paused_at?: string | null;
  /** Off sale until (its own, and its category's): offSaleUntil in product-availability.ts. */
  unavailable_until?: string | null;
  category_unavailable_until?: string | null;
  /** "service" for a service, sold only with a booking. */
  item_kind?: string | null;
  is_package?: boolean | null;
  extra_hour_price?: number | null;
  service_location?: string | null;
  /** What a service includes: `[{ ar, en }]` (service-details.ts reads it). */
  service_includes?: unknown;
  custom_fields?: unknown;
  /** What it is worn or given for (`product-occasion.ts`); a listing filters by it. */
  occasion?: string | null;
  /** Its facts (`product-facts.ts`): a card's key fact, a listing's filters. */
  details?: unknown;
  product_variants: Array<{
    id: string;
    selling_price: number;
    original_price: number | null;
    stock_main: number;
    stock_incubator?: number;
    size: string | null;
    size_unit?: string | null;
    color: string | null;
    image_url?: string | null;
    /** Set when a service is priced by how long it is booked. */
    duration_minutes?: number | null;
  }>;
};

/**
 * Made-to-order products and services are always orderable (a service is booked,
 * not stocked); others need stock in some location. The rule itself is
 * `src/lib/product-availability.ts`, shared with the admin.
 */
export function hasAvailableStock(product: ProductRow): boolean {
  return availabilityOf(product, product.product_variants).sellable;
}

export type StorefrontCategory = {
  id: string;
  slug: string;
  name_en: string;
  name_ar: string | null;
  parent_id: string | null;
  image_url: string | null;
  menu_icon_url: string | null;
  sort_order: number | null;
};

export type StorefrontVariant = {
  id: string;
  size: string | null;
  size_unit: string | null;
  color: string | null;
  fabric: string | null;
  option_four?: string | null;
  option_five?: string | null;
  selling_price: number;
  original_price: number | null;
  stock_main: number;
  stock_incubator?: number;
  image_url?: string | null;
  /** Set when a service is priced by how long it is booked. */
  duration_minutes?: number | null;
};

export type StorefrontCustomField = {
  key: string;
  label_ar: string | null;
  label_en: string | null;
  type: "text" | "number" | "select" | "file";
  options?: string[];
  required?: boolean;
};

/** Full product for the product page and quick view. */
export type StorefrontProductDetail = {
  id: string;
  category: string | null;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  description: string | null;
  description_ar: string | null;
  description_en: string | null;
  image_url: string | null;
  media: unknown;
  custom_fields: StorefrontCustomField[] | null;
  product_variants: StorefrontVariant[];
  base_price?: number | null;
  is_made_to_order?: boolean | null;
  /** Pieces that can still be made to order (null: no limit). */
  made_to_order_available?: number | null;
  /** When the store paused making it to order (null: not paused). */
  made_to_order_paused_at?: string | null;
  /** Off sale until (its own, and its category's): offSaleUntil in product-availability.ts. */
  unavailable_until?: string | null;
  category_unavailable_until?: string | null;
  item_kind?: string | null;
  is_package?: boolean | null;
  extra_hour_price?: number | null;
  /** The product's own details, shown in its details section (`product-details.ts`). */
  fabric_type?: string | null;
  occasion?: string | null;
  /** Its facts by the store's vertical (`product-facts.ts`). */
  details?: unknown;
  /** A service's place (customer, venue, both) and what it includes ([{ ar, en }]). */
  service_location?: string | null;
  service_includes?: unknown;
  size_guide_id?: string | null;
  size_guide_hidden?: boolean | null;
  variant_label_size_ar?: string | null;
  variant_label_size_en?: string | null;
  variant_label_color_ar?: string | null;
  variant_label_color_en?: string | null;
  variant_label_fabric_ar?: string | null;
  variant_label_fabric_en?: string | null;
  variant_label_four_ar?: string | null;
  variant_label_four_en?: string | null;
  variant_label_five_ar?: string | null;
  variant_label_five_en?: string | null;
};

/** Lightweight product for "you may also like" and related-product rails. */
export type RecommendationProduct = {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  category: string | null;
  image_url: string | null;
  media: unknown;
  custom_fields?: unknown;
  is_made_to_order?: boolean | null;
  /** Pieces that can still be made to order (null: no limit). */
  made_to_order_available?: number | null;
  /** When the store paused making it to order (null: not paused). */
  made_to_order_paused_at?: string | null;
  /** Off sale until (its own, and its category's): offSaleUntil in product-availability.ts. */
  unavailable_until?: string | null;
  category_unavailable_until?: string | null;
  item_kind?: string | null;
  is_package?: boolean | null;
  extra_hour_price?: number | null;
  product_variants: Array<{
    id: string;
    selling_price: number;
    original_price: number | null;
    stock_main: number;
    stock_incubator?: number;
    size?: string | null;
    size_unit?: string | null;
    color?: string | null;
  }>;
};

/** The store's catalogue as its search reads it (`src/lib/product-search.ts`). */
export type SearchCatalogue = {
  products: SearchProduct[];
  categories: SearchCategory[];
};

/** The search page's answer: `closest` when no piece had every word of the search. */
export type StorefrontSearchResult = { products: ProductRow[]; match: SearchMatch };

/** The instant search's answer: its first pieces, and how many the search page would list. */
export type QuickSearchResult = {
  products: QuickSearchProduct[];
  match: SearchMatch;
  total: number;
};

/** One piece of the instant search (header search and search overlay). */
export type QuickSearchProduct = {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  category: string | null;
  image_url: string | null;
  media: Array<{ type: "image" | "video"; url: string }> | null;
  is_made_to_order?: boolean | null;
  made_to_order_available?: number | null;
  made_to_order_paused_at?: string | null;
  /** Off sale until (its own, and its category's): offSaleUntil in product-availability.ts. */
  unavailable_until?: string | null;
  category_unavailable_until?: string | null;
  item_kind?: string | null;
  product_variants: Array<{
    id: string;
    selling_price: number;
    original_price: number | null;
    stock: number | null;
    stock_main?: number | null;
    stock_incubator?: number | null;
  }>;
};

export type BestSellerRow = { product_id: string; units_sold: number };

export type TrendingRow = {
  product_id: string;
  engagement_score: number;
  manually_featured: boolean;
};
