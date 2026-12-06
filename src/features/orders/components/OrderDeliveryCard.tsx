import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Store, TriangleAlert, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { logActivity } from "@/lib/activity-log";
import { invalidateActivityLogs } from "@/lib/data/activity-logs";
import {
  deliveryAttemptKeys,
  deliveryAttemptQueries,
  invalidateOrders,
  setOrderStage,
} from "@/lib/data/orders";
import { attemptLine, canRecordFailure } from "@/features/orders/lib/delivery-failure";
import { FailedDeliveryDialog } from "@/features/orders/components/FailedDeliveryDialog";
import type { Order } from "@/features/orders/types";

/**
 * A delivery on the order page once it is out of the store: the attempts that failed and why,
 * "Couldn't deliver" for a store whose own people deliver (a courier records it on their page),
 * and, after a failure, taking the parcel back to the store. Sending it again is the order's
 * next-step button; cancelling it is in the stage menu. Drawn only when there is something to say.
 */
export function OrderDeliveryCard({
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
  const isDelivery = String(order.fulfillment_method || "delivery").toLowerCase() === "delivery";
  const attemptsQ = useQuery(deliveryAttemptQueries.forOrder(brandId, order.id, isDelivery));
  const [failing, setFailing] = useState(false);
  const [busy, setBusy] = useState(false);

  const failed = String(order.fulfillment_status ?? "").toUpperCase() === "DELIVERY_FAILED";
  const canFail = canRecordFailure(order);
  const attempts = attemptsQ.data ?? [];
  if (!isDelivery || (!failed && !canFail && attempts.length === 0)) return null;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: deliveryAttemptKeys.forOrder(brandId, order.id) });
    invalidateActivityLogs(qc);
    await onChanged();
    void invalidateOrders(qc, brandId);
  };

  const backToStore = async () => {
    const yes = await confirmDialog({
      title: isAr ? "عاد الطلب إلى المتجر؟" : "Is the parcel back at the store?",
      description: isAr
        ? "يعود الطلب إلى «للتجهيز» دون مندوب، ويبقى مخزونه محجوزًا. أرسله لاحقًا أو ألغِه."
        : "The order goes back to be prepared, with no courier, its stock still held. Send it later or cancel it.",
      confirmLabel: isAr ? "نعم، في المتجر" : "Yes, it is back",
    });
    if (!yes) return;
    setBusy(true);
    try {
      await setOrderStage(order.id, "NEEDS_PACKING", { courierId: null });
      await logActivity({
        action: "status_change",
        order_id: order.id,
        en: "The parcel came back to the store",
        ar: "عاد الطلب إلى المتجر",
      });
      toast.success(isAr ? "الطلب في المتجر" : "The order is back at the store");
      await refresh();
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, isAr ? "تعذّر تحديث الطلب" : "Could not update"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      className={failed ? "space-y-3 border-destructive/40 bg-destructive/5 p-4" : "space-y-3 p-4"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-sm font-bold text-foreground">
          {failed && <TriangleAlert className="h-4 w-4 text-destructive" />}
          {failed
            ? isAr
              ? "تعذّر التوصيل"
              : "Delivery could not be made"
            : isAr
              ? "التوصيل"
              : "Delivery"}
        </p>
        <div className="flex flex-wrap gap-2">
          {canFail && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5 text-destructive"
              onClick={() => setFailing(true)}
            >
              <XCircle className="h-4 w-4" />
              {isAr ? "تعذّر التوصيل" : "Couldn't deliver"}
            </Button>
          )}
          {failed && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              disabled={busy}
              onClick={backToStore}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />}
              {isAr ? "عاد إلى المتجر" : "Back at the store"}
            </Button>
          )}
        </div>
      </div>
      {attempts.length > 0 && (
        <ul className="space-y-1">
          {attempts.map((attempt, index) => (
            <li key={attempt.id} dir="auto" className="break-words text-sm text-foreground">
              {attemptLine(attempt, index + 1, lang)}
              <span className="ms-1.5 text-xs text-muted-foreground">
                {new Date(attempt.createdAt).toLocaleString(isAr ? "ar-BH-u-nu-latn" : "en-GB", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p className="text-xs text-muted-foreground">
          {isAr
            ? "أرسله مرة أخرى بالزر أعلاه، أو أعده إلى المتجر، أو ألغِه من قائمة المراحل."
            : "Send it again with the button above, take it back to the store, or cancel it from the stage menu."}
        </p>
      )}
      <FailedDeliveryDialog
        open={failing}
        onOpenChange={setFailing}
        orderId={order.id}
        lang={lang}
        onRecorded={refresh}
      />
    </Card>
  );
}
