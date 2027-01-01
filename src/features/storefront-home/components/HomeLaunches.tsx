import { Suspense, lazy } from "react";
import { useQuery } from "@tanstack/react-query";
import { useStorefront } from "@/lib/storefront-context";
import type { ProductRow } from "@/lib/data/storefront";
import { shoppableStories } from "@/lib/shoppable-stories";
import { dropQueries } from "@/features/collection-drops/lib/data";

/**
 * The home page's stories and collection drops, whose code is fetched only by a store that has
 * some: most have neither, and every shopper was downloading both with the home page.
 */
const ShoppableStories = lazy(() =>
  import("./ShoppableStories").then((m) => ({ default: m.ShoppableStories })),
);
const CollectionDrops = lazy(() =>
  import("@/features/collection-drops/components/CollectionDrops").then((m) => ({
    default: m.CollectionDrops,
  })),
);
const DropLanding = lazy(() =>
  import("@/features/collection-drops/components/CollectionDrops").then((m) => ({
    default: m.CollectionDropLanding,
  })),
);

export function HomeStories({ products }: { products: readonly ProductRow[] }) {
  const { brand } = useStorefront();
  if (!shoppableStories(products, brand.id).length) return null;
  return (
    <Suspense fallback={null}>
      <ShoppableStories products={products} />
    </Suspense>
  );
}

export function HomeDrops() {
  const { brand } = useStorefront();
  const { data } = useQuery(dropQueries.public(brand.slug));
  if (!data?.length) return null;
  return (
    <Suspense fallback={null}>
      <CollectionDrops />
    </Suspense>
  );
}

/** One drop's own page (`?drop=`). */
export function HomeDropLanding({ id }: { id: string }) {
  return (
    <Suspense fallback={null}>
      <DropLanding id={id} />
    </Suspense>
  );
}
