import { countryName, homeCountryOf } from "@/lib/home-country";
import { useI18n } from "@/lib/i18n";
import { useBrandSettingsFormContext } from "@/features/settings/use-brand-settings-form";
import { AdvancedOnly } from "@/features/settings/FieldVisibility";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { CountryFlag } from "@/components/ui/country-flag";
import { Sparkles, Truck } from "lucide-react";
import { DeliveryShopperPreview } from "@/features/settings/tabs/orders/DeliveryShopperPreview";
import { DeliveryScheduleCard } from "@/features/settings/tabs/orders/DeliveryScheduleCard";
import { OpeningHoursCard } from "@/features/settings/tabs/orders/OpeningHoursCard";
import { AlterationsSettingCard } from "@/features/settings/tabs/orders/AlterationsSettingCard";
import { GiftOrdersSettingCard } from "@/features/settings/tabs/orders/GiftOrdersSettingCard";
import { ShippingZonesField } from "@/features/settings/tabs/orders/ShippingZonesField";
import { HomeCountryField } from "@/features/settings/tabs/orders/HomeCountryField";
import { MadeToOrderEstimateField } from "@/features/settings/tabs/orders/MadeToOrderEstimateField";
import type { DeliveryInfoSettings } from "@/lib/delivery-info";

/** `madeToOrder`: the store makes pieces to order, so its making time sits beside the ready one. */
export function FulfillmentGroup({ madeToOrder = false }: { madeToOrder?: boolean }) {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const { form, setBs } = useBrandSettingsFormContext();
  const bs = form.bs;
  const home = homeCountryOf(bs);

  return (
    <div className="space-y-6">
      {/* 1. Fulfillment Methods */}
      <div className="rounded-xl border border-border p-5 bg-card shadow-sm space-y-5">
        <div>
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Truck className="size-4 text-primary" />
            <span>{isAr ? "خيارات التوصيل والاستلام" : "Fulfillment & Delivery"}</span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {isAr
              ? "تحكم في خيارات الشحن للعنوان أو الاستلام من المتجر أو المنتجات الرقمية."
              : "Enable home delivery, in-store pickup, and digital product fulfillment."}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="flex items-center justify-between rounded-xl border border-border p-3.5 bg-background">
            <div>
              <p className="text-xs font-semibold">{isAr ? "التوصيل للعنوان" : "Home Delivery"}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isAr ? "شحن للمنزل" : "Standard shipping"}
              </p>
            </div>
            <Switch
              checked={bs.delivery_enabled ?? true}
              onCheckedChange={(v) => setBs({ delivery_enabled: v })}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border p-3.5 bg-background">
            <div>
              <p className="text-xs font-semibold">{isAr ? "الاستلام من الفرع" : "Store Pickup"}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isAr ? "استلام ذاتي" : "In-store pickup"}
              </p>
            </div>
            <Switch
              checked={bs.pickup_enabled ?? true}
              onCheckedChange={(v) => setBs({ pickup_enabled: v })}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border p-3.5 bg-background">
            <div>
              <p className="text-xs font-semibold">
                {isAr ? "التسليم الرقمي" : "Digital Delivery"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {isAr ? "واتساب/إيميل" : "Electronic"}
              </p>
            </div>
            <Switch
              checked={bs.digital_delivery_enabled ?? false}
              onCheckedChange={(v) => setBs({ digital_delivery_enabled: v })}
            />
          </div>
        </div>

        {/* Delivery inside the store's own country */}
        {bs.delivery_enabled && (
          <div className="rounded-xl border-2 border-primary/20 bg-primary/5 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/10 pb-3">
              <div className="flex items-center gap-2.5">
                <CountryFlag
                  code={home}
                  className="w-8 h-5 rounded-xs object-cover border border-border shadow-xs shrink-0"
                />
                <div>
                  <h4 className="text-xs font-semibold text-foreground">
                    {isAr
                      ? `التوصيل داخل ${countryName(home, "ar")}`
                      : `Delivery within ${countryName(home, "en")}`}
                  </h4>
                  <p className="text-xs text-muted-foreground">
                    {isAr ? "بلد المتجر، والوجهة التلقائية" : "The store's country, chosen first"}
                  </p>
                </div>
              </div>
              <HomeCountryField
                home={home}
                isAr={isAr}
                onChange={(v) => setBs({ store_country: v })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {isAr
                    ? `سعر التوصيل داخل ${countryName(home, "ar")}`
                    : `Delivery fee within ${countryName(home, "en")}`}
                </Label>
                <Input
                  type="number"
                  step="0.1"
                  min="0"
                  className="text-xs h-9 font-mono"
                  value={bs.delivery_fee ?? 0}
                  onChange={(e) =>
                    setBs({ delivery_fee: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {madeToOrder
                    ? isAr
                      ? "وقت التوصيل للقطع الجاهزة"
                      : "Delivery time for ready pieces"
                    : isAr
                      ? "وقت التوصيل التقديري"
                      : "Estimated Delivery Window"}
                </Label>
                <Input
                  className="text-xs h-9"
                  value={isAr ? (bs.delivery_estimate_ar ?? "") : (bs.delivery_estimate_en ?? "")}
                  placeholder={isAr ? "خلال 24 - 48 ساعة" : "24 - 48 hours"}
                  onChange={(e) => {
                    if (isAr) setBs({ delivery_estimate_ar: e.target.value || null });
                    else setBs({ delivery_estimate_en: e.target.value || null });
                  }}
                />
              </div>

              {madeToOrder && <MadeToOrderEstimateField lang={isAr ? "ar" : "en"} />}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {isAr
                    ? "كلامك عن الشحن والاسترجاع، يظهر تحت البيانات في صفحة المنتج (عربي)"
                    : "Your own words on shipping & returns, shown under the facts on a product page (Arabic)"}
                </Label>
                <Textarea
                  dir="rtl"
                  rows={3}
                  className="text-xs"
                  value={bs.shipping_returns_ar ?? ""}
                  placeholder="توصيل خلال 24-48 ساعة. الاستبدال خلال 7 أيام بحالته الأصلية."
                  onChange={(e) => setBs({ shipping_returns_ar: e.target.value || null })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium">
                  {isAr
                    ? "كلامك عن الشحن والاسترجاع، يظهر تحت البيانات في صفحة المنتج (إنجليزي)"
                    : "Your own words on shipping & returns, shown under the facts on a product page (English)"}
                </Label>
                <Textarea
                  dir="ltr"
                  rows={3}
                  className="text-xs"
                  value={bs.shipping_returns_en ?? ""}
                  placeholder="Delivery within 24-48h. Exchanges within 7 days in original condition."
                  onChange={(e) => setBs({ shipping_returns_en: e.target.value || null })}
                />
              </div>
            </div>
            <DeliveryShopperPreview
              brandId={form.brandId}
              settings={bs as DeliveryInfoSettings}
              pages={bs.pages}
              isAr={isAr}
            />
          </div>
        )}

        {/* 2. Custom Shipping Zones (GCC, Arab, International) */}
        {bs.delivery_enabled && <ShippingZonesField isAr={isAr} />}

        {/* 3. Advanced Delivery Estimate Settings */}
        <AdvancedOnly
          fieldKey="delivery_estimate_enabled"
          reason={
            isAr
              ? "تخصيص عبارات وتفعيل تنبيه مدة التوصيل"
              : "Toggle and tune delivery estimate messaging"
          }
        >
          <div className="rounded-xl border border-border p-4 bg-muted/5 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" />
              <h4 className="text-xs font-semibold">
                {isAr ? "إعدادات مدة التوصيل المتقدمة" : "Advanced Delivery Estimate Timing"}
              </h4>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-3.5 bg-background">
              <div>
                <Label className="cursor-pointer text-xs font-medium">
                  {isAr
                    ? "إظهار مدة التوصيل التقديرية في المتجر"
                    : "Display Delivery Estimate on Storefront"}
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {isAr
                    ? "عرض المدة في صفحات المنتجات والدفع"
                    : "Show timing on product & checkout pages"}
                </p>
              </div>
              <Switch
                checked={bs.delivery_estimate_enabled ?? true}
                onCheckedChange={(checked) => setBs({ delivery_estimate_enabled: checked })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div dir="rtl">
                <Label className="text-xs font-medium">
                  {isAr ? "عبارة التوصيل للقطع الجاهزة (عربي)" : "Ready Pieces Estimate (Arabic)"}
                </Label>
                <Input
                  className="mt-1.5 text-end text-xs h-9"
                  value={bs.delivery_estimate_ar ?? ""}
                  placeholder={isAr ? "التوصيل المتوقع خلال 24 - 48 ساعة" : "24-48 hours"}
                  onChange={(e) => setBs({ delivery_estimate_ar: e.target.value || null })}
                />
              </div>

              <div dir="ltr">
                <Label className="text-xs font-medium">
                  {isAr
                    ? "عبارة التوصيل للقطع الجاهزة (إنجليزي)"
                    : "Ready Pieces Estimate (English)"}
                </Label>
                <Input
                  className="mt-1.5 text-start text-xs h-9"
                  value={bs.delivery_estimate_en ?? ""}
                  placeholder="Estimated delivery within 24 - 48 hours"
                  onChange={(e) => setBs({ delivery_estimate_en: e.target.value || null })}
                />
              </div>

              <div dir="rtl">
                <Label className="text-xs font-medium">
                  {isAr ? "عبارة التوصيل للتفصيل (عربي)" : "Made-to-order Estimate (Arabic)"}
                </Label>
                <Input
                  className="mt-1.5 text-end text-xs h-9"
                  value={bs.delivery_estimate_tailored_ar ?? ""}
                  placeholder={isAr ? "التفصيل والتوصيل خلال 7 - 10 أيام" : "7-10 days"}
                  onChange={(e) => setBs({ delivery_estimate_tailored_ar: e.target.value || null })}
                />
              </div>

              <div dir="ltr">
                <Label className="text-xs font-medium">
                  {isAr ? "عبارة التوصيل للتفصيل (إنجليزي)" : "Made-to-order Estimate (English)"}
                </Label>
                <Input
                  className="mt-1.5 text-start text-xs h-9"
                  value={bs.delivery_estimate_tailored_en ?? ""}
                  placeholder="Made to order and delivered within 7 - 10 days"
                  onChange={(e) => setBs({ delivery_estimate_tailored_en: e.target.value || null })}
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? "اتركهما فارغتين إن كانت مدة التفصيل مثل الجاهز. تظهر عبارة التفصيل في صفحة المنتج للقطع التي تُفصَّل، وفي الدفع عند وجودها في السلة، وتظهر العبارتان معاً إن اجتمع النوعان."
                : "Leave both empty if tailored pieces take no longer. The made-to-order text shows on a piece that is tailored and at checkout when one is in the cart, and both show when a cart holds both kinds."}
            </p>
          </div>
        </AdvancedOnly>

        {/* The day and time a shopper picks at checkout */}
        {(bs.delivery_enabled || bs.pickup_enabled) && <DeliveryScheduleCard />}
        <OpeningHoursCard />
        <AlterationsSettingCard lang={isAr ? "ar" : "en"} />
        <GiftOrdersSettingCard lang={isAr ? "ar" : "en"} />
      </div>
    </div>
  );
}
