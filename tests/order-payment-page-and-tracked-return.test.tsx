import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase, type ServerFn } from "./helpers/server-fn";

// The page a customer pays an order on (the link staff send), and a return asked for from the
// tracking page with no account: both ask the server, which checks the order again itself.

const state = vi.hoisted(() => ({
  fake: undefined as unknown as ReturnType<typeof import("./helpers/server-fn").fakeSupabase>,
  ip: "9.0.0.1",
  upload: vi.fn(async () => "77777777-7777-4777-8777-777777777777"),
}));
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-fn")).serverFnModule(),
);
vi.mock("@tanstack/react-start/server", () => ({
  getRequest: () => ({ headers: new Headers({ "cf-connecting-ip": state.ip }) }),
}));
const admin = vi.hoisted(() => ({
  get supabaseAdmin() {
    return state.fake.supabase;
  },
}));
vi.mock("../src/integrations/supabase/client.server", () => admin);
vi.mock("@/integrations/supabase/client.server", () => admin);
const receipts = vi.hoisted(() => ({ uploadBenefitReceipt: state.upload }));
vi.mock("../src/lib/benefit-receipt", () => receipts);
vi.mock("@/lib/benefit-receipt", () => receipts);
vi.mock("@tanstack/react-router", () => ({ useRouter: () => ({ invalidate: vi.fn() }) }));
const storefront = vi.hoisted(() => ({
  useStorefront: () => ({
    brand: { id: "b1", slug: "pura" },
    lang: "en",
    settings: { benefit_account_number: "BH00TEST" },
    t: (_ar: string, en: string) => en,
  }),
  formatPrice: (amount: number, currency: string) => `${currency} ${amount.toFixed(3)}`,
}));
vi.mock("../src/lib/storefront-context", () => storefront);
vi.mock("@/lib/storefront-context", () => storefront);

const pay = (await vi.importActual("../src/lib/order-payment-link.functions")) as {
  getOrderPayment: ServerFn;
  sendOrderReceipt: ServerFn;
};
const receipt = (await vi.importActual("../src/lib/order-receipt.functions")) as {
  trackOrder: ServerFn;
  requestTrackedReturn: ServerFn;
};
const { OrderPaymentPage } =
  await import("../src/features/order-payment/components/OrderPaymentPage");

const TOKEN = "22222222-2222-4222-8222-222222222222";
const LINE = "33333333-3333-4333-8333-333333333333";
const RECEIPT = "77777777-7777-4777-8777-777777777777";
const link = { slug: "pura", token: TOKEN };
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

beforeEach(() => {
  vi.clearAllMocks();
  state.ip = `9.0.0.${Math.floor(Math.random() * 1e9)}`;
});

describe("what the payment page is told", () => {
  const store = (due: unknown, benefit = true, order: unknown = undefined) => {
    state.fake = fakeSupabase({
      rows: {
        orders:
          order === undefined
            ? { id: "o1", brand_id: "b1", invoice_number: 1042, total: 40, currency: "BHD" }
            : order,
        business_settings: { currency: "BHD", benefit_enabled: benefit },
      },
      rpc: { order_payment_link_due: due, attach_order_transfer_receipt: { ok: true } },
    });
  };
  const read = () => pay.getOrderPayment({ data: link, context: {} });

  it("is the amount and the number, never who the customer is", async () => {
    store({ state: "open", due: 20, part: true });
    const answer = await read();
    expect(answer).toMatchObject({ state: "open", due: 20, part: true, total: 40, number: 1042 });
    expect(Object.keys(answer as object).sort()).toEqual(
      ["currency", "due", "number", "numberFormat", "part", "state", "total"].sort(),
    );
  });

  it("is nothing for an unknown link or a store that stopped taking transfers", async () => {
    store({ state: "open", due: 20 }, true, null);
    expect(await read()).toBeNull();
    store({ state: "open", due: 20 }, false);
    expect(await read()).toBeNull();
    store({ state: "paid" }, false);
    expect(await read()).toMatchObject({ state: "paid", due: 0 });
  });

  it("hands the receipt over by the link, a few times an hour at most", async () => {
    store({ state: "open", due: 20 });
    const send = () => pay.sendOrderReceipt({ data: { ...link, receiptId: RECEIPT }, context: {} });
    expect(await send()).toEqual({ ok: true });
    expect(state.fake.supabase.rpc).toHaveBeenCalledWith("attach_order_transfer_receipt", {
      p_invoice_token: TOKEN,
      p_receipt_id: RECEIPT,
    });
    for (let i = 0; i < 9; i += 1) await send();
    expect(await send()).toEqual({ ok: false, code: "limited" });
  });
});

describe("the payment page", () => {
  const payment = {
    state: "open" as const,
    due: 20,
    part: true,
    total: 40,
    currency: "BHD",
    number: 1042,
    numberFormat: {},
  };

  it("asks for the receipt, then says it is being checked", async () => {
    state.fake = fakeSupabase({
      rows: { orders: { id: "o1", brand_id: "b1" } },
      rpc: { attach_order_transfer_receipt: { ok: true } },
    });
    const { container } = render(<OrderPaymentPage payment={payment} token={TOKEN} />);
    expect(screen.getByText("BHD 20.000")).toBeTruthy();
    expect(screen.getByText(/BHD 40.000/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send the receipt" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Attach/);
    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [new File(["x"], "r.png", { type: "image/png" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send the receipt" }));
    await waitFor(() => expect(screen.getByText("We have your receipt")).toBeTruthy());
    expect(state.upload).toHaveBeenCalledTimes(1);
  });

  it("has nothing to pay on a paid or a cancelled order", () => {
    render(<OrderPaymentPage payment={{ ...payment, state: "paid", due: 0 }} token={TOKEN} />);
    expect(screen.getByText("This order is paid")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send the receipt" })).toBeNull();
  });
});

describe("a return with no account", () => {
  const opened = { slug: "pura", number: "1042", phone: "39950016" };
  const store = ({
    delivered = 2,
    policy = { return_window_days: 7 } as unknown,
    requests = [] as unknown[],
  } = {}) => {
    state.fake = fakeSupabase({
      rows: {
        brands: { id: "b1", slug: "pura" },
        business_settings: { brand_id: "b1", brands: { slug: "pura" } },
        orders: {
          id: "o1",
          brand_id: "b1",
          invoice_number: 1042,
          created_at: daysAgo(30),
          delivered_at: daysAgo(delivered),
          status: "completed",
          fulfillment_status: "COMPLETED",
          currency: "BHD",
          total: 40,
          customer_phone_snapshot: "+973 3995 0016",
          customers: null,
          order_items: [{ id: LINE, description: "Abaya", quantity: 1, unit_price: 40 }],
        },
        brand_return_policies: policy,
        order_parcels: [
          {
            number: 1,
            carrier: "DHL",
            tracking_number: "77",
            tracking_url: null,
            created_at: daysAgo(3),
          },
        ],
        return_requests: requests,
      },
      rpc: { rpc_create_return_request: { success: true, return_number: "RET-1" } },
    });
  };
  const ask = (patch: Record<string, unknown> = {}) =>
    receipt.requestTrackedReturn({
      data: {
        ...opened,
        lines: [{ id: LINE, quantity: 1 }],
        reason: "size",
        compensation: "exchange",
        ...patch,
      },
      context: {},
    });

  it("shows the parcels and the store's days, counted from the hand-over", async () => {
    store();
    expect(await receipt.trackOrder({ data: opened, context: {} })).toMatchObject({
      found: true,
      receipt: {
        parcels: [{ number: 1, carrier: "DHL", trackingNumber: "77" }],
        returns: { days: 7 },
      },
    });
    store({ policy: null });
    expect(await receipt.trackOrder({ data: opened, context: {} })).toMatchObject({
      receipt: { returns: null },
    });
  });

  it("shows the existing request after expiry and prevents reallocating its pieces", async () => {
    const requests = [
      {
        return_number: "RET-1",
        status: "approved",
        return_items: [{ order_item_id: LINE, quantity: 1 }],
      },
    ];
    store({ requests });
    expect(await receipt.trackOrder({ data: opened, context: {} })).toMatchObject({
      found: true,
      receipt: {
        returns: { eligibleLines: [] },
        returnRequests: [{ number: "RET-1", status: "approved" }],
      },
    });
    expect(await ask()).toEqual({ ok: false, code: "asked" });
    store({ delivered: 20, requests });
    expect(await receipt.trackOrder({ data: opened, context: {} })).toMatchObject({
      receipt: { returnRequests: [{ number: "RET-1", status: "approved" }] },
    });
  });

  it("is taken with the number and the phone, and refused without them or too late", async () => {
    store();
    expect(await ask()).toEqual({ ok: true, number: "RET-1" });
    expect(await ask({ phone: "39950099" })).toEqual({ ok: false, code: "failed" });
    expect(await ask({ phone: "+96539950016" })).toEqual({ ok: false, code: "failed" });
    expect(await ask({ lines: [{ id: LINE, quantity: 2 }] })).toEqual({ ok: false, code: "asked" });
    store({ delivered: 9 });
    expect(await ask()).toEqual({ ok: false, code: "late" });
    store({ policy: null });
    expect(await ask()).toEqual({ ok: false, code: "late" });
    expect(state.fake.supabase.rpc).not.toHaveBeenCalled();
  });
});
