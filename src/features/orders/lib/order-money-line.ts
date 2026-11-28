/**
 * An order's money in one line at its top (the ease-of-use review of 2026-11-28): the total, what
 * was paid, and what is still to pay, so the person on the order sees what to collect before
 * scrolling to the money card under the lines. The payment pill beside the number says the state;
 * this says the amounts, in the order's currency and the reader's language (the pill once wrote
 * "Paid BHD 20.000 / Due BHD 30.000" by hand, three decimals for every currency).
 */

type Lang = "ar" | "en";

export type MoneyLinePart = { id: "total" | "paid" | "due"; text: string };

export function orderMoneyLine(
  { total, paid }: { total: number; paid: number },
  lang: Lang,
  money: (value: number) => string,
): MoneyLinePart[] {
  const ar = lang === "ar";
  const due = Math.max(0, Math.round((total - paid) * 1000) / 1000);
  const parts: MoneyLinePart[] = [
    { id: "total", text: ar ? `الإجمالي ${money(total)}` : `Total ${money(total)}` },
  ];
  // Paid in full or not at all, the pill beside it says so: the amounts add only to a part.
  if (total > 0 && paid > 0 && due > 0) {
    parts.push({ id: "paid", text: ar ? `المدفوع ${money(paid)}` : `Paid ${money(paid)}` });
    parts.push({ id: "due", text: ar ? `المتبقي ${money(due)}` : `Still to pay ${money(due)}` });
  }
  return parts;
}
