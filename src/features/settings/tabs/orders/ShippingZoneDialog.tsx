import { useId, useState } from "react";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { CountryFlag } from "@/components/ui/country-flag";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  missingEstimate,
  toggleCountry,
  zoneProblem,
  type ZoneDraft,
  type ZoneProblem,
} from "@/features/settings/lib/shipping-zones";
import { currencyLabel } from "@/lib/currency-label";
import { COUNTRIES_DATABASE, type ShippingZone } from "@/lib/shipping";
import { cn } from "@/lib/utils";

const PROBLEMS: Record<ZoneProblem, { ar: string; en: string }> = {
  name: { ar: "اكتب اسم المنطقة", en: "Write the zone's name" },
  countries: { ar: "اختر دولة واحدة على الأقل", en: "Choose at least one country" },
  fee: {
    ar: "اكتب رسوم الشحن رقمًا، و0 للشحن المجاني",
    en: "Write the fee as a number, 0 for free",
  },
};

/** What the fee is charged for, as the zone is priced (new zones: the whole order). */
function feeLabel(zone: ShippingZone | null, currency: string, isAr: boolean) {
  const money = currencyLabel(currency, isAr ? "ar" : "en");
  if (!zone || !zone.pricing_type || zone.pricing_type === "flat") {
    return isAr ? `رسوم الشحن للطلب (${money})` : `Shipping fee per order (${money})`;
  }
  const size = Number(zone.bundle_size) || (zone.pricing_type === "bundle" ? 2 : 1);
  if (size === 1) return isAr ? `رسوم الشحن للقطعة (${money})` : `Shipping fee per item (${money})`;
  return isAr
    ? `رسوم الشحن، عدد القطع لكل رسم: ${size} (${money})`
    : `Shipping fee, items per fee: ${size} (${money})`;
}

/** A shipping zone, new or saved: its names, fee, delivery time in both languages and countries. */
export function ShippingZoneDialog({
  zone,
  start,
  home,
  currency,
  isAr,
  onClose,
  onSave,
}: {
  /** The zone being edited, or none for a new one. */
  zone: ShippingZone | null;
  start: ZoneDraft;
  home: string;
  currency: string;
  isAr: boolean;
  onClose: () => void;
  onSave: (draft: ZoneDraft) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(start);
  const [tried, setTried] = useState(false);
  const set = (patch: Partial<ZoneDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const problem = zoneProblem(draft);
  const missing = missingEstimate(draft);
  const field = (
    key: "name_ar" | "name_en" | "estimate_ar" | "estimate_en",
    label: string,
    placeholder: string,
    maxLength: number,
  ) => (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={`${id}-${key}`}>{label}</Label>
      <Input
        id={`${id}-${key}`}
        dir={key.endsWith("_ar") ? "rtl" : "ltr"}
        maxLength={maxLength}
        value={draft[key]}
        placeholder={placeholder}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </div>
  );

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      kind="form"
      size="lg"
      dirty={JSON.stringify(draft) !== JSON.stringify(start)}
      onSubmit={() => (problem ? setTried(true) : onSave(draft))}
    >
      <AppDialogHeader
        title={
          zone
            ? isAr
              ? "تعديل منطقة الشحن"
              : "Edit shipping zone"
            : isAr
              ? "منطقة شحن جديدة"
              : "New shipping zone"
        }
        description={
          isAr
            ? "بعد الانتهاء، احفظ صفحة الإعدادات ليظهر التغيير للعملاء."
            : "When you are done, save the settings page for customers to see the change."
        }
      />
      <AppDialogBody>
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {field("name_ar", isAr ? "الاسم بالعربية" : "Name in Arabic", "دول الخليج العربي", 80)}
            {field("name_en", isAr ? "الاسم بالإنجليزية" : "Name in English", "GCC Countries", 80)}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${id}-fee`}>{feeLabel(zone, currency, isAr)}</Label>
            <Input
              id={`${id}-fee`}
              inputMode="decimal"
              dir="ltr"
              className="max-w-40"
              value={draft.fee}
              onChange={(e) => set({ fee: e.target.value })}
            />
          </div>

          <div className="space-y-2">
            <div className="grid gap-3 sm:grid-cols-2">
              {field(
                "estimate_ar",
                isAr ? "مدة التوصيل بالعربية" : "Delivery time in Arabic",
                "مثال: خلال 7 أيام عمل",
                200,
              )}
              {field(
                "estimate_en",
                isAr ? "مدة التوصيل بالإنجليزية" : "Delivery time in English",
                "Example: within 7 working days",
                200,
              )}
            </div>
            {missing && (
              <p className="text-xs text-warning" role="status">
                {missing === "en"
                  ? isAr
                    ? "من يتصفح بالإنجليزية لن يرى مدة توصيل لهذه المنطقة."
                    : "Shoppers reading in English will see no delivery time for this zone."
                  : isAr
                    ? "من يتصفح بالعربية لن يرى مدة توصيل لهذه المنطقة."
                    : "Shoppers reading in Arabic will see no delivery time for this zone."}
              </p>
            )}
          </div>

          <fieldset className="m-0 min-w-0 border-0 p-0">
            <legend className="mb-2 text-sm font-medium">{isAr ? "الدول" : "Countries"}</legend>
            <div className="flex flex-wrap gap-1.5">
              {COUNTRIES_DATABASE.filter(
                (c) => c.code !== home || draft.countries.includes(c.code),
              ).map((c) => {
                const selected = draft.countries.includes(c.code);
                return (
                  <Button
                    key={c.code}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-pressed={selected}
                    onClick={() => setDraft((d) => toggleCountry(d, c.code))}
                    className={cn(
                      "gap-1.5",
                      selected &&
                        "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
                    )}
                  >
                    <CountryFlag code={c.code} className="h-2.5 w-3.5 rounded-2xs" />
                    {isAr ? c.name_ar : c.name_en}
                  </Button>
                );
              })}
            </div>
          </fieldset>
        </div>
      </AppDialogBody>
      <AppDialogFooter error={tried && problem ? PROBLEMS[problem][isAr ? "ar" : "en"] : undefined}>
        <Button type="button" variant="outline" onClick={onClose}>
          {isAr ? "إلغاء" : "Cancel"}
        </Button>
        <Button type="submit">{isAr ? "تم" : "Done"}</Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
