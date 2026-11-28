import { describe, expect, it } from "vitest";
import { orderMoneyLine } from "../src/features/orders/lib/order-money-line";
import { formatMoney } from "../src/lib/format";

// An order's money at its top (the ease-of-use review of 2026-11-28): the total, what was paid
// and what is still to pay, in the order's currency and the reader's language.

const words = (total: number, paid: number, lang: "ar" | "en", currency = "BHD") =>
  orderMoneyLine({ total, paid }, lang, (value) => formatMoney(value, currency, lang)).map(
    // formatMoney writes a non-breaking space between the code and the amount.
    (part) => part.text.replace(/\s/g, " "),
  );

describe("an order's money line", () => {
  it("says what was paid and what is still to pay", () => {
    expect(words(50, 20, "en")).toEqual([
      "Total BHD 50.000",
      "Paid BHD 20.000",
      "Still to pay BHD 30.000",
    ]);
  });

  it("is the total alone when the pill already says it all (paid in full, or nothing yet)", () => {
    expect(words(50, 50, "en")).toEqual(["Total BHD 50.000"]);
    expect(words(50, 0, "en")).toEqual(["Total BHD 50.000"]);
    expect(words(0, 0, "en")).toEqual(["Total BHD 0.000"]);
  });

  it("writes the currency's own decimals, in Arabic too", () => {
    // A riyal has two decimals: the pill once wrote three for every currency.
    expect(words(100, 40, "en", "SAR")[2]).toMatch(/60\.00$/);
    const ar = words(50, 20, "ar");
    expect(ar[0]).toMatch(/^الإجمالي/);
    expect(ar[2]).toMatch(/^المتبقي/);
  });
});
