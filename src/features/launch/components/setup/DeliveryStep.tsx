import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Store, Truck } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AppDialogBody } from "@/components/ui/app-dialog";
import { invalidateBusinessSettings, saveBusinessSettings } from "@/lib/data/business-settings";
import { currencyLabel } from "@/lib/currency-label";
import { friendlyError } from "@/lib/friendly-error";
import { SetupFooter } from "./SetupFooter";

/**
 * Screen four: how an order reaches the customer. Delivery with its fee and how long it takes,
 * and pickup; zones, a delivery schedule and the rest stay in Settings → Delivery & Pickup.
 */
export function DeliveryStep({
  brandId,
  lang,
  currency,
  settings,
  onBack,
  onDone,
  onSkip,
}: {
  brandId: string;
  lang: "ar" | "en";
  currency: string;
  settings: {
    delivery_enabled?: boolean | null;
    delivery_fee?: number | string | null;
    pickup_enabled?: boolean | null;
    delivery_estimate_ar?: string | null;
    delivery_estimate_en?: string | null;
  } | null;
  onBack: () => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  const ar = lang === "ar";
  const qc = useQueryClient();
  const [delivery, setDelivery] = useState(settings?.delivery_enabled ?? true);
  const [fee, setFee] = useState(
    settings?.delivery_fee === null || settings?.delivery_fee === undefined
      ? ""
      : String(settings.delivery_fee),
  );
  const [estimate, setEstimate] = useState(
    (ar ? settings?.delivery_estimate_ar : settings?.delivery_estimate_en) ?? "",
  );
  const [pickup, setPickup] = useState(Boolean(settings?.pickup_enabled));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const feeNumber = Number(fee);
  const problem =
    !delivery && !pickup
      ? ar
        ? "اختر التوصيل أو الاستلام."
        : "Choose delivery, pickup or both."
      : delivery && (fee.trim() === "" || !Number.isFinite(feeNumber) || feeNumber < 0)
        ? ar
          ? "اكتب رسوم التوصيل (0 للتوصيل المجاني)."
          : "Write the delivery fee (0 for free delivery)."
        : null;

  const save = async () => {
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveBusinessSettings(brandId, {
        delivery_enabled: delivery,
        pickup_enabled: pickup,
        ...(delivery ? { delivery_fee: feeNumber } : {}),
        // Written in the language it was typed in; the other stays as the store left it.
        ...(delivery && estimate.trim()
          ? {
              delivery_estimate_enabled: true,
              ...(ar
                ? { delivery_estimate_ar: estimate.trim() }
                : { delivery_estimate_en: estimate.trim() }),
            }
          : {}),
      });
      await invalidateBusinessSettings(qc, brandId);
      onDone();
    } catch (e) {
      setError(friendlyError(e, { lang, fallback: ar ? "تعذر الحفظ" : "Could not save" }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppDialogBody>
        <div className="space-y-3 rounded-xl border border-border p-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Truck className="h-5 w-5 shrink-0 text-primary" aria-hidden />
              <Label htmlFor="setup-delivery" className="text-sm font-semibold">
                {ar ? "توصيل للعميل" : "Delivery to the customer"}
              </Label>
            </div>
            <Switch id="setup-delivery" checked={delivery} onCheckedChange={setDelivery} />
          </div>
          {delivery && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="setup-delivery-fee" className="text-xs font-semibold">
                  {ar
                    ? `رسوم التوصيل (${currencyLabel(currency, "ar")})`
                    : `Delivery fee (${currencyLabel(currency, "en")})`}
                </Label>
                <Input
                  id="setup-delivery-fee"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.001"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="setup-delivery-time" className="text-xs font-semibold">
                  {ar ? "مدة التوصيل (اختياري)" : "How long it takes (optional)"}
                </Label>
                <Input
                  id="setup-delivery-time"
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                  placeholder={ar ? "مثال: خلال يومين" : "For example: within 2 days"}
                />
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3.5">
          <div className="flex items-center gap-3">
            <Store className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div>
              <Label htmlFor="setup-pickup" className="text-sm font-semibold">
                {ar ? "استلام من المحل" : "Pickup from your shop"}
              </Label>
              <p className="text-xs text-muted-foreground">
                {ar ? "العنوان والفروع من الإعدادات" : "Its address and branches are in Settings"}
              </p>
            </div>
          </div>
          <Switch id="setup-pickup" checked={pickup} onCheckedChange={setPickup} />
        </div>
        <p className="text-xs text-muted-foreground">
          {ar
            ? "المناطق ورسومها وأوقات التوصيل في الإعدادات ← التوصيل والاستلام."
            : "Zones, their fees and delivery times are in Settings → Delivery & Pickup."}
        </p>
      </AppDialogBody>
      <SetupFooter
        lang={lang}
        onBack={onBack}
        onSkip={onSkip}
        primary={ar ? "احفظ وتابع" : "Save and continue"}
        onPrimary={() => void save()}
        busy={saving}
        error={error}
      />
    </>
  );
}
