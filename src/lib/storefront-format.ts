import { cachedNumberFormat, westernNumeralLocale } from "@/lib/intl-cache";
import type { StoreLang } from "@/lib/storefront-context";

export function formatPrice(amount: number, currency: string, lang: StoreLang = "ar") {
  const normalizedCurrency = (currency || "").toUpperCase();
  const isThreeDecimals = ["BHD", "KWD", "OMR", "IQD", "LYD"].includes(normalizedCurrency);
  const fractionDigits = isThreeDecimals ? 3 : 2;
  const n = cachedNumberFormat(westernNumeralLocale(lang === "ar" ? "ar-BH-u-nu-latn" : "en-BH"), {
    style: "currency",
    currency: normalizedCurrency,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  try {
    return n.format(amount);
  } catch {
    return `${amount.toFixed(fractionDigits)} ${normalizedCurrency}`;
  }
}

/** Pick a readable foreground (#000 or #fff) for a given hex background. */
export function readableOn(hex: string | null | undefined, fallback = "#111111"): string {
  if (!hex) return fallback;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  const int = parseInt(m[1], 16);
  const r = (int >> 16) & 0xff;
  const g = (int >> 8) & 0xff;
  const b = int & 0xff;
  // Relative luminance approximation
  const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return l > 0.6 ? "#111111" : "#ffffff";
}
