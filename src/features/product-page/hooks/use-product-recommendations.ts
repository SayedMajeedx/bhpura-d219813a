import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  storefrontQueries,
  type RecommendationProduct,
  type StorefrontBrandRef,
} from "@/lib/data/storefront";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { hasProductPhoto } from "@/lib/product-photo";
import { useStorefront, type CartItem } from "@/lib/storefront-context";
import { bookingOfCart } from "@/lib/bookings/cart";
import type { SetProduct } from "../lib/offer-sets";
import { pageSet, type PageSet } from "../lib/page-set";

/** Best sellers ranked for the product page's badges and rails. */
export const PDP_BEST_SELLER_LIMIT = 10;

/**
 * The product page's rails: up to 8 products from the same category, then up
 * to 8 best sellers not already shown, ranked by units sold. The loader's rows
 * seed both queries.
 */
export function useProductRecommendations({
  brand,
  product,
  initialCatalog,
  initialBestSellerRows,
}: {
  brand: StorefrontBrandRef;
  product:
    | (Pick<RecommendationProduct, "id" | "product_variants"> & Partial<RecommendationProduct>)
    | null
    | undefined;
  initialCatalog: RecommendationProduct[] | undefined;
  initialBestSellerRows: Array<{ product_id: string; units_sold: number }> | undefined;
}) {
  const { data: recommendationCatalog = [] } = useQuery({
    ...storefrontQueries.recommendations(brand),
    initialData: initialCatalog,
  });

  const { data: bestSellerRows = [] } = useQuery({
    ...storefrontQueries.bestSellers(brand, PDP_BEST_SELLER_LIMIT),
    initialData: initialBestSellerRows,
  });

  // A product with no photo is not recommended (`hasProductPhoto`): a rail is a shop window.
  const withPhotos = useMemo(
    () => recommendationCatalog.filter(hasProductPhoto),
    [recommendationCatalog],
  );
  const relatedProducts = useMemo(
    () =>
      product?.category
        ? withPhotos
            .filter((item) => item.id !== product.id && item.category === product.category)
            .slice(0, 8)
        : [],
    [product, withPhotos],
  );
  const relatedIds = useMemo(
    () => new Set(relatedProducts.map((item) => item.id)),
    [relatedProducts],
  );
  const bestSellingProducts = useMemo(() => {
    const ranks = new Map(bestSellerRows.map((row, index) => [row.product_id, index]));
    return withPhotos
      .filter((item) => item.id !== product?.id && !relatedIds.has(item.id) && ranks.has(item.id))
      .sort((a, b) => (ranks.get(a.id) ?? 99) - (ranks.get(b.id) ?? 99))
      .slice(0, 8);
  }, [bestSellerRows, product?.id, withPhotos, relatedIds]);

  const offers = useLiveOffers();
  const { cart } = useStorefront();
  /**
   * What "Complete your order" says beside the page's piece, for this bag (`pageSet`): the pieces
   * of a live offer it would help complete, else the first of its category.
   */
  const bundleFor = (
    variant: RecommendationProduct["product_variants"][number] | null | undefined,
    madeToOrderModule: boolean,
  ): PageSet<RecommendationProduct, CartItem> => {
    if (!product) return { items: [], offer: null, alone: false, inBag: null };
    const goods = (list: RecommendationProduct[]) =>
      list.filter((item) => item.item_kind !== "service") as Array<
        RecommendationProduct & SetProduct
      >;
    return pageSet({
      offers,
      // A booking's bag has its own offers.
      cart: bookingOfCart(cart) ? [] : cart,
      product: product as SetProduct,
      variant,
      products: goods(withPhotos),
      related: goods(relatedProducts),
      madeToOrderModule,
    });
  };

  return { relatedProducts, bestSellingProducts, bundleFor };
}
