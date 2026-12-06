/**
 * A delivery that could not be made (migration 20270105100000): why, in the reader's words, and
 * what the team can do next. The courier records it through `record_failed_delivery`; the ways
 * on from it are ordinary stage moves (`set_order_stage`).
 */

type Lang = "ar" | "en";

export const FAILURE_REASONS = [
  "not_home",
  "wrong_address",
  "refused",
  "postponed",
  "other",
] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

const WORDS: Record<FailureReason, { ar: string; en: string }> = {
  not_home: { ar: "العميل غير موجود أو لا يرد", en: "Customer not home or not answering" },
  wrong_address: { ar: "العنوان خاطئ أو ناقص", en: "Wrong or incomplete address" },
  refused: { ar: "رفض العميل الاستلام", en: "Customer refused the order" },
  postponed: { ar: "طلب العميل موعدًا آخر", en: "Customer asked for another day" },
  other: { ar: "سبب آخر", en: "Another reason" },
};

export const isFailureReason = (value: unknown): value is FailureReason =>
  typeof value === "string" && (FAILURE_REASONS as readonly string[]).includes(value);

export const failureReasonLabel = (reason: string, lang: Lang): string =>
  isFailureReason(reason) ? WORDS[reason][lang] : reason;

/** What stops the courier's form being sent, or null. "Another reason" needs a note. */
export function failureFormProblem(reason: string | null, note: string, lang: Lang): string | null {
  if (!reason || !isFailureReason(reason)) {
    return lang === "ar" ? "اختر سبب تعذّر التوصيل." : "Choose why it could not be delivered.";
  }
  if (reason === "other" && note.trim().length === 0) {
    return lang === "ar" ? "اكتب السبب." : "Write the reason.";
  }
  return null;
}

/** Whether a delivery can be recorded as failed now: a delivery that is on its way. */
export function canRecordFailure(order: {
  fulfillment_method?: string | null;
  fulfillment_status?: string | null;
}): boolean {
  const method = String(order.fulfillment_method || "delivery").toLowerCase();
  const stage = String(order.fulfillment_status ?? "").toUpperCase();
  return method === "delivery" && (stage === "SHIPPED" || stage === "OUT_FOR_DELIVERY");
}

export type DeliveryAttempt = {
  id: string;
  reason: string;
  note: string | null;
  courierId: string | null;
  createdAt: string;
};

/** "Attempt 2: Customer not home or not answering · Gate locked". */
export function attemptLine(attempt: DeliveryAttempt, number: number, lang: Lang): string {
  const head = lang === "ar" ? `المحاولة ${number}` : `Attempt ${number}`;
  const why = [failureReasonLabel(attempt.reason, lang), attempt.note?.trim()]
    .filter(Boolean)
    .join(" · ");
  return `${head}: ${why}`;
}
