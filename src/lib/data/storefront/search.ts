import { publicSupabase as supabase } from "@/integrations/supabase/client";
import type { SearchIndex } from "@/lib/product-search";
import { regexFilters } from "@/lib/search-terms";
import { canInstantSearch, normalizeStorefrontQuery } from "@/lib/storefront-search-query";
import { readAll } from "../read-all";
import { fetchProductsByIds, fetchStorefrontCategories } from "./queries";
import { QUICK_SEARCH_SELECT, SEARCH_INDEX_SELECT } from "./selects";
import type {
  QuickSearchProduct,
  QuickSearchResult,
  SearchCatalogue,
  StorefrontSearchResult,
} from "./types";

/**
 * Characters with meaning inside a PostgREST `or=(…)` filter or an ILIKE
 * pattern. Left in a term, a comma or bracket breaks the request and `%`/`_`
 * act as wildcards, so they are replaced with spaces.
 */
export function sanitizeSearchTerm(term: string): string {
  return term.replace(/[%_,()\\]/g, " ").trim();
}

/** What a description search looks in, and the most results the search page lists. */
const DESCRIPTION_COLUMNS = ["description", "description_ar", "description_en"] as const;
export const FULL_SEARCH_LIMIT = 120;

/**
 * The store's catalogue as the search reads it (`src/lib/product-search.ts`): what each piece is
 * called and what it is, with no text or prices. Asked for once and kept while the shopper looks.
 */
export async function fetchSearchCatalogue(brandId: string): Promise<SearchCatalogue> {
  const [products, categories] = await Promise.all([
    readAll((from, to) =>
      supabase
        .from("products")
        .select(SEARCH_INDEX_SELECT, { count: "exact" })
        .is("product_variants.archived_at", null)
        .eq("brand_id", brandId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    fetchStorefrontCategories(brandId),
  ]);
  return { products: products as unknown as SearchCatalogue["products"], categories };
}

/** Pieces whose description holds every word, for a search the catalogue's own words do not meet. */
async function fetchByDescription(brandId: string, term: string): Promise<string[]> {
  const filters = regexFilters(term, DESCRIPTION_COLUMNS);
  if (filters.length === 0) return [];
  let query = supabase.from("products").select("id").eq("brand_id", brandId).eq("is_active", true);
  for (const filter of filters) query = query.or(filter);
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("id")
    .limit(FULL_SEARCH_LIMIT);
  if (error) throw error;
  return (data ?? []).map((row) => row.id);
}

/** The index of a catalogue, built once for as long as the same reading of it is kept. */
const builtIndexes = new WeakMap<SearchCatalogue, SearchIndex>();
async function searchCatalogue(catalogue: SearchCatalogue, term: string) {
  // The search's words and the option lexicon load with the first search, not with every page.
  const { buildSearchIndex, searchProducts } = await import("@/lib/product-search");
  let index = builtIndexes.get(catalogue);
  if (!index) {
    index = buildSearchIndex(catalogue.products, catalogue.categories);
    builtIndexes.set(catalogue, index);
  }
  return searchProducts(index, term);
}

/**
 * The search page: the pieces with every word of the search, best match first; else those whose
 * description holds it; else the closest, told apart so the page can say so.
 */
export async function fetchStorefrontSearch(
  brandId: string,
  term: string,
  catalogue?: SearchCatalogue,
): Promise<StorefrontSearchResult> {
  const found = await resolveSearch(brandId, term, catalogue);
  const products = await fetchProductsByIds(brandId, found.ids);
  return { products, match: found.match };
}

/** Both surfaces resolve the same ranked IDs, including description-only matches. */
async function resolveSearch(brandId: string, term: string, catalogue?: SearchCatalogue) {
  const query = normalizeStorefrontQuery(term);
  if (!sanitizeSearchTerm(query)) return { ids: [], match: "all" as const };
  const found = await searchCatalogue(catalogue ?? (await fetchSearchCatalogue(brandId)), query);
  if (found.match === "closest" || found.ids.length === 0) {
    const conflicts = new Set(found.conflictedIds ?? []);
    const described = (await fetchByDescription(brandId, query)).filter((id) => !conflicts.has(id));
    if (described.length > 0) return { ids: described, match: "all" as const };
  }
  return { ids: found.ids.slice(0, FULL_SEARCH_LIMIT), match: found.match };
}

/** Instant search boxes: the same ranked IDs, with only a handful of light cards. */
export async function fetchQuickSearch(
  brandId: string,
  term: string,
  limit: number,
  catalogue?: SearchCatalogue,
): Promise<QuickSearchResult> {
  if (!canInstantSearch(sanitizeSearchTerm(term))) return { products: [], match: "all", total: 0 };
  const found = await resolveSearch(brandId, term, catalogue);
  const ids = found.ids.slice(0, Math.max(0, Math.min(20, Math.floor(limit))));
  if (ids.length === 0) return { products: [], match: found.match, total: 0 };
  const { data, error } = await supabase
    .from("products")
    .select(QUICK_SEARCH_SELECT)
    .is("product_variants.archived_at", null)
    .eq("brand_id", brandId)
    .eq("is_active", true)
    .in("id", ids);
  if (error) throw error;
  const byId = new Map(((data ?? []) as unknown as QuickSearchProduct[]).map((p) => [p.id, p]));
  return {
    products: ids.map((id) => byId.get(id)).filter((p): p is QuickSearchProduct => Boolean(p)),
    match: found.match,
    total: found.ids.length,
  };
}
