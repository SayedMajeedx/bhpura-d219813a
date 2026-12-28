import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CopyPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { catalogQueries } from "@/lib/data/catalog";
import { fetchOrderDetail } from "@/lib/data/orders";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import type { Order } from "@/features/orders/types";
import {
  canCopyOrder,
  copyOfOrder,
  discardOrderCopy,
  keepOrderCopy,
} from "@/features/orders/lib/copy-order";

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
      const [source, variants, products] = await Promise.all([
        fetchOrderDetail(order.brand_id, order.id, "office"),
        qc.fetchQuery({ ...catalogQueries.variantsWithArchived(order.brand_id), staleTime: 0 }),
        qc.fetchQuery({ ...catalogQueries.productsWithArchived(order.brand_id), staleTime: 0 }),
      ]);
      if (!canCopyOrder(source)) throw new Error("Order cannot be copied");
      const next = copyOfOrder(source, variants, products);
      if (!next.items.length) {
        toast.error(
          isAr
            ? "لا توجد قطع صالحة للنسخ. أنشئ طلبًا جديدًا."
            : "No eligible items to copy. Start a new order instead.",
        );
        return;
      }
      if (next.left.length || next.review.length) {
        const confirmed = await confirmDialog({
          title: isAr ? "مراجعة الطلب المنسوخ" : "Review copied order",
          description: isAr
            ? "سيتم فتح مسودة جديدة بأسعار القطع الحالية ورسوم التوصيل الحالية. راجع التفاصيل قبل الحفظ."
            : "A new draft uses current catalog prices and delivery fees. Review the details before saving.",
          facts: [
            ...(next.left.length
              ? [{ label: isAr ? "لن تُنسخ" : "Not copied", value: next.left.join("، ") }]
              : []),
            ...(next.review.length
              ? [
                  {
                    label: isAr ? "راجع التفاصيل والأسعار" : "Review custom details and prices",
                    value: next.review.join("، "),
                  },
                ]
              : []),
          ],
          confirmLabel: isAr ? "فتح المسودة" : "Open draft",
        });
        if (!confirmed) return;
      }
      keepOrderCopy(order.brand_id, next);
      try {
        await navigate({ to: "/admin/b/$slug/orders/$id", params: { slug, id: "new" } });
      } catch (error) {
        discardOrderCopy(order.brand_id, next);
        throw error;
      }
    } catch {
      toast.error(isAr ? "تعذّر نسخ الطلب، حاول مرة أخرى." : "Could not copy it. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const label = isAr ? "تكرار الطلب" : "Copy order";

  return inMenu ? (
    <DropdownMenuItem
      disabled={busy}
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
