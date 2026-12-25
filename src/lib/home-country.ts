import { COUNTRIES_DATABASE, getCountryByCode } from "@/lib/shipping";

/**
 * The store's own country (`business_settings.store_country`, Bahrain until the store says
 * otherwise): what counts as local delivery, whose address the checkout asks for, and the code of
 * a phone typed with none. "Local" was written as Bahrain in some twenty places, so a store in
 * Riyadh offered "delivery within Bahrain" and asked for a block and a road. The database reads
 * the same column (`store_home_country`, migration 20270109100000).
 */
export const DEFAULT_HOME_COUNTRY = "BH";

type WithCountry = { store_country?: string | null } | null | undefined;

export function homeCountryOf(settings: WithCountry): string {
  const code = settings?.store_country?.trim().toUpperCase();
  return code && /^[A-Z]{2}$/.test(code) ? code : DEFAULT_HOME_COUNTRY;
}

/** Countries a store may say it is in, the Gulf's first. */
export const HOME_COUNTRY_CHOICES = COUNTRIES_DATABASE;

/** The names people use, where the list keeps the formal one ("مملكة البحرين"). */
const EVERYDAY_AR: Record<string, string> = {
  BH: "البحرين",
  SA: "السعودية",
  AE: "الإمارات",
  KW: "الكويت",
  QA: "قطر",
  OM: "عُمان",
  EG: "مصر",
  JO: "الأردن",
  MA: "المغرب",
};

/** A country as people say it, in the reader's language; its code when it is not a known one. */
export function countryName(code: string, lang: "ar" | "en"): string {
  const upper = code.trim().toUpperCase();
  const known = getCountryByCode(upper);
  if (lang === "ar") return EVERYDAY_AR[upper] ?? known?.name_ar ?? upper;
  return known?.name_en ?? upper;
}

/**
 * How an address is written there. `block`: area, block, road and house, as Bahrain and Kuwait
 * write one. `street`: city, district, street and an optional postal code, everywhere else. Both
 * are kept in the same columns, as an order abroad already was.
 */
export function addressShape(country: string): "block" | "street" {
  return country === "BH" || country === "KW" ? "block" : "street";
}

/** The areas are listed only for Bahrain; elsewhere the area is typed. */
export const hasAreaList = (country: string) => country === "BH";
