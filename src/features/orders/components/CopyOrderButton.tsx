import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CopyPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { catalogQueries } from "@/lib/data/catalog";
import { variantsInUse } from "@/lib/variant-archive";
import type { Order } from "@/features/orders/types";
import { canCopyOrder, copyOfOrder, keepOrderCopy } from "@/features/orders/lib/copy-order";

/**
 * "Order again" for staff: a new order with the same customer and pieces at today's prices,
 * opened to be checked and saved. In the phone's menu it is one of its items.
 */
export function CopyOrderButton({
  order,
  slug,
  lang,
  inMenu = false,
}: {
  order: Order;
  slug: string;
  lang: "ar" | "en";
  inMenu?: boolean;
}) {
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!canCopyOrder(order)) return null;

  const copy = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const variants = await qc.fetchQuery(catalogQueries.variantsWithArchived(order.brand_id));
      const next = copyOfOrder(order, variantsInUse(variants));
      keepOrderCopy(order.brand_id, next);
      if (next.left.length > 0) {
        toast.warning(
          isAr
            ? `لم تعد متوفرة في المتجر ولم تُنسخ: ${next.left.join("، ")}`
            : `No longer in the store, so not copied: ${next.left.join(", ")}`,
        );
      }
      await navigate({ to: "/admin/b/$slug/orders/$id", params: { slug, id: "new" } });
    } catch {
      toast.error(isAr ? "تعذّر نسخ الطلب، حاول مرة أخرى." : "Could not copy it. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const label = isAr ? "تكرار الطلب" : "Copy order";

  return inMenu ? (
    <DropdownMenuItem
      onClick={() => void copy()}
      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-xs font-medium"
    >
      <CopyPlus className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span>{label}</span>
    </DropdownMenuItem>
  ) : (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="gap-1.5"
      disabled={busy}
      onClick={() => void copy()}
    >
      <CopyPlus className="h-4 w-4" />
      {label}
    </Button>
  );
}
