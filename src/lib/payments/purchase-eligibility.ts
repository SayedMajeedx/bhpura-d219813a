export function isCardPurchase(method: string | null | undefined): boolean {
  return [
    "card",
    "tap",
    "creimax",
    "credit",
    "credit_card",
    "debit_card",
    "apple_pay",
    "google_pay",
  ].includes(String(method ?? "").toLowerCase());
}
export function isClosedPurchase(status: string | null | undefined): boolean {
  return ["cancelled", "canceled", "returned", "refunded", "deleted"].includes(
    String(status ?? "").toLowerCase(),
  );
}
