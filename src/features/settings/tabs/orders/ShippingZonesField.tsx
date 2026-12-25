import { useState } from "react";
import { Banknote, CreditCard, Pencil, Plus, QrCode, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { CountryFlag } from "@/components/ui/country-flag";
import {
  blankZone,
  draftOfZone,
  storedZones,
  withZone,
  withZoneMethodToggled,
  zonePreset,
  zonesJson,
  type ZoneDraft,
  type ZonePaymentMethod,
} from "@/features/settings/lib/shipping-zones";
import { useBrandSettingsFormContext } from "@/features/settings/use-brand-settings-form";
import { homeCountryOf } from "@/lib/home-country";
import { getCountryByCode, getShippingPricingDescription, type ShippingZone } from "@/lib/shipping";
import { cn } from "@/lib/utils";
import { ShippingZoneDialog } from "./ShippingZoneDialog";

const METHODS: ReadonlyArray<{
  key: ZonePaymentMethod;
  icon: typeof Banknote;
  ar: string;
  en: string;
}> = [
  { key: "card", icon: CreditCard, ar: "بطاقة", en: "Card" },
  { key: "benefit", icon: QrCode, ar: "بنفت باي", en: "BenefitPay" },
  { key: "cod", icon: Banknote, ar: "عند الاستلام", en: "Cash on delivery" },
];

/** The places outside the store's own country it ships to, each with its fee and delivery time. */
export function ShippingZonesField({ isAr }: { isAr: boolean }) {
  const { form, setBs } = useBrandSettingsFormContext();
  const zones = storedZones(form.bs.shipping_zones);
  const home = homeCountryOf(form.bs);
  const currency = form.bs.currency || "BHD";
  const [open, setOpen] = useState<{ zone: ShippingZone | null; start: ZoneDraft } | null>(null);
  const write = (next: ShippingZone[]) => setBs({ shipping_zones: zonesJson(next) });
  const nameOf = (zone: ShippingZone) => (isAr ? zone.name_ar : zone.name_en) || zone.name_en;

  const remove = async (zone: ShippingZone) => {
    const sure = await confirmDialog({
      title: isAr ? `حذف منطقة «${nameOf(zone)}»؟` : `Delete the zone "${nameOf(zone)}"?`,
      description: isAr
        ? "تُحذف رسومها ومدة توصيلها وطرق دفعها بعد حفظ الصفحة."
        : "Its fee, delivery time and payment methods go once you save the page.",
      destructive: true,
    });
    if (sure) write(zones.filter((z) => z.id !== zone.id));
  };

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-xs font-semibold text-foreground">
            {isAr ? "مناطق الشحن الإقليمية والدولية" : "Regional & International Shipping Zones"}
          </h4>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "أضف مناطق مخصصة لدول الخليج والدول العربية والعالمية."
              : "Set custom rates for GCC and global destinations."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["gcc", "arab"] as const).map((kind) => (
            <Button
              key={kind}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOpen({ zone: null, start: zonePreset(kind, home) })}
            >
              <Sparkles className="size-3 text-primary" aria-hidden />
              {kind === "gcc"
                ? isAr
                  ? "+ دول الخليج"
                  : "+ GCC"
                : isAr
                  ? "+ الدول العربية"
                  : "+ Arab"}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            onClick={() => setOpen({ zone: null, start: blankZone() })}
          >
            <Plus className="size-3.5" aria-hidden />
            {isAr ? "إضافة منطقة" : "Add Zone"}
          </Button>
        </div>
      </div>

      {zones.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">
          {isAr
            ? "لم يتم إنشاء مناطق شحن إضافية بعد. اضغط '+ دول الخليج' أو 'إضافة منطقة' للبدء."
            : "No custom shipping zones created yet. Use presets or click 'Add Zone'."}
        </p>
      ) : (
        <div className="space-y-3">
          {zones.map((zone) => (
            <div
              key={zone.id}
              className="space-y-3 rounded-xl border border-border bg-background p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h5 className="break-words text-sm font-semibold text-foreground">
                    {nameOf(zone)}
                  </h5>
                  <p className="text-xs text-muted-foreground">
                    {getShippingPricingDescription(zone, currency, isAr ? "ar" : "en")}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label={isAr ? `تعديل ${nameOf(zone)}` : `Edit ${nameOf(zone)}`}
                    onClick={() => setOpen({ zone, start: draftOfZone(zone) })}
                  >
                    <Pencil className="size-3.5" aria-hidden />
                    {isAr ? "تعديل" : "Edit"}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:bg-destructive/10"
                    aria-label={isAr ? `حذف ${nameOf(zone)}` : `Delete ${nameOf(zone)}`}
                    onClick={() => void remove(zone)}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </div>
              </div>

              <dl className="grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
                <Estimate
                  label={isAr ? "مدة التوصيل بالعربية" : "Delivery time in Arabic"}
                  text={zone.estimate_ar}
                  none={isAr ? "غير مكتوبة" : "Not written"}
                />
                <Estimate
                  label={isAr ? "مدة التوصيل بالإنجليزية" : "Delivery time in English"}
                  text={zone.estimate_en}
                  none={isAr ? "غير مكتوبة" : "Not written"}
                />
              </dl>

              <div className="flex flex-wrap gap-1">
                {(zone.countries ?? []).map((code) => {
                  const country = getCountryByCode(code);
                  return (
                    <span
                      key={code}
                      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground"
                    >
                      <CountryFlag code={code} className="h-3 w-4 rounded-2xs" />
                      {(isAr ? country?.name_ar : country?.name_en) || code}
                    </span>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
                <span className="font-medium text-muted-foreground">
                  {isAr ? "طرق الدفع المسموحة:" : "Payment methods:"}
                </span>
                {METHODS.map(({ key, icon: Icon, ar, en }) => {
                  const on = zone.allowed_payment_methods?.includes(key) ?? false;
                  return (
                    <Button
                      key={key}
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-pressed={on}
                      onClick={() => write(withZoneMethodToggled(zones, zone.id, key))}
                      className={cn(
                        on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground",
                      )}
                    >
                      <Icon className="size-3" aria-hidden />
                      {isAr ? ar : en}
                    </Button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {open && (
        <ShippingZoneDialog
          zone={open.zone}
          start={open.start}
          home={home}
          currency={currency}
          isAr={isAr}
          onClose={() => setOpen(null)}
          onSave={(draft) => {
            write(
              withZone(
                zones,
                draft,
                open.zone ? { edit: open.zone.id } : { add: crypto.randomUUID() },
              ),
            );
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}

function Estimate({ label, text, none }: { label: string; text?: string; none: string }) {
  const written = text?.trim();
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        dir={written ? "auto" : undefined}
        className={cn("break-words text-page-start", written ? "font-medium" : "italic")}
      >
        {written || none}
      </dd>
    </div>
  );
}
