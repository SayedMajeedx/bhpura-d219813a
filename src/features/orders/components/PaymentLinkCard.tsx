import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { logActivity } from "@/lib/activity-log";
import { invalidateActivityLogs } from "@/lib/data/activity-logs";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { homeCountryOf } from "@/lib/home-country";
import { getOrderCustomerName, getOrderCustomerPhone } from "@/lib/order-customer-snapshot";
import type { OrderNumberFormat } from "@/lib/order-number";
import { payOrderAddress } from "@/lib/platform-host";
import { whatsappChatUrl } from "@/lib/whatsapp-phone";
import type { Order } from "@/features/orders/types";
import type { UpdateStore } from "@/features/orders/components/CustomerUpdateCard";
import {
  offersPaymentLink,
  paymentLinkMessage,
  waitsForTransfer,
} from "@/features/orders/lib/payment-link";

/** The order's payment link: copied, or sent on WhatsApp with its words (`payment-link.ts`). */
export function PaymentLinkCard({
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
  const { data: settings } = useQuery(businessSettingsQueries.detail(brand.id));
  if (!offersPaymentLink(order, settings)) return null;

  const url = payOrderAddress(brand, order.public_invoice_token ?? "");
  const chat = whatsappChatUrl(getOrderCustomerPhone(order), homeCountryOf(settings));
  const record = async () => {
    await logActivity({
      brand_id: brand.id,
      order_id: order.id,
      action: "payment_link",
      en: "Shared the payment link with the customer",
      ar: "أرسل رابط الدفع للعميل",
    });
    await invalidateActivityLogs(qc);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(isAr ? "نُسخ رابط الدفع" : "Payment link copied");
      void record();
    } catch {
      toast.error(isAr ? "تعذّر النسخ" : "Could not copy it");
    }
  };
  const send = () => {
    const to: "ar" | "en" =
      order.language === "ar" || order.language === "en" ? order.language : lang;
    const text = paymentLinkMessage({
      lang: to,
      storeName: (to === "ar" ? brand.name_ar : null) || brand.name_en || brand.name_ar || "",
      customerName: getOrderCustomerName(order) || null,
      invoiceNumber: order.invoice_number ?? order.id.slice(0, 8),
      numberFormat: (settings ?? null) as OrderNumberFormat | null,
      url,
    });
    window.open(`${chat}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    void record();
  };

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-sm font-bold text-foreground">{isAr ? "رابط الدفع" : "Payment link"}</p>
        <p className="text-xs text-muted-foreground">
          {waitsForTransfer(order)
            ? isAr
              ? "يحوّل العميل بالبنفت ويرفق الإيصال، ثم تراجعه هنا."
              : "The customer pays by BenefitPay and attaches the receipt; you check it here."
            : isAr
              ? "الطلب بالدفع عند الاستلام، ويمكن للعميل الدفع بالبنفت الآن."
              : "This order is cash on delivery; the customer can pay by BenefitPay now instead."}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => void copy()}>
          <Copy className="h-4 w-4" />
          {isAr ? "نسخ" : "Copy"}
        </Button>
        {chat && (
          <Button size="sm" variant="outline" className="gap-1.5" onClick={send}>
            <MessageCircle className="h-4 w-4" />
            {isAr ? "واتساب" : "WhatsApp"}
          </Button>
        )}
      </div>
    </Card>
  );
}
