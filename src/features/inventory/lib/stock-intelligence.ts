import type { Product, Variant } from "@/features/inventory/types";
import {
  STOCK_DEMAND_DAYS,
  STOCK_RISK_DAYS,
  stockDemandRate,
  stockHistoryAge,
} from "@/lib/stock-demand";

type StockProduct = Pick<
  Product,
  "id" | "is_active" | "is_made_to_order" | "item_kind" | "is_package" | "cost_price"
> & { tracks_inventory?: boolean | null };
type StockVariant = Pick<
  Variant,
  "id" | "product_id" | "stock_main" | "created_at" | "cost_price"
> & { archived_at?: string | null };
export type StockSale = {
  created_at?: string | null;
  order_items?: readonly { variant_id?: string | null; quantity?: number | null }[] | null;
};

export type StockInsight = {
  productId: string;
  variantId: string;
  stock: number;
  sold: number;
  weekly: number;
  coverage: number | null;
  knownCost: number | null;
};

const SLOW_COVER_DAYS = 90;
const positive = (value: number | null | undefined) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;

/** Main shelf only: the orders read does not include partner sales or inbound supplier stock.
 * Made-to-order products are excluded because the read cannot distinguish ready from tailored sales.
 */
export function stockIntelligence({
  products,
  variants,
  orders,
  canViewCosts,
  now = new Date(),
}: {
  products: readonly StockProduct[];
  variants: readonly StockVariant[];
  orders: readonly StockSale[];
  canViewCosts: boolean;
  now?: Date;
}) {
  const since = now.getTime() - STOCK_DEMAND_DAYS * 86_400_000;
  const sold = new Map<string, number>();
  for (const order of orders) {
    const date = Date.parse(order.created_at ?? "");
    if (!Number.isFinite(date) || date < since || date > now.getTime()) continue;
    for (const item of order.order_items ?? []) {
      if (!item.variant_id || !Number.isInteger(item.quantity) || !positive(item.quantity))
        continue;
      sold.set(item.variant_id, (sold.get(item.variant_id) ?? 0) + positive(item.quantity));
    }
  }
  const byId = new Map(products.map((p) => [p.id, p]));
  const risk: StockInsight[] = [];
  const slow: StockInsight[] = [];
  const best: StockInsight[] = [];
  for (const v of variants) {
    const p = byId.get(v.product_id);
    if (
      !p ||
      !p.is_active ||
      p.is_made_to_order ||
      p.item_kind === "service" ||
      p.is_package ||
      p.tracks_inventory === false ||
      v.archived_at
    )
      continue;
    const stock = positive(v.stock_main);
    const pieces = sold.get(v.id) ?? 0;
    const daily = stockDemandRate(pieces, v.created_at, now);
    const coverage = daily > 0 ? stock / daily : null;
    const unitCost = canViewCosts ? positive(v.cost_price) || positive(p.cost_price) : 0;
    const row: StockInsight = {
      productId: p.id,
      variantId: v.id,
      stock,
      sold: pieces,
      weekly: daily * 7,
      coverage,
      knownCost: unitCost > 0 ? stock * unitCost : null,
    };
    if (coverage !== null && coverage <= STOCK_RISK_DAYS) risk.push(row);
    const age = stockHistoryAge(v.created_at, now);
    if (
      stock > 0 &&
      age !== null &&
      age >= STOCK_DEMAND_DAYS &&
      (coverage === null || coverage >= SLOW_COVER_DAYS)
    )
      slow.push(row);
    if (pieces > 0) best.push(row);
  }
  risk.sort((a, b) => (a.coverage ?? Infinity) - (b.coverage ?? Infinity) || b.sold - a.sold);
  slow.sort((a, b) =>
    (b.coverage ?? Infinity) === (a.coverage ?? Infinity)
      ? b.stock - a.stock
      : (b.coverage ?? Infinity) - (a.coverage ?? Infinity),
  );
  best.sort((a, b) => b.sold - a.sold);
  return {
    risk,
    slow,
    best,
    slowPieces: slow.reduce((sum, row) => sum + row.stock, 0),
    slowKnownCost: canViewCosts ? slow.reduce((sum, row) => sum + (row.knownCost ?? 0), 0) : null,
    slowPiecesWithoutCost: canViewCosts
      ? slow.reduce((sum, row) => sum + (row.knownCost === null ? row.stock : 0), 0)
      : null,
  };
}
