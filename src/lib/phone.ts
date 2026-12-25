/**
 * A phone number, read one way everywhere. A shopper writes the same number as "3995 5508",
 * "+973 39955508", "00973…" or in Arabic digits, and each spelling was kept as it was typed, so
 * one person became two customers and a Saudi number was sent to WhatsApp with Bahrain's code in
 * front of it. `phoneDigits` gives the one form kept and compared: digits with the country's
 * code. The database holds the same rule (`canonical_phone`, migration 20270109100000), run
 * against this one by `tests/customer-identity-migration.test.ts`.
 */

export type PhoneCountry = {
  /** ISO code, as in `shipping.ts`. */
  iso: string;
  dial: string;
  /** Digits after the country's code. */
  lengths: readonly number[];
  /** What a mobile starts with; empty when a number may start any way. */
  mobile?: readonly string[];
};

/** The Gulf first (their local numbers are told apart by length), then where stores ship. */
export const PHONE_COUNTRIES: readonly PhoneCountry[] = [
  { iso: "BH", dial: "973", lengths: [8] },
  { iso: "SA", dial: "966", lengths: [9], mobile: ["5"] },
  { iso: "AE", dial: "971", lengths: [9, 8], mobile: ["5"] },
  { iso: "KW", dial: "965", lengths: [8] },
  { iso: "QA", dial: "974", lengths: [8] },
  { iso: "OM", dial: "968", lengths: [8] },
  { iso: "EG", dial: "20", lengths: [10, 9] },
  { iso: "JO", dial: "962", lengths: [9, 8] },
  { iso: "LB", dial: "961", lengths: [8, 7] },
  { iso: "IQ", dial: "964", lengths: [10, 9] },
  { iso: "MA", dial: "212", lengths: [9] },
  { iso: "TN", dial: "216", lengths: [8] },
  { iso: "DZ", dial: "213", lengths: [9, 8] },
  { iso: "TR", dial: "90", lengths: [10] },
  { iso: "GB", dial: "44", lengths: [10, 9] },
  { iso: "US", dial: "1", lengths: [10] },
  { iso: "FR", dial: "33", lengths: [9] },
  { iso: "DE", dial: "49", lengths: [11, 10, 9, 8, 7] },
  { iso: "IT", dial: "39", lengths: [10, 9, 11] },
  { iso: "ES", dial: "34", lengths: [9] },
  { iso: "NL", dial: "31", lengths: [9] },
  { iso: "CH", dial: "41", lengths: [9] },
  { iso: "IN", dial: "91", lengths: [10] },
  { iso: "PK", dial: "92", lengths: [10, 9] },
  { iso: "AU", dial: "61", lengths: [9] },
];

export const DEFAULT_PHONE_COUNTRY = "BH";

export function phoneCountry(iso: string | null | undefined): PhoneCountry {
  return PHONE_COUNTRIES.find((country) => country.iso === iso) ?? PHONE_COUNTRIES[0];
}

const EASTERN_DIGITS = /[٠-٩۰-۹]/g;

/** Digits only, Western, with an international "00" or "+" read as "the code is written". */
function written(value: string): { digits: string; international: boolean } {
  const western = value.replace(EASTERN_DIGITS, (d) => String(d.charCodeAt(0) % 16)).trim();
  const digits = western.replace(/\D/g, "");
  if (western.startsWith("+")) return { digits, international: true };
  if (digits.startsWith("00")) return { digits: digits.slice(2), international: true };
  return { digits, international: false };
}

/** The country whose code a full number carries, when what follows has that country's length. */
export function countryOfDigits(digits: string): PhoneCountry | null {
  return (
    PHONE_COUNTRIES.find(
      (country) =>
        digits.startsWith(country.dial) &&
        country.lengths.includes(digits.length - country.dial.length),
    ) ?? null
  );
}

/** "+966 0512345678": the zero people dial at home does not follow a country's code (Italy aside). */
function withoutTrunkZero(digits: string): string {
  const country = PHONE_COUNTRIES.find((c) => c.iso !== "IT" && digits.startsWith(`${c.dial}0`));
  if (!country) return digits;
  const local = digits.slice(country.dial.length + 1);
  return country.lengths.includes(local.length) ? `${country.dial}${local}` : digits;
}

/**
 * The number as it is kept and compared: digits with the country's code, no plus. A local number
 * takes the store's own country (`home`), except a nine-digit one starting with 5 in a country
 * whose numbers have eight digits: that is a Saudi mobile. A number that already carries a code
 * keeps it, and one this cannot place keeps its digits.
 */
export function phoneDigits(
  value: string | null | undefined,
  home: string | null | undefined = DEFAULT_PHONE_COUNTRY,
): string {
  if (!value) return "";
  const { digits, international } = written(value);
  if (!digits) return "";
  if (international) return withoutTrunkZero(digits);
  const own = phoneCountry(home);
  const local = digits.replace(/^0+/, "");
  if (own.lengths.includes(local.length)) {
    // "97339955508" is not eleven local digits: a full Gulf number wins over a long local one.
    const full = countryOfDigits(local);
    return full && local.length > 10 ? local : `${own.dial}${local}`;
  }
  if (local.length === 9 && local.startsWith("5")) return `966${local}`;
  if (local.length === 8) return `${own.lengths.includes(8) ? own.dial : "973"}${local}`;
  return withoutTrunkZero(local);
}

/** Whether two numbers are the same person's phone, however each was typed. */
export function samePhone(
  a: string | null | undefined,
  b: string | null | undefined,
  home?: string | null,
): boolean {
  const left = phoneDigits(a, home);
  return left.length >= 7 && left === phoneDigits(b, home);
}

export type PhoneProblem = "missing" | "short" | "long" | "mobile";

/** What is wrong with a number typed for a country, or null: its digits after the code. */
export function phoneProblem(
  value: string | null | undefined,
  home?: string | null,
): PhoneProblem | null {
  const digits = phoneDigits(value, home);
  if (!digits) return "missing";
  const country = PHONE_COUNTRIES.filter((c) => digits.startsWith(c.dial)).sort(
    (a, b) => b.dial.length - a.dial.length,
  )[0];
  if (!country) return digits.length < 8 ? "short" : digits.length > 15 ? "long" : null;
  const local = digits.slice(country.dial.length);
  if (local.length < Math.min(...country.lengths)) return "short";
  if (local.length > Math.max(...country.lengths)) return "long";
  if (country.mobile && local.length === 9 && !country.mobile.some((m) => local.startsWith(m))) {
    return "mobile";
  }
  return null;
}

const PROBLEM_WORDS: Record<PhoneProblem, { ar: string; en: string }> = {
  missing: { ar: "اكتب رقم الهاتف", en: "Enter a phone number" },
  short: { ar: "رقم الهاتف ناقص", en: "This phone number is too short" },
  long: { ar: "رقم الهاتف أطول من المعتاد", en: "This phone number is too long" },
  mobile: { ar: "رقم الجوال يبدأ بـ 5", en: "A mobile number starts with 5" },
};

export const phoneProblemText = (problem: PhoneProblem, lang: "ar" | "en") =>
  PROBLEM_WORDS[problem][lang];

/**
 * A number as a field shows it while it is typed: the country chosen and the digits after its
 * code. A number that carries a code shows its own country, a local one the store's.
 */
export function phoneField(
  value: string | null | undefined,
  home?: string | null,
): { iso: string; local: string } {
  const own = phoneCountry(home);
  if (!value?.trim()) return { iso: own.iso, local: "" };
  const { digits, international } = written(value);
  const byCode = (text: string) =>
    PHONE_COUNTRIES.filter((c) => text.startsWith(c.dial)).sort(
      (a, b) => b.dial.length - a.dial.length,
    )[0];
  if (international) {
    const country = byCode(digits);
    return country
      ? { iso: country.iso, local: digits.slice(country.dial.length) }
      : { iso: own.iso, local: digits };
  }
  const full = phoneDigits(value, home);
  const country = countryOfDigits(full);
  return country
    ? { iso: country.iso, local: full.slice(country.dial.length) }
    : { iso: own.iso, local: digits };
}

/** A number as a payment gateway asks for it: the country's code and what follows, apart. */
export function phoneParts(
  value: string | null | undefined,
  home?: string | null,
): { dial: string; local: string } {
  const digits = phoneDigits(value, home);
  const country = countryOfDigits(digits);
  return country
    ? { dial: country.dial, local: digits.slice(country.dial.length) }
    : { dial: phoneCountry(home).dial, local: digits };
}
