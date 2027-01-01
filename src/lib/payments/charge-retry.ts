/**
 * What paying again does with the card payment an order already has. The gateway's own word on
 * that payment decides, never the browser's: one that ended without paying is replaced by a new
 * one (the order once handed the shopper the same dead payment page again), one that paid is
 * settled, and one still open is continued.
 */

/** A charge the gateway closed without collecting anything; it can never be paid later. */
export const TERMINAL_CHARGE_FAILURES: ReadonlySet<string> = new Set([
  "ABANDONED",
  "CANCELLED",
  "DECLINED",
  "FAILED",
  "RESTRICTED",
  "TIMEDOUT",
  "VOID",
]);

export type ExistingCharge = {
  status?: string | null;
  metadata?: { order_id?: string; brand_id?: string } | null;
  transaction?: { url?: string } | null;
};

export type RetryStep =
  | { kind: "replace" }
  | { kind: "settle" }
  | { kind: "resume"; url: string }
  /** Not this order's charge, or nothing to go on: no second payment is started. */
  | { kind: "stop" };

export function chargeRetryStep(
  charge: ExistingCharge | null,
  order: { orderId: string; brandId: string },
): RetryStep {
  if (
    !charge ||
    charge.metadata?.order_id !== order.orderId ||
    charge.metadata?.brand_id !== order.brandId
  )
    return { kind: "stop" };
  const status = String(charge.status ?? "").toUpperCase();
  if (status === "CAPTURED" || status === "SUCCESS") return { kind: "settle" };
  if (TERMINAL_CHARGE_FAILURES.has(status)) return { kind: "replace" };
  const url = charge.transaction?.url;
  return url ? { kind: "resume", url } : { kind: "stop" };
}
