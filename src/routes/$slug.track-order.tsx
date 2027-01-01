import { TrackedReturn } from "@/features/order-receipt/components/TrackedReturn";
import { TrackedParcels } from "@/features/order-receipt/components/TrackedParcels";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { PackageSearch, RefreshCw } from "lucide-react";
import { useStorefront, useStoreModules } from "@/lib/storefront-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trackOrder, type TrackResult } from "@/lib/order-receipt.functions";
import { OrderReceiptCard } from "@/features/order-receipt/components/OrderReceiptCard";
import { receiptTailored } from "@/features/order-receipt/lib/order-receipt";
import {
  measurementsStillOpen,
  atelierContact,
  storeChatLink,
} from "@/features/order-receipt/lib/order-track";
import { orderNumberLabel } from "@/lib/order-number";
import { whatsappChatUrl } from "@/lib/whatsapp-phone";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { OrderTimelineTracker } from "@/features/storefront-account/components/OrderTimelineTracker";
import { statusMeta } from "@/features/storefront-account/lib/account-shared";

/**
 * Where a shopper follows an order without an account: its number and the phone it was placed
 * with show its stage, what is in it and its invoice. Before it, only a signed-in shopper could
 * see an order again, and "where is my order?" was a message to the store.
 */
export const Route = createFileRoute("/$slug/track-order")({
  // "?number=1042" reaches here as a number.
  validateSearch: (search: Record<string, unknown>): { number?: string } => {
    const number = String(search.number ?? "");
    return number && number.length <= 32 ? { number } : {};
  },
  head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
  component: TrackOrderPage,
});

function TrackOrderPage() {
  const { brand, lang, settings, t } = useStorefront();
  const { vocabulary } = useVocabulary();
  const modules = useStoreModules();
  const search = Route.useSearch();
  const [number, setNumber] = useState(search.number ?? "");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TrackResult | null>(null);
  const [refreshError, setRefreshError] = useState(false);
  // What the shown order was opened with: the fields can be typed in again meanwhile.
  const [opened, setOpened] = useState({ number: "", phone: "" });
  const isAr = lang === "ar";

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !number.trim() || !phone.trim()) return;
    setResult(null);
    setRefreshError(false);
    setOpened({ number: "", phone: "" });
    setBusy(true);
    try {
      setResult(await trackOrder({ data: { slug: brand.slug, number, phone } }));
      setOpened({ number, phone });
    } catch {
      setResult({ found: false, limited: false });
    } finally {
      setBusy(false);
    }
  };

  const refresh = async () => {
    if (busy || !opened.number || !opened.phone) return;
    setBusy(true);
    setRefreshError(false);
    try {
      const next = await trackOrder({ data: { slug: brand.slug, ...opened } });
      if (!next.found && next.limited) {
        setRefreshError(true);
      } else {
        setResult(next);
        if (!next.found) setOpened({ number: "", phone: "" });
      }
    } catch {
      setRefreshError(true);
    } finally {
      setBusy(false);
    }
  };

  const receipt = result?.found ? result.receipt : null;
  const status = receipt
    ? statusMeta(receipt.status, receipt.paymentStatus, receipt.fulfillmentStatus, isAr)
    : null;

  // Before the workshop a measurement can be put right; once it arrives, an alteration asked for.
  const stillOpen =
    Boolean(receipt) &&
    receiptTailored(receipt!) &&
    measurementsStillOpen(receipt!.status, receipt!.fulfillmentStatus);
  const number_ = receipt ? orderNumberLabel(receipt.invoiceNumber, receipt.numberFormat) : "";
  const chat = settings?.whatsapp_enabled ? whatsappChatUrl(settings.whatsapp_number) : null;
  const ask = receipt
    ? atelierContact({
        status: receipt.status,
        fulfillmentStatus: receipt.fulfillmentStatus,
        fulfillmentMethod: receipt.fulfillmentMethod,
        tailored: receiptTailored(receipt),
        chat,
        number: number_,
        lang,
      })
    : null;

  return (
    <div className="mx-auto w-full max-w-lg space-y-6 px-4 py-8 sm:py-12">
      <div className="space-y-2 text-center">
        <PackageSearch className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-2xl sm:text-3xl">{t("تتبّع طلبك", "Track your order")}</h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "اكتب رقم الطلب ورقم الهاتف الذي طلبت به.",
            "Enter your order number and the phone number you ordered with.",
          )}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="track-number">{t("رقم الطلب", "Order number")}</Label>
          <Input
            id="track-number"
            value={number}
            disabled={busy}
            onChange={(event) => {
              setNumber(event.target.value);
              setResult(null);
              setOpened({ number: "", phone: "" });
            }}
            inputMode="text"
            autoComplete="off"
            dir="ltr"
            maxLength={32}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="track-phone">{t("رقم الهاتف", "Phone number")}</Label>
          <Input
            id="track-phone"
            value={phone}
            disabled={busy}
            onChange={(event) => {
              setPhone(event.target.value);
              setResult(null);
              setOpened({ number: "", phone: "" });
            }}
            inputMode="tel"
            autoComplete="tel"
            aria-describedby="track-phone-hint"
            dir="ltr"
            maxLength={32}
            required
          />
          <p id="track-phone-hint" className="text-xs text-muted-foreground">
            {t(
              "أدخل رمز الدولة للأرقام الدولية.",
              "Include the country code for international numbers.",
            )}
          </p>
        </div>
        <Button type="submit" className="min-h-11 w-full" disabled={busy}>
          {busy ? t("جارٍ البحث…", "Looking…") : t("تتبّع الطلب", "Track order")}
        </Button>
        {result && !result.found && (
          <p role="alert" className="text-sm text-destructive">
            {result.limited
              ? t(
                  "محاولات كثيرة. حاول مرة أخرى بعد قليل.",
                  "Too many tries. Please try again in a little while.",
                )
              : t(
                  "لم نجد طلبًا بهذا الرقم وهذا الهاتف. تحقق منهما وحاول مرة أخرى.",
                  "We found no order with this number and phone. Check both and try again.",
                )}
          </p>
        )}
      </form>

      {receipt && status && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {refreshError && (
              <p role="status" className="text-sm text-muted-foreground">
                {t(
                  "تعذر تحديث الحالة الآن. تظهر آخر حالة تم تحميلها.",
                  "Could not refresh now. Showing the last loaded status.",
                )}
              </p>
            )}
            <Button variant="outline" size="touch" disabled={busy} onClick={() => void refresh()}>
              <RefreshCw className={busy ? "animate-spin" : undefined} aria-hidden />
              {busy ? t("جاري التحديث", "Refreshing") : t("تحديث الحالة", "Refresh status")}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
            <span className="text-sm text-muted-foreground">{t("الحالة", "Status")}</span>
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${status.tone}`}>
              {status.label}
            </span>
          </div>
          <OrderTimelineTracker
            status={receipt.status}
            paymentStatus={receipt.paymentStatus}
            fulfillmentStatus={receipt.fulfillmentStatus}
            fulfillmentMethod={receipt.fulfillmentMethod}
            tailored={receiptTailored(receipt)}
            makingLabel={vocabulary.being_made?.[lang]}
            isAr={isAr}
            t={t}
          />
          {chat &&
            measurementsStillOpen(receipt.status, receipt.fulfillmentStatus) &&
            !receipt.parcels?.length &&
            ["delivery", "pickup"].includes(receipt.fulfillmentMethod || "delivery") && (
              <div className="space-y-2 rounded-2xl border border-border bg-card p-4 text-sm">
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <a
                      href={storeChatLink(
                        chat,
                        t(
                          `أرغب في تعديل الطلب ${number_}`,
                          `I would like to change order ${number_}`,
                        ),
                      )!}
                    >
                      {t("طلب تعديل", "Request a change")}
                    </a>
                  </Button>
                  <Button asChild variant="outline">
                    <a
                      href={storeChatLink(
                        chat,
                        t(
                          `أرغب في إلغاء الطلب ${number_}`,
                          `I would like to cancel order ${number_}`,
                        ),
                      )!}
                    >
                      {t("طلب إلغاء", "Request cancellation")}
                    </a>
                  </Button>
                </div>
                <p className="text-muted-foreground">
                  {t(
                    "يجب أن يؤكد المتجر أي تعديل أو إلغاء.",
                    "The store must confirm any change or cancellation.",
                  )}
                </p>
              </div>
            )}
          <TrackedParcels parcels={receipt.parcels ?? []} lang={lang} />
          <OrderReceiptCard
            receipt={receipt}
            lang={lang}
            slug={brand.slug}
            reviewMeasurements={stillOpen}
            askUrl={ask?.url}
            askLabel={ask?.label}
          />
          {modules.returns !== false && (
            <TrackedReturn receipt={receipt} store={brand} opened={opened} lang={lang} />
          )}
        </div>
      )}
    </div>
  );
}
