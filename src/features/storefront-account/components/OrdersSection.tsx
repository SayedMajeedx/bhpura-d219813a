import { OrderAgainButton } from "@/features/storefront-account/components/OrderAgainButton";
import { atelierContact, orderHandedOver } from "@/features/order-receipt/lib/order-track";
import { purchaseMeasurements } from "../lib/purchase-collection";
import { formatCustomFieldsList } from "@/lib/addons/custom-fields";
import { whatsappChatUrl } from "@/lib/whatsapp-phone";
import { TrackedParcels } from "@/features/order-receipt/components/TrackedParcels";
import { whatsappMessageUrl } from "@/lib/whatsapp-phone";
import { useState } from "react";
import { SectionSkeleton } from "@/components/ui/section-skeleton";
import { useStorefront, formatPrice } from "@/lib/storefront-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OsEmptyState } from "@/components/os/os-empty-state";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  PackageSearch,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  FileText,
  RotateCcw,
  RefreshCw,
  Ruler,
} from "lucide-react";
import { statusMeta } from "@/features/storefront-account/lib/account-shared";
import type { OrderRow } from "@/features/storefront-account/lib/account-shared";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { OrderTimelineTracker } from "@/features/storefront-account/components/OrderTimelineTracker";
import { orderNumberLabel, orderNumberText } from "@/lib/order-number";

export function OrdersSection({
  currency,
  isAr,
  lang,
  orders,
  isLoading,
  onRequestReturn,
  onRefresh,
  refreshing = false,
  failed = false,
}: {
  currency: string;
  isAr: boolean;
  lang: "ar" | "en";
  orders?: OrderRow[];
  isLoading: boolean;
  onRequestReturn?: (order: OrderRow) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  failed?: boolean;
}) {
  const { t, settings } = useStorefront();
  const { vocabulary } = useVocabulary();
  const [expandedOrder, setExpandedOrder] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedOrder((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const contactSupport = (order: OrderRow) => {
    if (!settings.whatsapp_number) return;
    const totalText = formatPrice(Number(order.total), order.currency || currency, lang);
    const dateText = new Date(order.order_date).toLocaleDateString(
      isAr ? "ar-BH-u-nu-latn" : "en-BH",
    );

    const text = isAr
      ? `مرحباً! لدي استفسار بخصوص الطلب رقم ${orderNumberText(order.invoice_number, settings)} (القيمة إجمالاً: ${totalText}، تاريخ الطلب: ${dateText}). هل يمكنكم مساعدتي؟`
      : `Hello! I have an inquiry regarding my Order ${orderNumberLabel(order.invoice_number, settings)} (Total value: ${totalText}, Date: ${dateText}). Could you please assist me?`;
    window.open(whatsappMessageUrl(settings.whatsapp_number, text), "_blank");
  };

  const copyInvoiceLink = async (order: OrderRow) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const token = order.public_invoice_token || order.id;
    const url = `${origin}/invoice/${token}`;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      toast.success(t("تم نسخ رابط الفاتورة", "Invoice link copied to clipboard"));
    } catch {
      toast.error(t("عذراً، فشل نسخ الرابط", "Failed to copy invoice link"));
    }
  };

  if (isLoading) {
    return <SectionSkeleton rows={3} />;
  }

  if (failed && !orders)
    return (
      <div role="alert" className="space-y-3">
        <p>{t("تعذر تحميل الطلبات", "Could not load your orders")}</p>
        {onRefresh && (
          <Button size="touch" variant="outline" onClick={onRefresh} disabled={refreshing}>
            {t("إعادة المحاولة", "Try again")}
          </Button>
        )}
      </div>
    );

  if (!orders || orders.length === 0) {
    return (
      <OsEmptyState
        icon={PackageSearch}
        title={t("لا توجد أي طلبات نشطة", "No orders placed yet")}
        description={t(
          "لم تسجل أي مشتريات من هذا المتجر بعد. بمجرد إتمامك للشراء ستظهر طلباتك هنا.",
          "All purchases you make on this store will appear detailed in this panel.",
        )}
      />
    );
  }

  return (
    <div className="space-y-4">
      {onRefresh && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {failed && (
            <p role="status" className="text-sm text-muted-foreground">
              {t(
                "تعذر تحديث الطلبات. تظهر آخر بيانات تم تحميلها.",
                "Could not refresh orders. Showing the last loaded details.",
              )}
            </p>
          )}
          <Button size="touch" variant="outline" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={refreshing ? "animate-spin" : undefined} aria-hidden />
            {refreshing ? t("جاري التحديث", "Refreshing") : t("تحديث الطلبات", "Refresh orders")}
          </Button>
        </div>
      )}
      {orders.map((o) => {
        const st = statusMeta(o.status, o.payment_status, o.fulfillment_status, isAr);
        const isExpanded = !!expandedOrder[o.id];
        const tailored = o.order_items?.some((line) => line.location === "custom");
        const ask = atelierContact({
          status: o.status,
          fulfillmentStatus: o.fulfillment_status,
          fulfillmentMethod: o.fulfillment_method,
          tailored,
          chat: settings.whatsapp_enabled ? whatsappChatUrl(settings.whatsapp_number) : null,
          number: orderNumberLabel(o.invoice_number, settings),
          lang,
        });
        const date = new Date(o.order_date).toLocaleDateString(isAr ? "ar-BH-u-nu-latn" : "en-BH", {
          year: "numeric",
          month: "short",
          day: "numeric",
        });

        return (
          <Card
            key={o.id}
            className="p-5 border border-border-strong hover:border-primary/20 shadow-xs hover:shadow-md transition duration-(--motion-medium) rounded-xl bg-card"
          >
            {/* Header info bar */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-base" style={{ color: "var(--sf-heading)" }}>
                    {t("طلب رقم", "Order")} {orderNumberLabel(o.invoice_number, settings)}
                  </span>
                  <Badge
                    className={`${st.tone} text-xs font-bold border-0 px-2.5 py-0.5 rounded-full`}
                  >
                    {st.label}
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground">{date}</div>
              </div>
              <div className="text-end">
                <p className="text-xs uppercase font-bold tracking-widest text-muted-foreground">
                  {t("الإجمالي", "Total Value")}
                </p>
                <p className="text-lg font-bold mt-0.5" style={{ color: "var(--sf-heading)" }}>
                  {formatPrice(Number(o.total), o.currency || currency, lang)}
                </p>
              </div>
            </div>

            {/* Stepper tracking progress timeline */}
            <OrderTimelineTracker
              status={o.status}
              paymentStatus={o.payment_status}
              fulfillmentStatus={o.fulfillment_status}
              fulfillmentMethod={o.fulfillment_method}
              tailored={tailored}
              makingLabel={vocabulary.being_made?.[isAr ? "ar" : "en"]}
              isAr={isAr}
              t={t}
            />

            {ask && (
              <div className="mt-3">
                <Button asChild variant="outline" size="touch" className="whitespace-normal">
                  <a href={ask.url} target="_blank" rel="noopener noreferrer">
                    <Ruler aria-hidden />
                    {ask.label}
                  </a>
                </Button>
              </div>
            )}

            <TrackedParcels
              parcels={(o.order_parcels ?? []).map((p) => ({
                number: p.number,
                carrier: p.carrier,
                trackingNumber: p.tracking_number,
                trackingUrl: p.tracking_url,
              }))}
              lang={lang}
              className="mt-4"
            />

            {/* Expander list control */}
            <div className="mt-5 pt-3 border-t border-border-subtle">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => toggleExpand(o.id)}
                className="w-full text-xs flex items-center justify-between text-muted-foreground hover:text-foreground font-semibold px-2"
              >
                <span>{t("عرض تفاصيل المنتجات والمشتريات", "View ordered items detail")}</span>
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>

              {isExpanded && o.order_items && o.order_items.length > 0 && (
                <div className="mt-3 bg-muted/30 rounded-lg p-3.5 space-y-2 border border-border-subtle">
                  <ul className="space-y-2 text-xs">
                    {o.order_items.map((it) => (
                      <li
                        key={it.id}
                        className="flex justify-between items-center gap-3 border-b border-dashed border-border-subtle pb-2 last:border-0 last:pb-0"
                      >
                        <span className="font-medium text-foreground">
                          {it.description}{" "}
                          <span className="text-primary text-xs bg-primary/10 px-1.5 py-0.5 rounded ms-1">
                            × {it.quantity}
                          </span>
                        </span>
                        <span className="font-semibold text-muted-foreground shrink-0">
                          {formatPrice(
                            Number(it.unit_price) * it.quantity,
                            o.currency || currency,
                            lang,
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {o.order_items
                    .filter((line) => line.location === "custom")
                    .map((line) => {
                      const measurements = formatCustomFieldsList(
                        purchaseMeasurements(line.custom_field_values),
                        lang,
                      );
                      return measurements.length ? (
                        <div
                          key={line.id}
                          className="space-y-2 rounded-lg border border-border bg-card p-3"
                        >
                          <p className="font-medium">
                            {t("قياسات الطلب", "Order measurements")} ·{" "}
                            {line.description.split("\n")[0]}
                          </p>
                          <dl className="grid gap-1 sm:grid-cols-2">
                            {measurements.map((m) => (
                              <div key={m.key} className="flex flex-wrap justify-between gap-2">
                                <dt className="text-muted-foreground">{m.label}</dt>
                                <dd>{m.value}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : null;
                    })}
                </div>
              )}
            </div>

            {/* Actions Bar Footer */}
            <div className="mt-4 pt-4 border-t border-border-subtle flex flex-wrap gap-2 items-center justify-between">
              <div className="flex gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 px-3 font-semibold gap-1"
                  onClick={() => copyInvoiceLink(o)}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {t("رابط الفاتورة", "Invoice Link")}
                </Button>

                <OrderAgainButton order={o} />
                {onRequestReturn &&
                  ["delivery", "pickup"].includes(o.fulfillment_method || "delivery") &&
                  orderHandedOver(o.status, o.fulfillment_status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs h-8 px-3 font-semibold gap-1 text-primary hover:bg-primary/10 border-primary/30"
                      onClick={() => onRequestReturn(o)}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t("طلب إرجاع / استبدال", "Return / Exchange")}
                    </Button>
                  )}
              </div>

              {settings.whatsapp_enabled && settings.whatsapp_number && (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-8 px-3 font-bold gap-1 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 border-emerald-200 hover:border-emerald-300 transition"
                  onClick={() => contactSupport(o)}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  {t("مساعدة VIP بالواتساب", "VIP WhatsApp Help")}
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
