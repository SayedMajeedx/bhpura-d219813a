export type PaymentMethodFilter = "all" | "benefit" | "cod" | "card";
export type CanonicalPaymentMethod = Exclude<PaymentMethodFilter, "all">;

const PAYMENT_METHOD_ALIASES: Record<CanonicalPaymentMethod, ReadonlySet<string>> = {
  benefit: new Set(["benefit", "benefitpay", "benefit_pay", "bank_transfer"]),
  cod: new Set(["cod", "cash", "cash_on_delivery", "cash on delivery"]),
  card: new Set([
    "card",
    "tap",
    "creimax",
    "credit",
    "credit_card",
    "debit_card",
    "apple_pay",
    "google_pay",
  ]),
};

export function normalizePaymentMethod(
  paymentMethod: string | null | undefined,
): CanonicalPaymentMethod | null {
  const normalized = String(paymentMethod ?? "")
    .trim()
    .toLowerCase();

  for (const method of ["benefit", "cod", "card"] as const) {
    if (PAYMENT_METHOD_ALIASES[method].has(normalized)) return method;
  }

  return null;
}

export function matchesPaymentMethodFilter(
  paymentMethod: string | null | undefined,
  filter: PaymentMethodFilter,
): boolean {
  return filter === "all" || normalizePaymentMethod(paymentMethod) === filter;
}

export function getPaymentMethodLabel(
  paymentMethod: string | null | undefined,
  lang: "en" | "ar",
): string | null {
  const method = normalizePaymentMethod(paymentMethod);
  if (method === "card") return lang === "ar" ? "بطاقة" : "Card";
  if (method === "cod") return lang === "ar" ? "الدفع عند الاستلام" : "Cash on Delivery";
  if (method === "benefit") return lang === "ar" ? "بنفت" : "Benefit";
  return null;
}

export function getStoredPaymentMethodPresentation(
  paymentMethod: string | null | undefined,
  lang: "en" | "ar",
): { label: string; recognized: boolean; rawValue: string | null } {
  const rawValue = String(paymentMethod ?? "").trim() || null;
  const localized = getPaymentMethodLabel(rawValue, lang);
  if (localized) return { label: localized, recognized: true, rawValue };
  if (rawValue) {
    return {
      label: lang === "ar" ? `غير معروفة: ${rawValue}` : `Unrecognized: ${rawValue}`,
      recognized: false,
      rawValue,
    };
  }
  return {
    label: lang === "ar" ? "غير مسجلة" : "Not recorded",
    recognized: false,
    rawValue: null,
  };
}

/** The part of an order a gift card paid, read beside its total. */
export type GiftCardPaidOrder = {
  gift_card_paid?: number | string | null;
  total?: number | string | null;
};

function amount(value: number | string | null | undefined): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/**
 * How much of an order gift cards paid: none, all of it, or part. A card is a payment, not a
 * method the order keeps (`payment_method` stays what it was, or empty for an order typed in the
 * admin), so a screen that reads the method alone said "Not recorded", or "Cash on delivery" for a
 * storefront order the card paid in full.
 */
export function giftCardShare(order: GiftCardPaidOrder): "none" | "all" | "part" {
  const paid = amount(order.gift_card_paid);
  if (paid <= 0) return "none";
  return paid >= amount(order.total) - 0.0005 ? "all" : "part";
}

function giftCardWord(lang: "en" | "ar"): string {
  return lang === "ar" ? "بطاقة هدية" : "Gift card";
}

/**
 * An order's payment method named with its gift card: "Gift card" when a card paid it all,
 * "Benefit + Gift card" when it paid part, the method's own name otherwise (empty stays empty).
 */
export function withGiftCard(
  methodLabel: string,
  order: GiftCardPaidOrder,
  lang: "en" | "ar",
): string {
  const share = giftCardShare(order);
  if (share === "all") return giftCardWord(lang);
  if (share === "part") {
    return methodLabel ? `${methodLabel} + ${giftCardWord(lang)}` : giftCardWord(lang);
  }
  return methodLabel;
}

/** The orders list's payment method, gift cards included (see `withGiftCard`). */
export function getOrderPaymentPresentation(
  order: GiftCardPaidOrder & { payment_method?: string | null },
  lang: "en" | "ar",
): { label: string; recognized: boolean; rawValue: string | null } {
  const stored = getStoredPaymentMethodPresentation(order.payment_method, lang);
  const share = giftCardShare(order);
  if (share === "none") return stored;
  const method = share === "part" && stored.rawValue ? stored.label : "";
  return {
    label: withGiftCard(method, order, lang),
    recognized: share === "all" || stored.recognized || !stored.rawValue,
    rawValue: stored.rawValue,
  };
}
