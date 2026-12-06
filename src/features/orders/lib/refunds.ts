/**
 * The money given back on a cancelled order (migration 20270106100000), as staff read it: what is
 * left to refund, how it is given back by default, and each refund in their words. The database
 * decides (`record_order_refund`, `begin_order_tap_refund`); these only say it.
 */

type Lang = "ar" | "en";

export const REFUND_METHODS = ["tap", "benefit", "bank_transfer", "cash", "card", "other"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

export type OrderRefund = {
  id: string;
  amount: number;
  currency: string | null;
  method: string;
  status: "recorded" | "pending" | "failed" | string;
  reference: string | null;
  note: string | null;
  failure: string | null;
  createdAt: string;
};

export type RefundOrder = {
  status?: string | null;
  fulfillment_status?: string | null;
  payment_method?: string | null;
  payment_gateway_reference?: string | null;
  advance_paid?: number | string | null;
};

const CARD_METHODS = [
  "card",
  "tap",
  "creimax",
  "credit",
  "credit_card",
  "debit_card",
  "apple_pay",
  "google_pay",
];
const RELEASED = ["cancelled", "canceled", "refunded", "voided", "failed"];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function orderCancelled(order: RefundOrder): boolean {
  return (
    String(order.fulfillment_status ?? "").toUpperCase() === "CANCELLED" ||
    RELEASED.includes(String(order.status ?? "").toLowerCase())
  );
}

/** Paid online by card, so the money can go back to the card through Tap. */
export function paidByCardOnline(order: RefundOrder): boolean {
  return (
    CARD_METHODS.includes(String(order.payment_method ?? "").toLowerCase()) &&
    Boolean(String(order.payment_gateway_reference ?? "").trim())
  );
}

/** What is left to refund: what was collected less what was refunded or is being refunded. */
export function refundLeft(order: RefundOrder, refunds: OrderRefund[]): number {
  const held = refunds
    .filter((r) => r.status === "recorded" || r.status === "pending")
    .reduce((sum, r) => sum + Number(r.amount || 0), 0);
  return Math.max(0, round3(Number(order.advance_paid ?? 0) - held));
}

/** How the money goes back unless staff choose otherwise: the way it came in. */
export function defaultRefundMethod(order: RefundOrder): RefundMethod {
  if (paidByCardOnline(order)) return "tap";
  const method = String(order.payment_method ?? "").toLowerCase();
  if (method.includes("benefit")) return "benefit";
  if (method === "bank_transfer") return "bank_transfer";
  if (CARD_METHODS.includes(method)) return "card";
  return "cash";
}

const WORDS: Record<RefundMethod, { ar: string; en: string }> = {
  tap: { ar: "إلى البطاقة عبر Tap", en: "To the card through Tap" },
  benefit: { ar: "BenefitPay", en: "BenefitPay" },
  bank_transfer: { ar: "تحويل بنكي", en: "Bank transfer" },
  cash: { ar: "نقدًا", en: "Cash" },
  card: { ar: "جهاز البطاقات", en: "Card machine" },
  other: { ar: "طريقة أخرى", en: "Another way" },
};

export const refundMethodLabel = (method: string, lang: Lang) =>
  (WORDS as Record<string, { ar: string; en: string }>)[method]?.[lang] ?? method;

/** The methods staff may choose for this order: Tap only for an order paid by card online. */
export const refundMethodsFor = (order: RefundOrder): RefundMethod[] =>
  REFUND_METHODS.filter((m) => m !== "tap" || paidByCardOnline(order));

/** What stops the refund form, or null. */
export function refundFormProblem(amountText: string, left: number, lang: Lang): string | null {
  const amount = Number(amountText);
  if (!amountText.trim() || !Number.isFinite(amount) || amount <= 0) {
    return lang === "ar" ? "اكتب مبلغ الاسترداد." : "Enter the amount to refund.";
  }
  if (round3(amount) > left + 0.0005) {
    return lang === "ar"
      ? "المبلغ أكبر مما بقي للاسترداد."
      : "That is more than is left to refund.";
  }
  return null;
}

/** A refund's state in staff's words. */
export function refundStateLabel(refund: OrderRefund, lang: Lang): string {
  if (refund.status === "pending") {
    return lang === "ar" ? "بانتظار رد Tap" : "Waiting for Tap";
  }
  if (refund.status === "failed") return lang === "ar" ? "لم يتم" : "Not refunded";
  return lang === "ar" ? "تم" : "Refunded";
}
