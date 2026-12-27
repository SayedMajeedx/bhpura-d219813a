import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { CountryFlag } from "@/components/ui/country-flag";
import { formatPrice } from "@/lib/storefront-context";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import { countryName } from "@/lib/home-country";
import { calculateShippingFee } from "@/lib/shipping";
import { cn } from "@/lib/utils";
import { DeliveryEstimateLines } from "@/features/checkout/components/DeliveryEstimateLines";
import type { useCheckoutFulfillment } from "@/features/checkout/hooks/use-checkout-fulfillment";
import type { Storefront } from "@/features/checkout/types";

type Fulfilment = ReturnType<typeof useCheckoutFulfillment>;

/**
 * Where the order goes: the store's own country, or one of its shipping zones, each with its time
 * and its fee in one row. As cards of three lines they took a third of a phone's screen before
 * the first field of the address.
 */
export function DestinationChoice({
  currency,
  home,
  homeEstimateLines,
  lang,
  pieces,
  selected,
  onSelect,
  settings,
  t,
  zones,
}: {
  currency: Storefront["currency"];
  home: string;
  homeEstimateLines: Fulfilment["homeEstimateLines"];
  lang: Storefront["lang"];
  /** How many pieces the order holds: a zone may charge by the piece. */
  pieces: number;
  selected: string;
  onSelect: (destination: string) => void;
  settings: Storefront["settings"];
  t: Storefront["t"];
  zones: Fulfilment["zones"];
}) {
  const homeFee = Number(settings.delivery_fee || 0);
  const each = (fee: number, per: string) => `${formatPrice(fee, currency, lang)} ${per}`;

  const row = (
    id: string,
    flags: readonly string[],
    name: string,
    fee: number,
    notes: ReactNode[],
  ) => {
    const active = selected === id;
    const lines = notes.filter(Boolean);
    return (
      <Button
        key={id}
        type="button"
        variant="ghost"
        aria-pressed={active}
        onClick={() => onSelect(id)}
        className={cn(
          "h-auto min-h-14 w-full justify-start gap-3 whitespace-normal rounded-xl border px-3 py-2.5 text-start font-normal",
          active ? "border-primary bg-primary/10 ring-1 ring-primary" : "border-border",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "grid size-4 shrink-0 place-items-center rounded-full border-2",
            active ? "border-primary" : "border-muted-foreground/40",
          )}
        >
          {active && <span className="size-2 rounded-full bg-primary" />}
        </span>
        <span className="flex shrink-0 -space-x-1.5 rtl:space-x-reverse">
          {flags.slice(0, 3).map((code) => (
            <CountryFlag
              key={code}
              code={code}
              className="h-4 w-6 rounded-2xs border border-background object-cover"
            />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3 text-sm font-semibold">
            <span className="min-w-0 break-words">{name}</span>
            <span className="shrink-0">
              {fee > 0 ? formatPrice(fee, currency, lang) : t("مجانًا", "Free")}
            </span>
          </span>
          {lines.map((note, index) => (
            <span key={index} className="block break-words text-xs text-muted-foreground">
              {note}
            </span>
          ))}
        </span>
      </Button>
    );
  };

  return (
    <div
      role="group"
      aria-label={t("وجهة التوصيل والشحن", "Delivery destination")}
      className="space-y-2"
    >
      {row(home, [home], countryName(home, lang === "ar" ? "ar" : "en"), homeFee, [
        settings.delivery_estimate_enabled && homeEstimateLines.length > 0 ? (
          <DeliveryEstimateLines lines={homeEstimateLines} />
        ) : null,
      ])}
      {zones.map((zone) =>
        row(
          zone.id,
          zone.countries ?? [],
          (lang === "ar" ? zone.name_ar : zone.name_en) || zone.name_ar || zone.name_en,
          calculateShippingFee(zone, pieces, homeFee),
          [
            zone.pricing_type === "per_piece"
              ? each(zone.fee, t("لكل قطعة", "per piece"))
              : zone.pricing_type === "bundle"
                ? each(
                    zone.fee,
                    lang === "ar"
                      ? `لكل ${arNounOblique(zone.bundle_size || 2, "piece")}`
                      : `per ${countOf(zone.bundle_size || 2, "piece", "en")}`,
                  )
                : null,
            lang === "ar" ? zone.estimate_ar : zone.estimate_en,
          ],
        ),
      )}
    </div>
  );
}
