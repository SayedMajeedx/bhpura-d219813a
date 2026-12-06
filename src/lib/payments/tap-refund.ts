/**
 * A refund to the card that paid an order, through Tap (migration 20270106100000): what the
 * server asks Tap and what Tap's answer means. Pure, so the server function and the tests read
 * the same rules. Money goes back only on a charge Tap says was captured, for this order's store
 * and in its currency, and never more than that charge took.
 */

export type TapChargeForRefund = {
  id?: string | null;
  status?: string | null;
  amount?: number | string | null;
  currency?: string | null;
  refunded?: number | string | null;
  amount_refunded?: number | string | null;
};

/** Why a charge cannot take this refund, or null when it can. */
export function chargeRefundProblem(
  charge: TapChargeForRefund,
  refund: { amount: number; currency: string | null },
): string | null {
  if (String(charge.status ?? "").toUpperCase() !== "CAPTURED") {
    return `The card payment is ${String(charge.status ?? "unknown").toLowerCase()} at Tap, not captured`;
  }
  const currency = String(refund.currency ?? "").toUpperCase();
  if (currency && String(charge.currency ?? "").toUpperCase() !== currency) {
    return "The card payment is in another currency";
  }
  const amount = Number(charge.amount);
  const already = Number(charge.amount_refunded ?? charge.refunded ?? 0) || 0;
  if (!Number.isFinite(amount) || refund.amount > amount - already + 0.0005) {
    return "The refund is more than the card payment has left";
  }
  return null;
}

/** The body of Tap's `POST /v2/refunds`. */
export function tapRefundBody(input: {
  chargeId: string;
  amount: number;
  currency: string;
  reason: string;
  refundId: string;
  orderId: string;
}) {
  return {
    charge_id: input.chargeId,
    amount: Math.round(input.amount * 1000) / 1000,
    currency: input.currency.toUpperCase(),
    reason: input.reason.slice(0, 200) || "Order cancelled",
    reference: { merchant: input.refundId },
    metadata: { order_id: input.orderId, refund_id: input.refundId },
  };
}

export type TapRefundVerdict =
  | { ok: true; id: string | null; status: string }
  | { ok: false; status: string | null; failure: string };

const ACCEPTED = new Set(["REFUNDED", "PENDING", "IN_PROGRESS", "INITIATED"]);

/** What Tap's answer to a refund means: accepted (the money is on its way back) or refused. */
export function judgeTapRefund(httpStatus: number, payload: unknown): TapRefundVerdict {
  const body = (payload && typeof payload === "object" ? payload : {}) as {
    id?: unknown;
    status?: unknown;
    errors?: Array<{ code?: unknown; description?: unknown }>;
    response?: { message?: unknown };
  };
  const status = typeof body.status === "string" ? body.status.toUpperCase() : null;
  if (httpStatus >= 200 && httpStatus < 300 && status && ACCEPTED.has(status)) {
    return { ok: true, id: typeof body.id === "string" ? body.id : null, status };
  }
  const described = (body.errors ?? [])
    .map((e) => String(e.description ?? e.code ?? "").trim())
    .filter(Boolean)
    .join("; ");
  const message =
    described ||
    (typeof body.response?.message === "string" ? body.response.message : "") ||
    (status ? `Tap answered ${status}` : `Tap answered HTTP ${httpStatus}`);
  return { ok: false, status, failure: message.slice(0, 500) };
}
