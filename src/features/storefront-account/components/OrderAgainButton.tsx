import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { openCartDrawer } from "@/lib/cart-drawer";
import { buildCartItem } from "@/lib/cart/add-to-cart";
import { fetchProductsByIds } from "@/lib/data/storefront";
import { useStorefront, useStoreModules } from "@/lib/storefront-context";
import { isCatalogMode } from "@/lib/storefront-mode";
import type { OrderRow } from "@/features/storefront-account/lib/account-shared";
import { orderAgainPlan } from "@/features/storefront-account/lib/order-again";

/** Puts an earlier order's pieces back in the bag, and says what could not be. */
export function OrderAgainButton({ order }: { order: OrderRow }) {
  const { brand, settings, addToCart, t } = useStorefront();
  const modules = useStoreModules();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const ids = [...new Set(order.order_items.flatMap((l) => (l.product_id ? [l.product_id] : [])))];
  if (isCatalogMode(settings) || order.fulfillment_method === "appointment" || ids.length === 0)
    return null;

  const again = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const products = await fetchProductsByIds(brand.id, ids);
      const plan = orderAgainPlan(
        order.order_items,
        products as Parameters<typeof orderAgainPlan>[1],
        { madeToOrderModule: Boolean(modules.made_to_order) },
      );
      for (const { product, variant, qty, tailored } of plan.add)
        addToCart(
          buildCartItem({
            product,
            variant,
            qty,
            selectedColor: variant.color,
            selectedSize: variant.size,
            ...(tailored !== undefined ? { tailored } : {}),
          }),
        );
      const openPiece = plan.open[0];
      if (plan.short.length > 0)
        toast.warning(
          `${t("غير متوفر بالكمية نفسها الآن:", "Not available in the same quantity now:")} ${plan.short.join(t("، ", ", "))}`,
        );
      if (openPiece) {
        const toPage = () =>
          navigate({
            to: "/$slug/product/$id",
            params: { slug: brand.slug, id: openPiece.id },
            search: openPiece.tailor ? { mode: "custom" } : {},
          });
        // Nothing else to add: straight to the piece's own page, where its measurements are given.
        if (plan.add.length === 0) {
          await toPage();
          return;
        }
        toast.info(
          `${t("تحتاج إلى القياسات أو التفاصيل:", "Needs measurements or details:")} ${plan.open.map((p) => p.name).join(t("، ", ", "))}`,
          { action: { label: t("فتح القطعة", "Open it"), onClick: () => void toPage() } },
        );
      }
      if (plan.add.length > 0 && !openCartDrawer())
        toast.success(t("تمت الإضافة إلى السلة", "Added to cart"));
    } catch {
      toast.error(
        t("تعذّر تكرار الطلب، حاول مرة أخرى.", "Could not order it again. Please try again."),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      className="h-8 gap-1 px-3 text-xs font-semibold pointer-coarse:min-h-11"
      disabled={busy}
      onClick={() => void again()}
    >
      <ShoppingBag className="h-3.5 w-3.5" />
      {t("اطلب مرة أخرى", "Order again")}
    </Button>
  );
}
