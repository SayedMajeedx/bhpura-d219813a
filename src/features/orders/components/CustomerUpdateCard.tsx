import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { logActivity } from "@/lib/activity-log";
import { activityLogsQueries, invalidateActivityLogs } from "@/lib/data/activity-logs";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { parcelQueries } from "@/lib/data/orders";
import { tailoredEstimate, type EstimateSettings } from "@/lib/delivery-estimate";
import { formatDate } from "@/lib/format";
import { homeCountryOf } from "@/lib/home-country";
import { getOrderCustomerName, getOrderCustomerPhone } from "@/lib/order-customer-snapshot";
import { orderNumberLabel, type OrderNumberFormat } from "@/lib/order-number";
import { trackOrderAddress } from "@/lib/platform-host";
import { whatsappChatUrl } from "@/lib/whatsapp-phone";
import type { Order } from "@/features/orders/types";
import { parcelProgress } from "@/features/orders/lib/parcels";
import type { ParcelOrderLine } from "./ParcelDialog";
import {
  CUSTOMER_UPDATE_ACTION,
  UPDATE_LABEL,
  customerUpdateMessage,
  lastUpdateSent,
  updateKind,
  updateKindForParcels,
} from "@/features/orders/lib/customer-updates";

export type UpdateStore = {
  id: string;
  slug: string;
  custom_domain?: string | null;
  name_ar?: string | null;
  name_en?: string | null;
};

/**
 * Telling the customer where their order is, at any stage: one tap opens WhatsApp with the
 * message written in the order's language and the link to follow it. It records when the draft was
 * opened, not whether the customer received it. Drawn for a customer WhatsApp can reach.
 */
export function CustomerUpdateCard({
  order,
  brand,
  lang,
}: {
  order: Order;
  brand: UpdateStore;
  lang: "ar" | "en";
}) {
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const baseKind = updateKind(order);
  const { data: settings } = useQuery(businessSettingsQueries.detail(brand.id));
  const chat = whatsappChatUrl(getOrderCustomerPhone(order), homeCountryOf(settings));
  const shown = Boolean(baseKind && chat);
  const checkParcels =
    shown &&
    String(order.fulfillment_method || "delivery").toLowerCase() === "delivery" &&
    baseKind !== "cancelled" &&
    baseKind !== "delivered" &&
    baseKind !== "not_delivered";
  const parcelsQ = useQuery(parcelQueries.forOrder(brand.id, order.id, checkParcels));
  const parcels = parcelsQ.data ?? [];
  const lines = (order.order_items ?? []) as ParcelOrderLine[];
  const progress = checkParcels && parcelsQ.isSuccess ? parcelProgress(lines, parcels) : null;
  const parcelBlocked =
    checkParcels && (!parcelsQ.isSuccess || parcelsQ.isFetching || progress === null);
  const kind =
    checkParcels && !parcelBlocked ? updateKindForParcels(order, lines, parcels) : baseKind;
  const { data: logs = [] } = useQuery({
    ...activityLogsQueries.forOrder(brand.id, order.id),
    enabled: shown,
  });
  if (!kind || !chat) return null;

  const parcelSignature =
    (kind === "partial_dispatch" || kind === "on_the_way") && parcels.length
      ? parcels
          .map((parcel) => parcel.id)
          .sort()
          .join(",")
      : undefined;
  const told = lastUpdateSent(logs, kind, parcelSignature);
  const send = async () => {
    if (parcelBlocked) return;
    const to: "ar" | "en" =
      order.language === "ar" || order.language === "en" ? order.language : lang;
    const numberFormat = (settings ?? null) as OrderNumberFormat | null;
    const text = customerUpdateMessage({
      kind,
      lang: to,
      storeName: (to === "ar" ? brand.name_ar : null) || brand.name_en || brand.name_ar || "",
      customerName: getOrderCustomerName(order) || null,
      invoiceNumber: order.invoice_number ?? order.id.slice(0, 8),
      numberFormat,
      trackUrl: order.invoice_number
        ? trackOrderAddress(brand, orderNumberLabel(order.invoice_number, numberFormat))
        : null,
      parcels,
      estimate: tailoredEstimate((settings ?? {}) as EstimateSettings, to),
    });
    window.open(`${chat}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    await logActivity({
      brand_id: brand.id,
      order_id: order.id,
      action: CUSTOMER_UPDATE_ACTION,
      en: `Requested WhatsApp draft for customer: ${UPDATE_LABEL[kind].en}`,
      ar: `فتح واتساب لإبلاغ العميل: ${UPDATE_LABEL[kind].ar}`,
      metadata: { kind, parcelSignature },
    });
    await invalidateActivityLogs(qc);
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-sm font-bold text-foreground">
          {isAr ? "إبلاغ العميل" : "Tell the customer"}: {UPDATE_LABEL[kind][lang]}
        </p>
        <p className="text-xs text-muted-foreground">
          {parcelBlocked
            ? isAr
              ? "يجب التحقق من الشحنات قبل فتح رسالة التحديث."
              : "Verify parcels before opening the update message."
            : told
              ? isAr
                ? `تم طلب فتح مسودة واتساب في ${formatDate(told, "ar-BH-u-nu-latn")}`
                : `WhatsApp draft requested on ${formatDate(told, "en-GB")}`
              : isAr
                ? "مسودة واتساب بلغة الطلب مع رابط المتابعة؛ الإرسال يدوي."
                : "A WhatsApp draft in the order's language, with the tracking link; send it manually."}
        </p>
      </div>
      <Button
        size="sm"
        variant={told ? "ghost" : "outline"}
        className="gap-1.5"
        disabled={parcelBlocked}
        onClick={() => void send()}
      >
        <MessageCircle className="h-4 w-4" />
        {told ? (isAr ? "فتح مرة أخرى" : "Open again") : isAr ? "واتساب" : "WhatsApp"}
      </Button>
    </Card>
  );
}
