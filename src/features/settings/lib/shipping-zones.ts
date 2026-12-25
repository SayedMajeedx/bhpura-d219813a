import type { Json } from "@/integrations/supabase/types";
import { toWesternDigits } from "@/lib/format";
import { ARAB_CODES, GCC_CODES, getCountryByCode, type ShippingZone } from "@/lib/shipping";

/**
 * A shipping zone as the merchant writes it in Orders → Fulfillment. Its name and its delivery
 * time are always written in both languages side by side: the form once showed the time in the
 * reader's language only and a quick start filled the other one in unseen, so a store told its
 * Arabic shoppers 7 to 14 days and its English ones "3 - 5 business days", with no way to edit it.
 */

export type ZoneDraft = {
  name_ar: string;
  name_en: string;
  countries: string[];
  fee: string;
  estimate_ar: string;
  estimate_en: string;
};

export const blankZone = (): ZoneDraft => ({
  name_ar: "",
  name_en: "",
  countries: [],
  fee: "",
  estimate_ar: "",
  estimate_en: "",
});

/** The quick starts: names, countries and a fee to change. Never a delivery time. */
export function zonePreset(kind: "gcc" | "arab", home: string): ZoneDraft {
  const gcc = kind === "gcc";
  return {
    ...blankZone(),
    name_ar: gcc ? "دول الخليج العربي" : "الدول العربية",
    name_en: gcc ? "GCC Countries" : "Arab Countries",
    countries: (gcc ? GCC_CODES : ARAB_CODES).filter((code) => code !== home),
    fee: gcc ? "5" : "7",
  };
}

/** The stored zones: what is not a list reads as none. */
export function storedZones(value: unknown): ShippingZone[] {
  return Array.isArray(value) ? (value as ShippingZone[]) : [];
}

export function draftOfZone(zone: ShippingZone): ZoneDraft {
  return {
    name_ar: zone.name_ar ?? "",
    name_en: zone.name_en ?? "",
    countries: zone.countries ?? [],
    fee: String(zone.fee ?? ""),
    estimate_ar: zone.estimate_ar ?? "",
    estimate_en: zone.estimate_en ?? "",
  };
}

/** Adds or takes out a country; a zone with no name yet takes its first country's. */
export function toggleCountry(draft: ZoneDraft, code: string): ZoneDraft {
  if (draft.countries.includes(code)) {
    return { ...draft, countries: draft.countries.filter((c) => c !== code) };
  }
  const country = draft.countries.length === 0 ? getCountryByCode(code) : undefined;
  return {
    ...draft,
    countries: [...draft.countries, code],
    name_ar: draft.name_ar.trim() ? draft.name_ar : (country?.name_ar ?? draft.name_ar),
    name_en: draft.name_en.trim() ? draft.name_en : (country?.name_en ?? draft.name_en),
  };
}

/** A fee as typed, Arabic digits read too: from 0 (free) to 10,000, else null. */
export function feeFromText(text: string): number | null {
  const cleaned = toWesternDigits(text).replace("٫", ".").trim();
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const fee = Math.round(Number(cleaned) * 1000) / 1000;
  return fee <= 10000 ? fee : null;
}

export type ZoneProblem = "name" | "countries" | "fee";

export function zoneProblem(draft: ZoneDraft): ZoneProblem | null {
  if (!draft.name_ar.trim() && !draft.name_en.trim()) return "name";
  if (draft.countries.length === 0) return "countries";
  return feeFromText(draft.fee) === null ? "fee" : null;
}

/** The language a zone's delivery time is missing in while the other has one: its shoppers see none. */
export function missingEstimate(
  zone: Pick<ZoneDraft, "estimate_ar" | "estimate_en"> | ShippingZone,
): "ar" | "en" | null {
  const ar = Boolean(zone.estimate_ar?.trim());
  const en = Boolean(zone.estimate_en?.trim());
  if (ar === en) return null;
  return ar ? "en" : "ar";
}

/**
 * The zones with this one saved: the zone it edits, in its place, keeping its id, how it is priced
 * and its payment methods; or a new one at the end. A blank name takes the other language's.
 */
export function withZone(
  zones: readonly ShippingZone[],
  draft: ZoneDraft,
  target: { edit: string } | { add: string },
): ShippingZone[] {
  const written = {
    name_ar: draft.name_ar.trim() || draft.name_en.trim(),
    name_en: draft.name_en.trim() || draft.name_ar.trim(),
    countries: draft.countries,
    fee: feeFromText(draft.fee) ?? 0,
    estimate_ar: draft.estimate_ar.trim() || undefined,
    estimate_en: draft.estimate_en.trim() || undefined,
  };
  if ("edit" in target) {
    return zones.map((zone) => (zone.id === target.edit ? { ...zone, ...written } : zone));
  }
  return [
    ...zones,
    {
      id: target.add,
      ...written,
      pricing_type: "flat",
      allowed_payment_methods: ["card", "benefit"],
    },
  ];
}

export type ZonePaymentMethod = "cod" | "card" | "benefit";

export function withZoneMethodToggled(
  zones: readonly ShippingZone[],
  zoneId: string,
  method: ZonePaymentMethod,
): ShippingZone[] {
  return zones.map((zone) => {
    if (zone.id !== zoneId) return zone;
    const current: ZonePaymentMethod[] = Array.isArray(zone.allowed_payment_methods)
      ? zone.allowed_payment_methods
      : ["card", "benefit"];
    return {
      ...zone,
      allowed_payment_methods: current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method],
    };
  });
}

/** As the settings row stores them. */
export const zonesJson = (zones: readonly ShippingZone[]): Json =>
  zones.map((zone) => ({ ...zone }));
