import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerFn } from "./helpers/server-fn";
import {
  defaultRefundMethod,
  orderCancelled,
  refundFormProblem,
  refundLeft,
  refundMethodsFor,
  refundStateLabel,
  type OrderRefund,
} from "../src/features/orders/lib/refunds";
import { chargeRefundProblem, judgeTapRefund, tapRefundBody } from "../src/lib/payments/tap-refund";

// Money given back on a cancelled order: what is left, how it goes back, and a card refund through
// Tap, which the server checks with Tap before asking for it and records as Tap answered.

const state = vi.hoisted(() => ({ admin: null as unknown, safeguard: vi.fn() }));
vi.mock("@tanstack/react-start", async () =>
  (await import("./helpers/server-fn")).serverFnModule(),
);
vi.mock("../src/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
const adminClient = {
  get supabaseAdmin() {
    return state.admin;
  },
};
vi.mock("../src/integrations/supabase/client.server", () => adminClient);
vi.mock("@/integrations/supabase/client.server", () => adminClient);
const safeguard = { enforceMutationSafeguard: (...args: unknown[]) => state.safeguard(...args) };
vi.mock("../src/lib/impersonation.server", () => safeguard);
vi.mock("@/lib/impersonation.server", () => safeguard);

const { refundOrderToCard } = (await import("../src/lib/order-refund.functions")) as unknown as {
  refundOrderToCard: ServerFn;
};

const refund = (over: Partial<OrderRefund>): OrderRefund => ({
  id: "r",
  amount: 10,
  currency: "BHD",
  method: "cash",
  status: "recorded",
  reference: null,
  note: null,
  failure: null,
  createdAt: "2026-12-06T10:00:00Z",
  ...over,
});

describe("what staff read of a refund", () => {
  it("is offered on a cancelled order only", () => {
    expect(orderCancelled({ fulfillment_status: "CANCELLED" })).toBe(true);
    expect(orderCancelled({ status: "cancelled" })).toBe(true);
    expect(orderCancelled({ status: "confirmed", fulfillment_status: "NEEDS_PACKING" })).toBe(
      false,
    );
  });

  it("leaves what was collected less what is refunded or on its way, never below nothing", () => {
    const order = { advance_paid: "60.000" };
    expect(refundLeft(order, [])).toBe(60);
    expect(
      refundLeft(order, [
        refund({ amount: 20 }),
        refund({ amount: 15, status: "pending" }),
        refund({ amount: 99, status: "failed" }),
      ]),
    ).toBe(25);
    expect(refundLeft(order, [refund({ amount: 70 })])).toBe(0);
  });

  it("goes back the way it came, Tap only for a card paid online", () => {
    const card = { payment_method: "card", payment_gateway_reference: "chg_1" };
    expect(defaultRefundMethod(card)).toBe("tap");
    expect(refundMethodsFor(card)).toContain("tap");
    expect(defaultRefundMethod({ payment_method: "card" })).toBe("card");
    expect(refundMethodsFor({ payment_method: "card" })).not.toContain("tap");
    expect(defaultRefundMethod({ payment_method: "benefit" })).toBe("benefit");
    expect(defaultRefundMethod({ payment_method: "bank_transfer" })).toBe("bank_transfer");
    expect(defaultRefundMethod({ payment_method: "cod" })).toBe("cash");
  });

  it("asks for an amount within what is left", () => {
    expect(refundFormProblem("", 10, "en")).toMatch(/Enter/);
    expect(refundFormProblem("0", 10, "en")).toMatch(/Enter/);
    expect(refundFormProblem("10.001", 10, "en")).toMatch(/more than/);
    expect(refundFormProblem("10", 10, "en")).toBeNull();
  });

  it("says each refund's state", () => {
    expect(refundStateLabel(refund({ status: "pending" }), "en")).toBe("Waiting for Tap");
    expect(refundStateLabel(refund({ status: "failed" }), "en")).toBe("Not refunded");
    expect(refundStateLabel(refund({}), "ar")).toBe("تم");
  });
});

describe("Tap's side of a card refund", () => {
  it("takes only a captured charge in the order's currency with enough left", () => {
    const charge = { status: "CAPTURED", amount: 50, currency: "BHD", amount_refunded: 10 };
    expect(chargeRefundProblem(charge, { amount: 40, currency: "BHD" })).toBeNull();
    expect(chargeRefundProblem(charge, { amount: 40.01, currency: "BHD" })).toMatch(/more than/);
    expect(
      chargeRefundProblem({ ...charge, status: "INITIATED" }, { amount: 1, currency: "BHD" }),
    ).toMatch(/not captured/);
    expect(chargeRefundProblem(charge, { amount: 1, currency: "SAR" })).toMatch(/currency/);
  });

  it("asks for the amount to the fils, naming the order and the refund", () => {
    expect(
      tapRefundBody({
        chargeId: "chg_1",
        amount: 12.3456,
        currency: "bhd",
        reason: "",
        refundId: "r1",
        orderId: "o1",
      }),
    ).toEqual({
      charge_id: "chg_1",
      amount: 12.346,
      currency: "BHD",
      reason: "Order cancelled",
      reference: { merchant: "r1" },
      metadata: { order_id: "o1", refund_id: "r1" },
    });
  });

  it("reads an accepted refund and a refused one", () => {
    expect(judgeTapRefund(200, { id: "re_1", status: "REFUNDED" })).toEqual({
      ok: true,
      id: "re_1",
      status: "REFUNDED",
    });
    expect(judgeTapRefund(200, { id: "re_2", status: "pending" }).ok).toBe(true);
    expect(judgeTapRefund(400, { errors: [{ description: "Charge already refunded" }] })).toEqual({
      ok: false,
      status: null,
      failure: "Charge already refunded",
    });
    expect(judgeTapRefund(500, null)).toMatchObject({
      ok: false,
      failure: "Tap answered HTTP 500",
    });
  });
});

const ORDER = "00000000-0000-4000-8000-0000000000d1";
const REQUEST = "00000000-0000-4000-8000-0000000000e1";
const BEGUN = {
  refund_id: "r-1",
  status: "pending",
  brand_id: "b-1",
  charge_id: "chg_1",
  currency: "BHD",
  amount: 30,
};

function setup(options: { begun?: unknown; beginError?: string; key?: string | null }) {
  const userRpc = vi.fn(async () => ({
    data: options.begun ?? BEGUN,
    error: options.beginError ? { message: options.beginError } : null,
  }));
  const adminRpc = vi.fn(async (name: string) =>
    name === "get_integration_credential_secret"
      ? { data: options.key === null ? [] : [{ api_key: options.key ?? "sk_test" }], error: null }
      : { data: null, error: null },
  );
  state.admin = { rpc: adminRpc };
  const call = () =>
    refundOrderToCard({
      data: { orderId: ORDER, amount: 30, requestId: REQUEST },
      context: { supabase: { rpc: userRpc }, userId: "u-1" },
    });
  const finished = () =>
    adminRpc.mock.calls.find(([name]) => name === "finish_order_tap_refund")?.[1 as never] as
      Record<string, unknown> | undefined;
  return { call, userRpc, adminRpc, finished };
}

function tap(charge: unknown, refundAnswer?: { status: number; body: unknown } | "down") {
  const fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes("/charges/")) {
      return new Response(JSON.stringify(charge), { status: 200 });
    }
    if (refundAnswer === "down") throw new Error("network");
    return new Response(JSON.stringify(refundAnswer?.body ?? {}), {
      status: refundAnswer?.status ?? 200,
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const CAPTURED = { status: "CAPTURED", amount: 60, currency: "BHD" };

describe("refunding an order to its card", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    state.safeguard = vi.fn(async () => undefined);
  });

  it("asks the database first, as the person, and goes no further when it refuses", async () => {
    const s = setup({ beginError: "REFUND_EXCEEDS_PAID" });
    const fetchMock = tap(CAPTURED);
    await expect(s.call()).rejects.toThrow("REFUND_EXCEEDS_PAID");
    expect(s.userRpc).toHaveBeenCalledWith("begin_order_tap_refund", {
      p_order_id: ORDER,
      p_amount: 30,
      p_note: undefined,
      p_request_id: REQUEST,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers a repeated request with what it became, asking Tap nothing", async () => {
    const s = setup({ begun: { ...BEGUN, status: "recorded" } });
    const fetchMock = tap(CAPTURED);
    expect(await s.call()).toEqual({ refundId: "r-1", status: "recorded" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refunds a captured charge and records what Tap said", async () => {
    const s = setup({});
    const fetchMock = tap(CAPTURED, { status: 200, body: { id: "re_9", status: "REFUNDED" } });
    expect(await s.call()).toEqual({ refundId: "r-1", status: "recorded" });
    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ charge_id: "chg_1", amount: 30 });
    expect(s.finished()).toMatchObject({
      p_refund_id: "r-1",
      p_ok: true,
      p_provider_refund_id: "re_9",
    });
  });

  it("frees the amount when Tap refuses or the charge cannot take it", async () => {
    const s = setup({});
    tap(CAPTURED, { status: 400, body: { errors: [{ description: "Insufficient balance" }] } });
    expect(await s.call()).toEqual({
      refundId: "r-1",
      status: "failed",
      failure: "Insufficient balance",
    });
    expect(s.finished()).toMatchObject({ p_ok: false, p_failure: "Insufficient balance" });

    const s2 = setup({});
    const fetchMock = tap({ ...CAPTURED, status: "VOID" });
    expect(await s2.call()).toMatchObject({ status: "failed" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("refunds nothing for a store with no Tap key", async () => {
    const s = setup({ key: null });
    const fetchMock = tap(CAPTURED);
    expect(await s.call()).toMatchObject({ status: "failed" });
    expect(String(s.finished()?.p_failure)).toMatch(/TAP_NOT_CONNECTED/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the amount held when Tap cannot be reached for the refund", async () => {
    const s = setup({});
    tap(CAPTURED, "down");
    await expect(s.call()).rejects.toThrow("TAP_UNREACHABLE");
    expect(s.finished()).toBeUndefined();
  });

  it("refunds nothing while viewing another store", async () => {
    const s = setup({});
    state.safeguard = vi.fn(async () => {
      throw new Error("IMPERSONATION_READ_ONLY");
    });
    const fetchMock = tap(CAPTURED);
    await expect(s.call()).rejects.toThrow("IMPERSONATION_READ_ONLY");
    expect(s.finished()).toMatchObject({ p_ok: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
