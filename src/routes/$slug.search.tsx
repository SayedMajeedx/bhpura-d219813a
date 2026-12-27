import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useStorefront } from "@/lib/storefront-context";
import { useEffect, useMemo, useRef, useState } from "react";
import { trackStorefrontEvent } from "@/lib/storefront-analytics";
import { ProductGrid } from "@/components/storefront/product-grid";
import { Search } from "lucide-react";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { offeredCardPrice } from "@/lib/offer-price";
import { OsEmptyState } from "@/components/os/os-empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_STOREFRONT_SEARCH_LENGTH,
  normalizeStorefrontQuery,
} from "@/lib/storefront-search-query";
import {
  fetchActiveBrandIdentity,
  fetchStorefrontSearch,
  storefrontQueries,
  type ProductRow,
} from "@/lib/data/storefront";

type SearchParams = { q: string };
const NO_PRODUCTS: ProductRow[] = [];

export const Route = createFileRoute("/$slug/search")({
  validateSearch: (s): SearchParams => ({ q: normalizeStorefrontQuery(s.q) }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: async ({ params, deps }) => {
    const term = normalizeStorefrontQuery(deps.q);
    const brand = await fetchActiveBrandIdentity(params.slug);
    return {
      term,
      // The page's query owns retry and error feedback; a transient server read must not become a 404.
      results:
        brand && term
          ? await fetchStorefrontSearch(brand.id, term).catch(() => undefined)
          : undefined,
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
  const term = normalizeStorefrontQuery(search.q);
  const navigate = useNavigate();
  const [draft, setDraft] = useState(term);
  useEffect(() => setDraft(term), [term]);
  const [sort, setSort] = useState<"best" | "price-low" | "price-high">("best");

  const { data, isLoading, isError, isPaused, refetch } = useQuery({
    ...storefrontQueries.search(brand, term),
    initialData: loaderData.term === term ? loaderData.results : undefined,
    enabled: Boolean(term),
    staleTime: 60_000,
  });

  const unavailable = isError || isPaused;
  const reported = useRef("");
  useEffect(() => {
    if (term && data && !unavailable && reported.current !== term) {
      reported.current = term;
      // Outcome only: do not send what the shopper typed as an analytics event parameter.
      void trackStorefrontEvent("search", {
        result_count: data.products.length,
        result_match: data.products.length ? data.match : "none",
      });
    }
  }, [term, data, unavailable]);

  const results = useMemo(() => {
    const rows = [...(data?.products ?? NO_PRODUCTS)];
    if (sort === "best") return rows;
    // The price each card shows (its cheapest piece that can be bought, with the store's offers).
    const price = (product: ProductRow) =>
      offeredCardPrice(product, product.product_variants, offers).from;
    return rows.sort((a, b) => (sort === "price-low" ? 1 : -1) * (price(a) - price(b)));
  }, [data, sort, offers]);
  const closest = !unavailable && data?.match === "closest" && results.length > 0;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-12 text-start">
      <h1 className="font-display text-2xl sm:text-3xl mb-2" style={{ color: "var(--sf-heading)" }}>
        {t("نتائج البحث", "Search results")}
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        {term ? t(`عن "${term}"`, `for "${term}"`) : t("اكتب كلمة للبحث", "Type a search term")}
      </p>
      <form
        className="mb-6 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const q = normalizeStorefrontQuery(draft);
          if (q)
            void navigate({ to: "/$slug/search", params: { slug: brand.slug }, search: { q } });
        }}
      >
        <Input
          type="search"
          value={draft}
          maxLength={MAX_STOREFRONT_SEARCH_LENGTH}
          onChange={(event) => setDraft(event.target.value)}
          aria-label={t("البحث في المتجر", "Search the store")}
          enterKeyHint="search"
          className="h-11"
        />
        <Button type="submit" disabled={!draft.trim()} className="h-11">
          {t("بحث", "Search")}
        </Button>
      </form>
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
      {results.length > 0 && !unavailable && (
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
      )}

      {term && unavailable ? (
        <OsEmptyState
          icon={Search}
          title={
            isPaused
              ? t("أعد الاتصال بالإنترنت للبحث.", "Reconnect to search.")
              : t("تعذر تحميل نتائج البحث", "Could not load search results")
          }
          action={
            <Button variant="outline" disabled={isPaused} onClick={() => void refetch()}>
              {t("إعادة المحاولة", "Try again")}
            </Button>
          }
        />
      ) : term && !isLoading && results.length === 0 ? (
        <OsEmptyState
          icon={Search}
          title={t("لا توجد نتائج مطابقة", "No matching results")}
          description={t(
            "جرّب اسماً أو لوناً أو مقاساً مختلفاً.",
            "Try a different name, colour or size.",
          )}
          action={
            <Button asChild variant="outline">
              <Link to="/$slug" params={{ slug: brand.slug }}>
                {t("تصفح المتجر", "Browse store")}
              </Link>
            </Button>
          }
        />
      ) : term ? (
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
