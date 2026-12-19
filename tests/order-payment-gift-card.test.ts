import { describe, expect, it } from "vitest";
import {
  getOrderPaymentPresentation,
  giftCardShare,
  withGiftCard,
} from "../src/lib/payment-method";

// Orders PL1113 and PL1114 were typed in the admin and paid in full by gift cards: no method is
// stored, so the orders list said "غير مسجلة". PL1108 was placed on the store as cash on delivery
// and paid in full by a card at checkout, and the list said cash on delivery.
describe("an order's payment method names its gift card", () => {
  it("reads how much a card paid", () => {
    expect(giftCardShare({ gift_card_paid: 0, total: 30 })).toBe("none");
    expect(giftCardShare({ gift_card_paid: null, total: 30 })).toBe("none");
    expect(giftCardShare({ gift_card_paid: "30.000", total: "30.000" })).toBe("all");
    expect(giftCardShare({ gift_card_paid: 10, total: 30 })).toBe("part");
  });

  it("names an admin order a card paid in full, with no method stored", () => {
    const order = { payment_method: null, gift_card_paid: "25.000", total: "25.000" };
    expect(getOrderPaymentPresentation(order, "ar")).toEqual({
      label: "بطاقة هدية",
      recognized: true,
      rawValue: null,
    });
    expect(getOrderPaymentPresentation(order, "en").label).toBe("Gift card");
  });

  it("does not call a storefront order a card paid in full cash on delivery", () => {
    const order = { payment_method: "cod", gift_card_paid: 27.6, total: 27.6 };
    expect(getOrderPaymentPresentation(order, "ar").label).toBe("بطاقة هدية");
  });

  it("names both when a card paid part", () => {
    const order = { payment_method: "benefit", gift_card_paid: 10, total: 30 };
    expect(getOrderPaymentPresentation(order, "ar")).toMatchObject({
      label: "بنفت + بطاقة هدية",
      recognized: true,
    });
    expect(
      getOrderPaymentPresentation({ payment_method: null, gift_card_paid: 10, total: 30 }, "en")
        .label,
    ).toBe("Gift card");
  });

  it("leaves an order no card paid as it was", () => {
    expect(getOrderPaymentPresentation({ payment_method: null, total: 30 }, "ar").label).toBe(
      "غير مسجلة",
    );
    expect(
      getOrderPaymentPresentation({ payment_method: "card", gift_card_paid: 0, total: 30 }, "en")
        .label,
    ).toBe("Card");
  });

  it("adds the card to any method's own name, for the order page and the invoices", () => {
    expect(withGiftCard("نقدًا", { gift_card_paid: 5, total: 20 }, "ar")).toBe(
      "نقدًا + بطاقة هدية",
    );
    expect(withGiftCard("", { gift_card_paid: 20, total: 20 }, "en")).toBe("Gift card");
    expect(withGiftCard("", { gift_card_paid: 0, total: 20 }, "en")).toBe("");
  });
});
