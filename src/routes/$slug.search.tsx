import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useStorefront } from "@/lib/storefront-context";
import { useEffect, useMemo, useState } from "react";
import { trackStorefrontEvent } from "@/lib/storefront-analytics";
import { ProductGrid } from "@/components/storefront/product-grid";
import { Search } from "lucide-react";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { offeredCardPrice } from "@/lib/offer-price";
import { OsEmptyState } from "@/components/os/os-empty-state";
import {
  fetchActiveBrandIdentity,
  fetchStorefrontSearch,
  storefrontQueries,
  type ProductRow,
} from "@/lib/data/storefront";

type SearchParams = { q: string };
const NO_PRODUCTS: ProductRow[] = [];

export const Route = createFileRoute("/$slug/search")({
  validateSearch: (s): SearchParams => ({ q: typeof s.q === "string" ? s.q : "" }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: async ({ params, deps }) => {
    const term = String(deps.q || "").trim();
    const brand = await fetchActiveBrandIdentity(params.slug);
    return {
      term,
      results: brand ? await fetchStorefrontSearch(brand.id, term) : undefined,
    };
  },
  // Search results are not pages worth listing; the pages they point to are.
  head: () => ({ meta: [{ name: "robots", content: "noindex, follow" }] }),
  component: SearchPage,
});

function SearchPage() {
  const { brand, t } = useStorefront();
  const offers = useLiveOffers();
  const search = Route.useSearch();
  const loaderData = Route.useLoaderData();
  const term = String(search.q || "").trim();
  const [sort, setSort] = useState<"best" | "price-low" | "price-high">("best");

  const { data, isLoading } = useQuery({
    ...storefrontQueries.search(brand, term),
    initialData: loaderData.term === term ? loaderData.results : undefined,
    enabled: Boolean(term),
  });

  useEffect(() => {
    if (term) {
      trackStorefrontEvent("search", { query: term });
    }
  }, [term]);

  const results = useMemo(() => {
    const rows = [...(data?.products ?? NO_PRODUCTS)];
    if (sort === "best") return rows;
    // The price each card shows (its cheapest piece that can be bought, with the store's offers).
    const price = (product: ProductRow) =>
      offeredCardPrice(product, product.product_variants, offers).from;
    return rows.sort((a, b) => (sort === "price-low" ? 1 : -1) * (price(a) - price(b)));
  }, [data, sort, offers]);
  const closest = data?.match === "closest" && results.length > 0;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12 text-start">
      <h1 className="font-display text-2xl sm:text-3xl mb-2" style={{ color: "var(--sf-heading)" }}>
        {t("نتائج البحث", "Search results")}
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        {term ? t(`عن "${term}"`, `for "${term}"`) : t("اكتب كلمة للبحث", "Type a search term")}
      </p>
      {closest && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-border bg-muted/50 px-4 py-3 text-sm"
        >
          {t(
            "لم نجد ما يطابق كل كلمات بحثك، وهذا أقرب ما لدينا.",
            "Nothing matches every word you typed. These are the closest we have.",
          )}
        </p>
      )}
      <div className="mb-6 flex justify-end">
        <select
          id="search-sort"
          name="search-sort"
          aria-label={t("ترتيب نتائج البحث", "Sort search results")}
          value={sort}
          onChange={(event) => setSort(event.target.value as typeof sort)}
          className="h-11 rounded-lg border bg-background px-3 text-sm"
        >
          <option value="best">{t("الأقرب لبحثك", "Best match")}</option>
          <option value="price-low">{t("السعر: الأقل أولاً", "Price: low to high")}</option>
          <option value="price-high">{t("السعر: الأعلى أولاً", "Price: high to low")}</option>
        </select>
      </div>

      {term ? (
        <ProductGrid
          products={results}
          loading={isLoading}
          categoryEmpty={false}
          onViewAll={() => {}}
        />
      ) : (
        <OsEmptyState
          icon={Search}
          title={t("البحث في المتجر", "Search the store")}
          description={t(
            "اكتب كلمة أو اسم منتج للبحث عنه في المتجر.",
            "Type a keyword or product name to search the store.",
          )}
        />
      )}
    </section>
  );
}
