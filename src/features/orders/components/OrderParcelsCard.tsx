import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, PackagePlus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { invalidateActivityLogs } from "@/lib/data/activity-logs";
import { invalidateOrders, parcelKeys, parcelQueries, removeOrderParcel } from "@/lib/data/orders";
import { formatDate } from "@/lib/format";
import { orderLineName } from "@/lib/order-line-name";
import { getFriendlyErrorMessage } from "@/lib/utils";
import type { Order } from "@/features/orders/types";
import {
  beforeParcelDispatch,
  canRecordParcel,
  leftToSend,
  parcelProgress,
  parcelTitle,
  parcelTrackingUrl,
  type Parcel,
} from "@/features/orders/lib/parcels";
import { ParcelDialog, type ParcelOrderLine } from "@/features/orders/components/ParcelDialog";
import { ParcelTrackingDialog } from "@/features/orders/components/ParcelTrackingDialog";

/**
 * An order's parcels on the order page: who carries each, its tracking number and what is in it,
 * and sending what is left. A store that delivers with its own people never needs it, so with no
 * parcel yet it is one quiet line.
 */
export function OrderParcelsCard({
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
  const [adding, setAdding] = useState(false);
  const [correcting, setCorrecting] = useState<Parcel | null>(null);
  const isDelivery = String(order.fulfillment_method || "delivery").toLowerCase() === "delivery";
  const parcelsQ = useQuery(parcelQueries.forOrder(brandId, order.id, isDelivery));
  const parcels = parcelsQ.data ?? [];
  const lines = (order.order_items ?? []) as ParcelOrderLine[];
  const canRemove = beforeParcelDispatch(order);
  const left = leftToSend(lines, parcels);
  const progress = parcelsQ.isSuccess ? parcelProgress(lines, parcels) : null;
  const ready = parcelsQ.isSuccess && progress !== null;
  const canSend = ready && canRecordParcel(order) && left.length > 0;
  if (!isDelivery || order.id === "new") return null;
  if (!ready) {
    const failed = parcelsQ.isError || (parcelsQ.isSuccess && progress === null);
    return (
      <Card
        className="flex flex-wrap items-center justify-between gap-2 p-4"
        role={failed ? "alert" : "status"}
      >
        <div>
          <p className="text-sm font-bold">{isAr ? "الشحن والتتبع" : "Shipping and tracking"}</p>
          <p className="text-xs text-muted-foreground">
            {failed
              ? isAr
                ? "تعذر التحقق من الشحنات. لا يمكن إضافة أو حذف شحنة حتى يتم التحقق."
                : "Could not verify parcels. Adding or removing a parcel is unavailable until verified."
              : isAr
                ? "جارٍ التحقق من الشحنات…"
                : "Checking parcels…"}
          </p>
        </div>
        {failed && (
          <Button size="sm" variant="outline" onClick={() => void parcelsQ.refetch()}>
            {isAr ? "إعادة المحاولة" : "Retry"}
          </Button>
        )}
      </Card>
    );
  }
  if (parcels.length === 0 && !canSend) return null;

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: parcelKeys.forOrder(brandId, order.id) });
    invalidateActivityLogs(qc);
    await onChanged();
    void invalidateOrders(qc, brandId);
  };
  const remove = async (id: string, title: string) => {
    const yes = await confirmDialog({
      title: isAr ? "إلغاء تسجيل هذا الطرد؟" : "Take this parcel off the order?",
      description: isAr
        ? "تعود قطعه إلى ما لم يُرسل بعد. لا تتغير مرحلة الطلب."
        : "Its pieces go back to what is still to send. The order's stage does not change.",
      facts: [{ label: isAr ? "الطرد" : "Parcel", value: title }],
      confirmLabel: isAr ? "إلغاء الطرد" : "Take it off",
      destructive: true,
    });
    if (!yes) return;
    try {
      await removeOrderParcel(id);
      await refresh();
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(error, isAr ? "تعذّر إلغاء الطرد" : "Could not take it off"),
      );
    }
  };

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-foreground">
            {isAr ? "الشحن والتتبّع" : "Shipping and tracking"}
          </p>
          {progress && parcels.length > 0 ? (
            <p className="text-xs text-muted-foreground">
              {isAr
                ? `تم تسجيل إرسال ${progress.sent} من ${progress.total} · المتبقي: ${progress.remaining}`
                : `${progress.sent} of ${progress.total} recorded as dispatched · ${progress.remaining} remaining`}
            </p>
          ) : canSend ? (
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "يمكن إضافة رقم تتبع الناقل ليتمكن العميل من المتابعة."
                : "With a carrier? Add its tracking number for the customer to follow."}
            </p>
          ) : null}
        </div>
        {canSend && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={parcelsQ.isFetching}
            onClick={() => setAdding(true)}
          >
            <PackagePlus className="h-4 w-4" />
            {parcels.length > 0
              ? isAr
                ? "طرد آخر"
                : "Another parcel"
              : isAr
                ? "إضافة طرد"
                : "Add a parcel"}
          </Button>
        )}
      </div>
      {parcels.length > 0 && (
        <ul className="divide-y divide-border border-t border-border">
          {parcels.map((parcel) => {
            const title = parcelTitle(parcel, lang);
            const url = parcelTrackingUrl(parcel);
            return (
              <li key={parcel.id} className="flex items-start justify-between gap-2 py-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="break-words text-sm font-semibold text-foreground">{title}</p>
                  <p className="break-words text-xs text-muted-foreground">
                    {[
                      formatDate(parcel.createdAt, isAr ? "ar-BH-u-nu-latn" : "en-GB"),
                      ...parcel.lines.flatMap((l) => {
                        const line = lines.find((it) => it.id === l.orderItemId);
                        return line ? [`${orderLineName(line, lang)} × ${l.quantity}`] : [];
                      }),
                    ].join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  {url && (
                    <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={isAr ? `تتبّع ${title}` : `Track ${title}`}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </Button>
                  )}
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8 text-muted-foreground"
                    aria-label={isAr ? `تصحيح تتبّع ${title}` : `Correct the tracking of ${title}`}
                    onClick={() => setCorrecting(parcel)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  {canRemove && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground"
                      aria-label={isAr ? `إلغاء ${title}` : `Take off ${title}`}
                      disabled={parcelsQ.isFetching}
                      onClick={() => void remove(parcel.id, title)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ParcelDialog
        open={adding}
        onOpenChange={setAdding}
        order={order}
        left={left}
        lang={lang}
        onRecorded={refresh}
      />
      {correcting && (
        <ParcelTrackingDialog
          key={correcting.id}
          parcel={correcting}
          lang={lang}
          onClose={() => setCorrecting(null)}
          onSaved={refresh}
        />
      )}
    </Card>
  );
}
