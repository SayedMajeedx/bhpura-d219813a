import { describe, expect, it } from "vitest";
import {
  leftToSend,
  beforeParcelDispatch,
  canRecordParcel,
  parcelFormProblem,
  parcelProgress,
  parcelTrackingUrl,
  takesTheRest,
  type Parcel,
} from "../src/features/orders/lib/parcels";
import {
  customerUpdateMessage,
  lastUpdateSent,
  updateKind,
  updateKindForParcels,
} from "../src/features/orders/lib/customer-updates";
import { offersPaymentLink, paymentLinkMessage } from "../src/features/orders/lib/payment-link";
import { payOrderAddress, trackOrderAddress } from "../src/lib/platform-host";

// An order's parcels, what its customer is told at each stage and the link they pay it on.

const parcel = (patch: Partial<Parcel> = {}): Parcel => ({
  id: "p1",
  number: 1,
  carrier: "Aramex",
  trackingNumber: "AX 1&2",
  trackingUrl: null,
  createdAt: "2026-12-25T10:00:00Z",
  lines: [{ orderItemId: "a", quantity: 1 }],
  ...patch,
});

describe("parcels", () => {
  it("offers advancement and removal only before dispatch, and records parcels only on open deliveries", () => {
    const original = {
      status: "packing",
      fulfillment_status: "PACKING",
      fulfillment_method: "delivery",
    };
    expect(beforeParcelDispatch(original)).toBe(true);
    expect(beforeParcelDispatch({ ...original, fulfillment_status: "SHIPPED" })).toBe(false);
    expect(beforeParcelDispatch({ ...original, fulfillment_status: "DELIVERY_FAILED" })).toBe(
      false,
    );
    expect(canRecordParcel({ ...original, fulfillment_status: "SHIPPED" })).toBe(true);
    expect(canRecordParcel({ ...original, fulfillment_method: "pickup" })).toBe(false);
    expect(canRecordParcel({ ...original, status: "draft" })).toBe(false);
    expect(canRecordParcel({ ...original, status: "completed" })).toBe(false);
  });

  it("counts only recorded pieces and rejects missing, empty or excessive allocations", () => {
    const lines = [
      { id: "a", quantity: 3 },
      { id: "b", quantity: 1 },
    ];
    expect(parcelProgress(lines, [])).toEqual({ total: 4, sent: 0, remaining: 4 });
    expect(parcelProgress(lines, [parcel()])).toEqual({ total: 4, sent: 1, remaining: 3 });
    expect(
      parcelProgress(lines, [parcel({ lines: [{ orderItemId: "a", quantity: 4 }] })]),
    ).toBeNull();
    expect(
      parcelProgress(lines, [parcel({ lines: [{ orderItemId: "gone", quantity: 1 }] })]),
    ).toBeNull();
    expect(parcelProgress(lines, [parcel({ lines: [] })])).toBeNull();
  });

  it("refuses picks that exceed the latest remaining quantity", () => {
    const form = { carrier: "", trackingNumber: "", trackingUrl: "", picks: { a: 2 } };
    const left = [{ line: { id: "a", quantity: 3 }, left: 1 }];
    expect(parcelFormProblem(form, "en", left)).toMatch(/changed/);
    expect(takesTheRest(form.picks, left)).toBe(false);
    expect(parcelFormProblem({ ...form, picks: { a: 0.5 } }, "en", left)).toMatch(/Invalid/);
  });

  it("says what is still to send, line by line", () => {
    const lines = [
      { id: "a", quantity: 2 },
      { id: "b", quantity: 1 },
    ];
    expect(leftToSend(lines, []).map((l) => l.left)).toEqual([2, 1]);
    const left = leftToSend(lines, [parcel()]);
    expect(left.map((l) => [l.line.id, l.left])).toEqual([
      ["a", 1],
      ["b", 1],
    ]);
    expect(takesTheRest({ a: 1, b: 1 }, left)).toBe(true);
    expect(takesTheRest({ a: 1, b: 0 }, left)).toBe(false);
    expect(
      leftToSend(lines, [
        parcel({
          lines: [
            { orderItemId: "a", quantity: 2 },
            { orderItemId: "b", quantity: 1 },
          ],
        }),
      ]),
    ).toEqual([]);
    expect(takesTheRest({}, [])).toBe(false);
  });

  it("opens a known carrier's own page, a typed carrier's link, and nothing unsafe", () => {
    expect(parcelTrackingUrl(parcel())).toBe(
      "https://www.aramex.com/track/results?ShipmentNumber=AX%201%262",
    );
    expect(parcelTrackingUrl(parcel({ carrier: "Local van" }))).toBeNull();
    expect(
      parcelTrackingUrl(parcel({ carrier: "Local van", trackingUrl: "https://van.example/1" })),
    ).toBe("https://van.example/1");
    expect(
      parcelTrackingUrl(parcel({ carrier: "Local van", trackingUrl: "javascript:alert(1)" })),
    ).toBeNull();
  });

  it("asks for at least one piece and a secure link", () => {
    const form = { carrier: "", trackingNumber: "", trackingUrl: "", picks: { a: 1 } };
    expect(parcelFormProblem(form, "en")).toBeNull();
    expect(parcelFormProblem({ ...form, picks: { a: 0 } }, "en")).toMatch(/what is in/);
    expect(parcelFormProblem({ ...form, trackingUrl: "http://x.y" }, "en")).toMatch(/https/);
  });
});

describe("telling the customer", () => {
  it("uses partial dispatch rather than claiming the entire order is on its way", () => {
    const lines = [{ id: "a", quantity: 2 }];
    const order = {
      status: "confirmed",
      fulfillment_status: "PACKING",
      fulfillment_method: "delivery",
    };
    expect(updateKindForParcels(order, lines, [parcel()])).toBe("partial_dispatch");
    expect(
      updateKindForParcels({ ...order, fulfillment_status: "SHIPPED" }, lines, [parcel()]),
    ).toBe("partial_dispatch");
    expect(
      updateKindForParcels({ ...order, fulfillment_status: "DELIVERY_FAILED" }, lines, [parcel()]),
    ).toBe("not_delivered");
    expect(updateKindForParcels({ ...order, status: "completed" }, lines, [parcel()])).toBe(
      "delivered",
    );
    expect(
      updateKindForParcels({ ...order, fulfillment_method: "pickup" }, lines, [parcel()]),
    ).toBe("preparing");
    const message = customerUpdateMessage({
      kind: "partial_dispatch",
      lang: "en",
      storeName: "Pura",
      invoiceNumber: 7,
      parcels: [parcel()],
    });
    expect(message).toContain("Part of your order");
    expect(message).toContain("AX 1&2");
    expect(message).not.toContain("is on its way");
  });

  it("treats a new parcel set as an update not yet requested", () => {
    const logs = [
      {
        action: "customer_update",
        created_at: "2026-12-25",
        metadata: { kind: "partial_dispatch", parcelSignature: "p1" },
      },
    ];
    expect(lastUpdateSent(logs, "partial_dispatch", "p1")).toBe("2026-12-25");
    expect(lastUpdateSent(logs, "partial_dispatch", "p1,p2")).toBeNull();
  });

  const at = (fulfillment_status: string, status = "confirmed", method = "delivery") =>
    updateKind({ fulfillment_status, status, fulfillment_method: method });

  it("has a message for every stage a customer cares about", () => {
    expect(at("ON_HOLD", "pending")).toBe("received");
    expect(at("NEEDS_PACKING")).toBe("preparing");
    expect(at("SENT_TO_TAILOR")).toBe("making");
    expect(at("RECEIVED_FROM_TAILOR")).toBe("made");
    expect(at("READY_FOR_PICKUP", "confirmed", "pickup")).toBe("ready_for_pickup");
    expect(at("SHIPPED", "shipped")).toBe("on_the_way");
    expect(at("DELIVERY_FAILED")).toBe("not_delivered");
    expect(at("COMPLETED", "completed")).toBe("delivered");
    expect(at("CANCELLED", "cancelled")).toBe("cancelled");
  });

  it("has none for a draft or an appointment", () => {
    expect(at("ON_HOLD", "draft")).toBeNull();
    expect(at("SCHEDULED", "confirmed", "appointment")).toBeNull();
  });

  it("writes the tracking number of each parcel and the link to follow", () => {
    const text = customerUpdateMessage({
      kind: "on_the_way",
      lang: "en",
      storeName: "Pura Line",
      customerName: "Sara",
      invoiceNumber: 1042,
      numberFormat: { order_number_prefix: "PL-", order_number_digits: 5 },
      trackUrl: "https://pura.boutq.store/pura/track-order?number=PL-01042",
      parcels: [parcel(), parcel({ number: 2, carrier: null, trackingNumber: null })],
    });
    expect(text).toContain("Hello Sara,");
    expect(text).toContain("PL-01042 from Pura Line is on its way");
    expect(text).toContain("Parcel 1 · Aramex · AX 1&2\nhttps://www.aramex.com");
    expect(text).not.toContain("Parcel 2");
    expect(text).toContain("Follow your order: https://pura.boutq.store/pura/track-order");
  });

  it("never sends someone to follow a finished order, in either language", () => {
    for (const lang of ["ar", "en"] as const)
      for (const kind of ["delivered", "cancelled"] as const)
        expect(
          customerUpdateMessage({
            kind,
            lang,
            storeName: "Pura",
            invoiceNumber: 1,
            trackUrl: "https://x.y/z",
          }),
        ).not.toContain("https://x.y/z");
  });

  it("knows when this stage was told, and only this stage", () => {
    const logs = [
      {
        action: "customer_update",
        created_at: "2026-12-24T10:00:00Z",
        metadata: { kind: "making" },
      },
      { action: "note", created_at: "2026-12-25T10:00:00Z", metadata: { kind: "on_the_way" } },
    ];
    expect(lastUpdateSent(logs, "making")).toBe("2026-12-24T10:00:00Z");
    expect(lastUpdateSent(logs, "on_the_way")).toBeNull();
  });
});

describe("the payment link", () => {
  const order = {
    status: "confirmed",
    fulfillment_status: "ON_HOLD",
    payment_status: "unpaid",
    payment_method: null,
    total: 40,
    advance_paid: 0,
    public_invoice_token: "t",
  };
  const on = { benefit_enabled: true };

  it("is offered only while there is something to pay by transfer", () => {
    expect(offersPaymentLink(order, on)).toBe(true);
    expect(offersPaymentLink(order, { benefit_enabled: false })).toBe(false);
    expect(offersPaymentLink({ ...order, payment_status: "paid" }, on)).toBe(false);
    expect(offersPaymentLink({ ...order, benefit_receipt_key: "k" }, on)).toBe(false);
    expect(offersPaymentLink({ ...order, status: "cancelled" }, on)).toBe(false);
    expect(offersPaymentLink({ ...order, total: 0 }, on)).toBe(false);
    // A gift card's part is not a transfer: the rest is still to pay.
    expect(offersPaymentLink({ ...order, advance_paid: 10, gift_card_paid: 10 }, on)).toBe(true);
    expect(offersPaymentLink({ ...order, advance_paid: 20 }, on)).toBe(false);
  });

  it("sits on the store's own address", () => {
    const store = { slug: "pura", custom_domain: null };
    expect(payOrderAddress(store, "abc")).toBe("https://pura.boutq.store/pura/pay/abc");
    expect(trackOrderAddress(store, "#1042")).toBe(
      "https://pura.boutq.store/pura/track-order?number=%231042",
    );
    expect(
      paymentLinkMessage({ lang: "ar", storeName: "بيورا", invoiceNumber: 7, url: "https://a.b" }),
    ).toContain("https://a.b");
  });
});
