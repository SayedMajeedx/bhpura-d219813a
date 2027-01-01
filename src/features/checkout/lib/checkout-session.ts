/** Checkout drafts belong to one tenant and one shopper, never the whole origin. */
export function checkoutScope(brandId: string, userId?: string | null): string {
  return `boutq-checkout:${brandId}:${userId || "guest"}`;
}

export function readCheckout(scope: string | undefined, key: string): string | null {
  if (!scope) return null;
  try {
    return sessionStorage.getItem(`${scope}:${key}`);
  } catch {
    return null;
  }
}

export function writeCheckout(scope: string | undefined, key: string, value: string): void {
  if (!scope) return;
  try {
    sessionStorage.setItem(`${scope}:${key}`, value);
  } catch {
    /* storage unavailable */
  }
}

export function clearCheckout(scope: string): void {
  try {
    for (const key of [
      "pending_order",
      "pending_token",
      "checkout_form",
      "checkout_method",
      "checkout_destination",
      "checkout_country",
      "checkout_fulfillment",
      "checkout_branchId",
      "checkout_digitalChannel",
      "checkout_digitalContact",
      "boutq_gift_details",
    ]) {
      sessionStorage.removeItem(`${scope}:${key}`);
    }
  } catch {
    /* storage unavailable */
  }
}
