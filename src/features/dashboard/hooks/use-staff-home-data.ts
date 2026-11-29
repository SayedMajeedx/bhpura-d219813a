import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRealtimeInvalidate } from "@/hooks/use-realtime-invalidate";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { ordersKeys, ordersQueries } from "@/lib/data/orders";
import { catalogKeys, catalogQueries } from "@/lib/data/catalog";
import { returnsQueries } from "@/lib/data/returns";
import { stockCountQueries } from "@/lib/data/stock-counts";
import { periodBounds } from "@/features/dashboard/lib/dashboard-period";

/**
 * What "Today's work" reads, and nothing more: the orders of the last 45 days with every open one
 * (the dashboard's own read, for the attention counts, the orders waiting and the transfers),
 * the returns to inspect, the catalogue and the last 45 days of sales by size for the stock, and
 * the stock counts. Each read only for a person who may do that work. It never asks the Reports'
 * figures: the database refuses them to these staff, and a refused read is wasted time and an
 * error in the console.
 */
export function useStaffHomeData({
  brandId,
  orders,
  stock,
}: {
  brandId: string;
  /** The person may work on orders (`manage_orders`). */
  orders: boolean;
  /** The person may work on stock, in a store that keeps it (`manage_inventory`). */
  stock: boolean;
}) {
  // The same 45 days the dashboard reads (its own cache key), for orders and for sales pace.
  const since = useMemo(() => periodBounds(30, new Date()).ordersSince, []);

  const businessSettings = useQuery({
    ...businessSettingsQueries.detail(brandId),
    refetchOnWindowFocus: false,
  });
  const ordersQ = useQuery({
    ...ordersQueries.dashboard(brandId, since),
    enabled: Boolean(brandId) && (orders || stock),
    refetchOnWindowFocus: false,
  });
  const pendingReturnsQ = useQuery({
    ...returnsQueries.pendingCount(brandId),
    enabled: Boolean(brandId) && orders,
    refetchOnWindowFocus: false,
  });
  const productsQ = useQuery({
    ...catalogQueries.products(brandId),
    enabled: Boolean(brandId) && stock,
    refetchOnWindowFocus: false,
  });
  const variantsQ = useQuery({
    ...catalogQueries.variants(brandId),
    enabled: Boolean(brandId) && stock,
    refetchOnWindowFocus: false,
  });
  const salesHistoryQ = useQuery({
    ...ordersQueries.variantSales(brandId, 45),
    enabled: Boolean(brandId) && stock,
    refetchOnWindowFocus: false,
  });
  const stockCountsQ = useQuery({
    ...stockCountQueries.list(brandId),
    enabled: Boolean(brandId) && stock,
    refetchOnWindowFocus: false,
  });

  useRealtimeInvalidate(
    [
      { table: "orders", brandId, queryKey: ordersKeys.all(brandId) },
      { table: "products", brandId, queryKey: catalogKeys.products(brandId) },
      { table: "product_variants", brandId, queryKey: catalogKeys.variants(brandId) },
    ],
    `staff-home-realtime:${brandId}`,
  );

  return {
    businessSettings,
    ordersQ,
    pendingReturnsQ,
    productsQ,
    variantsQ,
    salesHistoryQ,
    stockCountsQ,
  };
}
