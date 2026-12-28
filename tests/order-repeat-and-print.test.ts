import { beforeEach, describe, expect, it } from "vitest";
import {
  canCopyOrder,
  copyOfOrder,
  keepOrderCopy,
  openingDraft,
} from "../src/features/orders/lib/copy-order";
import { deliveryNoteArgs, hasDeliveryNote } from "../src/features/orders/lib/delivery-note";
import { orderAgainPlan } from "../src/features/storefront-account/lib/order-again";
import { deliveryNotesHtml } from "../src/lib/thermal-print";
import type { Order } from "../src/features/orders/types";

// Starting an order again (staff's copy, a shopper's "Order again") and printing several orders'
// delivery notes at once.

const row = (patch: Record<string, unknown> = {}) => ({
  id: "line-1",
  revision: 3,
  product_id: "p1",
  variant_id: "v1",
  description: "Abaya\nSize: 56",
  quantity: 2,
  unit_price: 30,
  unit_cost: 9,
  original_price: 35,
  customizations: [{ name: "Lining", price_delta: 5 }],
  customization_total: 5,
  line_total: 70,
  location: "main",
  selected_variant: { size: "56" },
  custom_field_values: [],
  ...patch,
});
const source = (lines: unknown[]) =>
  ({
    id: "o1",
    brand_id: "b1",
    invoice_number: 7,
    currency: "BHD",
    customer_id: "c1",
    customers: { name: "Sara" },
    shipping_address_id: "a1",
    fulfillment_method: "delivery",
    discount: 10,
    advance_paid: 60,
    payment_status: "paid",
    status: "completed",
    shipping: 2,
    notes: "gift for my sister",
    order_items: lines,
  }) as unknown as Order;

describe("staff copy an order", () => {
  beforeEach(() => sessionStorage.clear());

  it("takes the customer and the pieces at today's prices, with nothing of the first order's own", async () => {
    const copy = copyOfOrder(
      source([row()]),
      [{ id: "v1", product_id: "p1", selling_price: 25, original_price: 32, cost_price: 0 }],
      [{ id: "p1" }],
    );
    expect(copy.review).toEqual(["Abaya"]);
    expect(copy.items[0]).toMatchObject({
      variant_id: "v1",
      quantity: 2,
      unit_price: 25,
      original_price: 32,
      unit_cost: null,
      // (25 + 5) x 2: the lining is asked for again.
      line_total: 60,
    });
    expect(copy.items[0]).not.toHaveProperty("id");
    expect(copy.items[0]).not.toHaveProperty("revision");
    keepOrderCopy("b1", copy);
    const settings = { currency: "BHD", delivery_enabled: true, delivery_fee: 1 };
    const opened = openingDraft(settings, "b1", "2026-12-25");
    expect(opened.order).toMatchObject({
      id: "new",
      invoice_number: 0,
      customer_id: "c1",
      shipping_address_id: "a1",
      status: "draft",
      payment_status: "unpaid",
      advance_paid: 0,
      discount: 0,
      shipping: 1,
      total: 1,
      notes: "",
    });
    expect(opened.items).toHaveLength(1);
    // The page's opening step may run twice, and both read the same copy.
    expect(openingDraft(settings, "b1", "2026-12-25").order.customer_id).toBe("c1");
    // Then once: the next new order is blank.
    await new Promise((done) => setTimeout(done, 5));
    expect(openingDraft(settings, "b1", "2026-12-25").items).toEqual([]);
  });

  it("leaves out what the store no longer sells, by name, and a gift's or an alteration's charge", () => {
    const copy = copyOfOrder(
      source([
        row({ variant_id: "gone" }),
        row({
          id: "l2",
          description: "Gift card",
          gift_line: "card",
          product_id: null,
          variant_id: null,
        }),
        row({
          id: "l3",
          description: "Alteration",
          product_id: null,
          variant_id: null,
          name_en: "Alteration: Abaya",
        }),
        row({ id: "l4", product_id: null, variant_id: null, description: "Hand-typed line" }),
      ]),
      [],
      [],
    );
    expect(copy.left).toEqual(["Abaya", "Gift card", "Alteration"]);
    expect(copy.review).toEqual(["Hand-typed line"]);
    expect(copy.items.map((i) => i.description)).toEqual(["Hand-typed line"]);
  });

  it("refuses missing or archived catalog products, mismatched variants and unknown prices", () => {
    const original = source([row()]);
    const variant = { id: "v1", product_id: "p1", selling_price: 25 };
    expect(
      copyOfOrder(original, [variant], [{ id: "p1", archived_at: "yesterday" }]).items,
    ).toEqual([]);
    expect(
      copyOfOrder(original, [{ ...variant, archived_at: "yesterday" }], [{ id: "p1" }]).items,
    ).toEqual([]);
    expect(copyOfOrder(original, [{ ...variant, product_id: "p2" }], [{ id: "p1" }]).items).toEqual(
      [],
    );
    expect(
      copyOfOrder(original, [{ ...variant, selling_price: null }], [{ id: "p1" }]).items,
    ).toEqual([]);
    expect(
      copyOfOrder(original, [{ ...variant, selling_price: null }], [{ id: "p1", base_price: 27 }])
        .items[0].unit_price,
    ).toBe(27);
    expect(
      copyOfOrder(original, [{ ...variant, selling_price: 0 }], [{ id: "p1" }]).items[0].unit_price,
    ).toBe(0);
  });

  it("is not offered for an appointment or an order not saved yet", () => {
    expect(canCopyOrder(source([]))).toBe(true);
    expect(canCopyOrder({ id: "new", fulfillment_method: "delivery" } as Order)).toBe(false);
    expect(canCopyOrder({ id: "o", fulfillment_method: "appointment" } as Order)).toBe(false);
  });
});

describe("a shopper orders again", () => {
  const product = (patch: Record<string, unknown> = {}) =>
    ({
      id: "p1",
      name: "Abaya",
      item_kind: "product",
      is_made_to_order: false,
      custom_fields: [],
      product_variants: [{ id: "v1", size: "56", stock_main: 3, stock_incubator: 0 }],
      ...patch,
    }) as unknown as Parameters<typeof orderAgainPlan>[1][number];
  const line = (patch: Record<string, unknown> = {}) => ({
    id: "l",
    description: "Abaya\nSize: 56",
    quantity: 1,
    unit_price: 30,
    product_id: "p1",
    variant_id: "v1",
    location: "main",
    ...patch,
  });
  const plan = (lines: ReturnType<typeof line>[], products = [product()]) =>
    orderAgainPlan(lines, products, { madeToOrderModule: true });

  it("adds a ready piece, never more than there are", () => {
    expect(plan([line()]).add.map((a) => a.qty)).toEqual([1]);
    const more = plan([line({ quantity: 5 })]);
    expect(more.add.map((a) => a.qty)).toEqual([3]);
    expect(more.short).toEqual(["Abaya"]);
    // Two lines of the same size share the same three pieces.
    expect(plan([line({ quantity: 2 }), line({ quantity: 2 })]).add.map((a) => a.qty)).toEqual([
      2, 1,
    ]);
  });

  it("names what cannot be bought now", () => {
    expect(plan([line()], []).short).toEqual(["Abaya"]);
    expect(plan([line({ variant_id: "other" })])).toMatchObject({ add: [], short: ["Abaya"] });
  });

  it("opens a piece made to measurements on its page, not as a ready one", () => {
    const made = product({
      is_made_to_order: true,
      custom_fields: [{ key: "fit_length", required: true }],
    });
    const again = plan([line({ location: "custom" })], [made]);
    expect(again.add).toEqual([]);
    expect(again.open).toEqual([{ id: "p1", name: "Abaya", tailor: true }]);
  });
});

describe("the delivery note", () => {
  const store = { name: "Pura", couriers: [{ id: "u1", name: "Ali" }] };
  const order = (patch: Record<string, unknown> = {}) => ({
    id: "11111111-1111-4111-8111-111111111111",
    invoice_number: 7,
    fulfillment_method: "delivery",
    fulfillment_status: "ASSIGNED",
    assigned_to: "u1",
    total: 40,
    advance_paid: 10,
    payment_method: "cod",
    currency: "BHD",
    customer_name_snapshot: "Sara",
    customer_phone_snapshot: "+973 3995 0016",
    delivery_address_snapshot: { region: "Sitra", block: "601", road: "12", house: "3" },
    ...patch,
  });

  it("carries the address, the courier and what to collect", () => {
    const note = deliveryNoteArgs(order(), [{ description: "Abaya", quantity: 1 }], store, "en");
    expect(note).toMatchObject({
      deliveryAddress: "Sitra, Block 601, Road 12, Building 3",
      courierName: "Ali",
      balanceDue: 30,
      isPaid: false,
      collection: "collect",
    });
  });

  it("only instructs collection when the stored payment method is cash and the order is active", () => {
    const make = (patch: Record<string, unknown>) =>
      deliveryNoteArgs(order(patch), [], store, "en");
    expect(deliveryNotesHtml([make({})])).toContain("Amount to collect");
    for (const method of ["benefit", "card", null]) {
      const html = deliveryNotesHtml([make({ payment_method: method })]);
      expect(html).toContain("Verify payment with the store");
      expect(html).not.toContain("Amount to collect");
    }
    expect(deliveryNotesHtml([make({ status: "completed" })])).toContain("Closed order");
    expect(deliveryNotesHtml([make({ payment_status: "paid" })])).toContain(
      "No payment to collect",
    );
    expect(deliveryNotesHtml([make({ total: null })])).toContain("Verify payment with the store");
  });

  it("never calls a delivery with no address a pickup", () => {
    const bare = order({ delivery_address_snapshot: null });
    expect(deliveryNoteArgs(bare, [], store, "en").deliveryAddress).toBe("No address recorded");
    expect(
      deliveryNoteArgs(order({ fulfillment_method: "pickup" }), [], store, "en").deliveryAddress,
    ).toBeNull();
    expect(hasDeliveryNote({ fulfillment_method: "appointment" })).toBe(false);
  });

  it("prints several in one page, each its own sheet, with what is typed kept as text", () => {
    const html = deliveryNotesHtml([
      deliveryNoteArgs(order(), [{ description: "<b>Abaya</b>", quantity: 1 }], store, "en"),
      deliveryNoteArgs(order({ invoice_number: 8 }), [], store, "en"),
    ]);
    expect(html.match(/class="note"/g)).toHaveLength(2);
    expect(html).toContain("#7");
    expect(html).toContain("#8");
    expect(html).not.toContain("<b>Abaya</b>");
    expect(html.match(/window\.print\(\)/g)).toHaveLength(1);
  });
});
