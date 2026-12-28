import { ServicePriceSummary } from "./ServicePriceSummary";
import { VariantList } from "./VariantList";
import type { Product, Variant } from "../types";

/** Services show lengths and prices; products show sizes, colours and stock. */
export function InventoryProductVariants({
  product,
  variants,
  isAr,
  currency,
  businessName,
  onChanged,
  salesByVariant,
}: {
  product: Product;
  variants: Variant[];
  isAr: boolean;
  currency: string;
  businessName: string | null;
  onChanged: () => void;
  salesByVariant: Map<string, number>;
}) {
  return product.item_kind === "service" ? (
    <ServicePriceSummary {...{ variants, isAr, currency, product }} />
  ) : (
    <VariantList
      productId={product.id}
      productName={product.name}
      {...{ businessName, variants, onChanged, salesByVariant, product }}
    />
  );
}
