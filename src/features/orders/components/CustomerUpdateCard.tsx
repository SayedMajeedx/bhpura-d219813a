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
import {
  CUSTOMER_UPDATE_ACTION,
  UPDATE_LABEL,
  customerUpdateMessage,
  lastUpdateSent,
  updateKind,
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
 * message written in the order's language and the link to follow it. It says when this stage was
 * told already. Drawn for a customer WhatsApp can reach.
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
  const kind = updateKind(order);
  const { data: settings } = useQuery(businessSettingsQueries.detail(brand.id));
  const chat = whatsappChatUrl(getOrderCustomerPhone(order), homeCountryOf(settings));
  const shown = Boolean(kind && chat);
  const { data: parcels = [] } = useQuery(
    parcelQueries.forOrder(brand.id, order.id, shown && kind === "on_the_way"),
  );
  const { data: logs = [] } = useQuery({
    ...activityLogsQueries.forOrder(brand.id, order.id),
    enabled: shown,
  });
  if (!kind || !chat) return null;

  const told = lastUpdateSent(logs, kind);
  const send = async () => {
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
      en: `Opened WhatsApp to tell the customer: ${UPDATE_LABEL[kind].en}`,
      ar: `فتح واتساب لإبلاغ العميل: ${UPDATE_LABEL[kind].ar}`,
      metadata: { kind },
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
          {told
            ? isAr
              ? `أُبلغ العميل في ${formatDate(told, "ar-BH-u-nu-latn")}`
              : `Told on ${formatDate(told, "en-GB")}`
            : isAr
              ? "رسالة واتساب جاهزة بلغة الطلب، مع رابط المتابعة."
              : "A WhatsApp message in the order's language, with the link to follow it."}
        </p>
      </div>
      <Button
        size="sm"
        variant={told ? "ghost" : "outline"}
        className="gap-1.5"
        onClick={() => void send()}
      >
        <MessageCircle className="h-4 w-4" />
        {told ? (isAr ? "إرسال مرة أخرى" : "Send again") : isAr ? "واتساب" : "WhatsApp"}
      </Button>
    </Card>
  );
}
