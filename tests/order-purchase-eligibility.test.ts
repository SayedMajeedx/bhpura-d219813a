import { expect, it } from "vitest";
import { fakeSupabase } from "./helpers/server-fn";
import { orderPurchaseEligible } from "../src/lib/payments/order-purchase.server";

it("does not count an unpaid card or a gift-card part below the required advance", async () => {
  const admin = fakeSupabase({ rpc: { order_advance_due: 30 } }).supabase as never;
  const order = {
    id: "o",
    brand_id: "b",
    total: 100,
    payment_method: "card",
    status: "pending",
    payment_status: "unpaid",
  };
  expect(await orderPurchaseEligible(admin, order)).toBe(false);
  expect(
    await orderPurchaseEligible(admin, {
      ...order,
      payment_status: "partially_paid",
      gift_card_paid: 5,
      advance_paid: 5,
    }),
  ).toBe(false);
  expect(
    await orderPurchaseEligible(admin, {
      ...order,
      payment_status: "partially_paid",
      gift_card_paid: 5,
      advance_paid: 30,
    }),
  ).toBe(true);
  expect(
    await orderPurchaseEligible(admin, { ...order, payment_status: "paid", status: "cancelled" }),
  ).toBe(false);
  expect(
    await orderPurchaseEligible(admin, {
      ...order,
      payment_status: "partially_paid",
      advance_paid: 1,
    }),
  ).toBe(false);
  expect(
    await orderPurchaseEligible(admin, {
      ...order,
      payment_status: "partially_paid",
      advance_paid: 30,
    }),
  ).toBe(true);
  expect(await orderPurchaseEligible(admin, { ...order, payment_method: "cod" })).toBe(true);
});
