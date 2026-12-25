import { quickAddPlan, type QuickAddVariant } from "@/features/product-page/lib/quick-add";
import { readyUnitsOf } from "@/lib/product-availability";
import type { ProductRow } from "@/lib/data/storefront";
import type { OrderRow } from "./account-shared";

/**
 * Ordering an earlier order again, by the same rule as a card's quick add: a ready piece goes in
 * the bag at today's price, as many as there are; a piece made to the shopper's measurements or
 * asking for details opens its page; one that cannot be bought now is named.
 */
type Row = Omit<ProductRow, "product_variants" | "custom_fields"> & {
  product_variants?: QuickAddVariant[] | null;
  custom_fields?: Array<{ key: string; required?: boolean }> | null;
};

export type OrderAgain = {
  add: Array<{ product: Row; variant: QuickAddVariant; qty: number; tailored?: false }>;
  /** Pieces to finish on their page, with their product. */
  open: Array<{ id: string; name: string; tailor: boolean }>;
  /** Pieces that cannot be bought now, or fewer than were ordered. */
  short: string[];
};

const firstLine = (text: string) => text.split("\n")[0]!.trim();

export function orderAgainPlan(
  lines: OrderRow["order_items"],
  products: readonly Row[],
  { madeToOrderModule, at }: { madeToOrderModule: boolean; at?: Date },
): OrderAgain {
  const byId = new Map(products.map((p) => [p.id, p]));
  const plan: OrderAgain = { add: [], open: [], short: [] };
  const taken = new Map<string, number>();
  for (const line of lines) {
    // A line staff typed by hand, or a gift's card: nothing in the store to buy again.
    if (!line.product_id) continue;
    const name = firstLine(line.description);
    const product = byId.get(line.product_id);
    const offered = product
      ? quickAddPlan(product as Parameters<typeof quickAddPlan>[0], product.product_variants, {
          madeToOrderModule,
          at,
        })
      : ({ kind: "none" } as const);
    if (!product || offered.kind === "none") {
      plan.short.push(name);
      continue;
    }
    const made = line.location === "custom";
    if (offered.kind === "page" || (made && offered.tailorToo)) {
      if (!plan.open.some((p) => p.id === product.id))
        plan.open.push({
          id: product.id,
          name,
          tailor: offered.kind === "add" || offered.reason === "tailor",
        });
      continue;
    }
    const variant = offered.choices.find((v) => v.id === line.variant_id);
    const free = variant ? readyUnitsOf([variant]) - (taken.get(variant.id) ?? 0) : 0;
    const qty = Math.min(line.quantity, free);
    if (!variant || qty < line.quantity) plan.short.push(name);
    if (!variant || qty <= 0) continue;
    taken.set(variant.id, (taken.get(variant.id) ?? 0) + qty);
    plan.add.push({
      product,
      variant,
      qty,
      ...(offered.tailored !== undefined ? { tailored: offered.tailored } : {}),
    });
  }
  return plan;
}
