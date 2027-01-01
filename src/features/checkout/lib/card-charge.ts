/** What asking the gateway for an order's card payment came to. */
export type CardChargeAnswer =
  | { kind: "redirect"; url: string }
  /** Nothing left to charge: a gift card paid all the payment would have asked for. */
  | { kind: "settled" }
  /** The order was cancelled (a payment that failed cancels it): it is placed again. */
  | { kind: "closed" };

/** Asks for the card payment of an order, proven by the token its checkout was given. */
export async function requestCardCharge(order: {
  orderId: string;
  brandId: string;
  confirmationToken: string | null | undefined;
}): Promise<CardChargeAnswer> {
  const response = await fetch("/api/public/payments/create-tap-charge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(order),
  });
  if (response.ok) {
    const { redirectUrl } = await response.json<{ redirectUrl: string }>();
    return { kind: "redirect", url: redirectUrl };
  }
  const answer = await response.json<{ error?: string; code?: string }>();
  if (response.status === 409 && answer.code === "ORDER_ALREADY_PAID") return { kind: "settled" };
  if (response.status === 409 && answer.code === "PAYMENT_ORDER_CLOSED") return { kind: "closed" };
  throw new Error(answer.error || "Failed to initiate card payment.");
}
