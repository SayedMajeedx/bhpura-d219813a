import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { formatMoney } from "@/lib/format";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { useProfileOptional } from "@/lib/profile-context";
import { invalidateActivityLogs } from "@/lib/data/activity-logs";
import {
  invalidateOrders,
  refundKeys,
  refundQueries,
  resolvePendingRefund,
} from "@/lib/data/orders";
import {
  orderCancelled,
  refundLeft,
  refundMethodLabel,
  refundStateLabel,
  type OrderRefund,
} from "@/features/orders/lib/refunds";
import { RefundDialog } from "@/features/orders/components/RefundDialog";
import type { Order } from "@/features/orders/types";

/**
 * A cancelled order that took money says what was paid, what went back and what is left, and
 * offers the refund: to the card through Tap, or recorded as given back by the store. A card
 * refund Tap could not answer waits, and an admin settles it after checking the Tap dashboard.
 * Drawn only on a cancelled order that collected money or has refunds.
 */
export function OrderRefundCard({
  order,
  brandId,
  lang,
  onChanged,
}: {
  order: Order;
  brandId: string;
  lang: "ar" | "en";
  onChanged: () => void | Promise<unknown>;
}) {
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const isAdmin = useProfileOptional()?.isAdmin ?? false;
  const cancelled = orderCancelled(order);
  const refundsQ = useQuery(refundQueries.forOrder(brandId, order.id, cancelled));
  const [open, setOpen] = useState(false);
  const refunds = refundsQ.data ?? [];
  const paid = Number(order.advance_paid ?? 0);
  if (!cancelled || refundsQ.isPending || (paid <= 0 && refunds.length === 0)) return null;

  const currency = order.currency || "BHD";
  const money = (n: number) => formatMoney(n, currency, lang);
  const left = refundLeft(order, refunds);
  const refunded = refunds
    .filter((r) => r.status === "recorded")
    .reduce((sum, r) => sum + r.amount, 0);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: refundKeys.forOrder(brandId, order.id) });
    invalidateActivityLogs(qc);
    await onChanged();
    void invalidateOrders(qc, brandId);
  };

  const settle = async (refund: OrderRefund, refundedNow: boolean) => {
    const yes = await confirmDialog({
      title: refundedNow
        ? isAr
          ? "وصل الاسترداد في لوحة Tap؟"
          : "Does the Tap dashboard show this refund?"
        : isAr
          ? "لم يتم الاسترداد في Tap؟"
          : "Was this refund not made in Tap?",
      description: refundedNow
        ? isAr
          ? "يُسجَّل المبلغ مستردًا."
          : "The amount is recorded as refunded."
        : isAr
          ? "يعود المبلغ متاحًا للاسترداد."
          : "The amount can be refunded again.",
      destructive: !refundedNow,
    });
    if (!yes) return;
    try {
      await resolvePendingRefund(refund.id, refundedNow);
      await refresh();
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, isAr ? "تعذّر التحديث" : "Could not update"));
    }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">{isAr ? "استرداد المبلغ" : "Refund"}</p>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? `دُفع ${money(paid)} · استُرد ${money(refunded)} · بقي ${money(left)}`
              : `Paid ${money(paid)} · Refunded ${money(refunded)} · Left ${money(left)}`}
          </p>
        </div>
        {left > 0 && (
          <Button size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
            <Undo2 className="h-4 w-4" />
            {isAr ? "استرداد" : "Refund"}
          </Button>
        )}
      </div>
      {refunds.length > 0 && (
        <ul className="divide-y divide-border">
          {refunds.map((refund) => (
            <li key={refund.id} className="space-y-1 py-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-foreground">
                  {money(refund.amount)} · {refundMethodLabel(refund.method, lang)}
                </span>
                <span
                  className={
                    refund.status === "failed"
                      ? "text-xs font-semibold text-destructive"
                      : refund.status === "pending"
                        ? "text-xs font-semibold text-warning"
                        : "text-xs font-semibold text-success"
                  }
                >
                  {refundStateLabel(refund, lang)}
                </span>
              </div>
              {(refund.reference || refund.note || refund.failure) && (
                <p dir="auto" className="break-words text-xs text-muted-foreground">
                  {[refund.reference, refund.note, refund.failure].filter(Boolean).join(" · ")}
                </p>
              )}
              {refund.status === "pending" && isAdmin && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button size="sm" variant="outline" onClick={() => settle(refund, true)}>
                    {isAr ? "تم في Tap" : "Refunded in Tap"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => settle(refund, false)}>
                    {isAr ? "لم يتم" : "Not refunded"}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && (
        <RefundDialog
          open={open}
          onOpenChange={setOpen}
          order={order}
          orderId={order.id}
          left={left}
          currency={currency}
          lang={lang}
          onDone={refresh}
        />
      )}
    </Card>
  );
}
