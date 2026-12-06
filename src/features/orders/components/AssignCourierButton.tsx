import { useId, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { invalidateOrders, setOrderStage } from "@/lib/data/orders";
import { useBrandCouriers } from "@/features/orders/hooks/use-brand-couriers";
import { generateCourierWhatsAppUrl, recordCourierNotified } from "@/lib/courier-whatsapp";
import { useOrderNumberFormat } from "@/hooks/use-order-number";
import { useBrand } from "@/lib/brand-context";
import type { Order } from "@/features/orders/types";

const NO_COURIER = "none";

/**
 * Hands a delivery to a courier (`set_order_stage` to ASSIGNED with the courier), from the order
 * page: packing it for the first time, or sending it again after a delivery that could not be
 * made. It asks which courier, as the orders list always did; the order page's "Pack & Assign"
 * once marked an order assigned with nobody to take it.
 */
export function AssignCourierButton({
  order,
  brandId,
  lang,
  className,
  variant,
  title,
  children,
  onDone,
}: {
  order: Order;
  brandId: string;
  lang: "ar" | "en";
  className?: string;
  variant?: "default" | "outline";
  title: string;
  children: ReactNode;
  onDone: () => void | Promise<void>;
}) {
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const brand = useBrand();
  const numberFormat = useOrderNumberFormat(brandId);
  const couriersQ = useBrandCouriers(brandId);
  const selectId = useId();
  const notesId = useId();
  const [open, setOpen] = useState(false);
  const [courier, setCourier] = useState<string>(order.assigned_to ?? NO_COURIER);
  const [notes, setNotes] = useState(order.delivery_notes ?? "");
  const [busy, setBusy] = useState(false);

  const openDialog = () => {
    setCourier(order.assigned_to ?? NO_COURIER);
    setNotes(order.delivery_notes ?? "");
    setOpen(true);
  };

  const assign = async () => {
    setBusy(true);
    try {
      const courierId = courier === NO_COURIER ? null : courier;
      await setOrderStage(order.id, "ASSIGNED", {
        courierId,
        ...(notes !== (order.delivery_notes ?? "") ? { deliveryNotes: notes } : {}),
      });
      const chosen = (couriersQ.data ?? []).find((c) => c.id === courierId);
      const waUrl = chosen?.phone
        ? generateCourierWhatsAppUrl({
            order,
            courierPhone: chosen.phone,
            courierName: chosen.name || chosen.email || "",
            brandSlug: brand.slug,
            lang,
            numberFormat,
          })
        : "";
      toast.success(
        chosen
          ? isAr
            ? `أُسند الطلب إلى ${chosen.name || "المندوب"}`
            : `Assigned to ${chosen.name || "the courier"}`
          : isAr
            ? "الطلب جاهز للتوصيل"
            : "Ready for delivery",
        waUrl
          ? {
              action: {
                label: isAr ? "إشعار عبر واتساب" : "Notify on WhatsApp",
                onClick: async () => {
                  await recordCourierNotified(order.id);
                  window.open(waUrl, "_blank", "noopener,noreferrer");
                },
              },
              duration: 10000,
            }
          : undefined,
      );
      setOpen(false);
      await onDone();
      void invalidateOrders(qc, brandId);
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(error, isAr ? "تعذّر إسناد الطلب" : "Could not assign the order"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button className={className} variant={variant} onClick={openDialog}>
        {children}
      </Button>
      <AppDialog
        open={open}
        onOpenChange={setOpen}
        kind="form"
        size="sm"
        busy={busy}
        onSubmit={assign}
      >
        <AppDialogHeader title={title} />
        <AppDialogBody>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor={selectId}>{isAr ? "المندوب" : "Courier"}</Label>
              <Select value={courier} onValueChange={setCourier}>
                <SelectTrigger id={selectId} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_COURIER}>
                    {isAr
                      ? "بدون حساب مندوب (نوصّله بأنفسنا)"
                      : "No courier account (we deliver it)"}
                  </SelectItem>
                  {(couriersQ.data ?? []).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name || c.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={notesId}>
                {isAr ? "ملاحظات التوصيل (اختياري)" : "Delivery notes (optional)"}
              </Label>
              <Input
                id={notesId}
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder={
                  isAr ? "رقم التتبع أو تعليمات للمندوب" : "Tracking number or instructions"
                }
              />
            </div>
          </div>
        </AppDialogBody>
        <AppDialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>
            {isAr ? "رجوع" : "Back"}
          </Button>
          <Button type="submit" className="gap-2 font-bold" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {isAr ? "إسناد" : "Assign"}
          </Button>
        </AppDialogFooter>
      </AppDialog>
    </>
  );
}
