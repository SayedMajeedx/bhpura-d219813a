import { beforeEach, describe, expect, it, vi } from "vitest";

const supabaseAdmin = {
  auth: { getUser: vi.fn() },
  from: vi.fn(),
  rpc: vi.fn(),
};

vi.mock("../src/integrations/supabase/client.server", () => ({ supabaseAdmin }));

import { Route as OrderStatusRoute } from "../src/routes/api.orders.status";
import { Route as CreateTapChargeRoute } from "../src/routes/api.public.payments.create-tap-charge";
import { buildTapIdempotentReference } from "../src/routes/api.public.payments.create-tap-charge";
import { Route as TapRedirectRoute } from "../src/routes/api.public.payments.tap-redirect";

type Handler = (context: { request: Request }) => Promise<Response>;

/** The bookings lookup of orderChargePlan: the order's booking deposit, if any. */
function bookingDeposit(depositAmount: number | null) {
  const maybeSingle = vi.fn().mockResolvedValue({
    data: depositAmount === null ? null : { deposit_amount: depositAmount },
    error: null,
  });
  const eq2 = vi.fn().mockReturnValue({ maybeSingle });
  const eq1 = vi.fn().mockReturnValue({ eq: eq2 });
  return { select: vi.fn().mockReturnValue({ eq: eq1 }) };
}

function handler(route: unknown, method: "GET" | "POST" | "PATCH"): Handler {
  return (route as any).options.server.handlers[method];
}

describe("server route security regressions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("builds stable, tenant-unique Tap idempotency references within the gateway limit", async () => {
    const first = await buildTapIdempotentReference(
      "brand-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "order-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "checkout-key-that-can-be-arbitrarily-long-".repeat(4),
    );
    const retry = await buildTapIdempotentReference(
      "brand-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "order-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "checkout-key-that-can-be-arbitrarily-long-".repeat(4),
    );
    const otherBrand = await buildTapIdempotentReference(
      "brand-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      "order-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "checkout-key-that-can-be-arbitrarily-long-".repeat(4),
    );
    const otherOrder = await buildTapIdempotentReference(
      "brand-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      "order-bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      "checkout-key-that-can-be-arbitrarily-long-".repeat(4),
    );

    expect(first).toBe(retry);
    expect(first).not.toBe(otherBrand);
    expect(first).not.toBe(otherOrder);
    expect(first).toMatch(/^bq_[a-f0-9]+$/);
    expect(first.length).toBeLessThanOrEqual(50);
  });

  it("rejects an order mutation with no bearer token before database access", async () => {
    const response = await handler(
      OrderStatusRoute,
      "PATCH",
    )({
      request: new Request("https://example.test/api/orders/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: "order-1", payment_status: "paid" }),
      }),
    });

    expect(response.status).toBe(401);
    expect(supabaseAdmin.auth.getUser).not.toHaveBeenCalled();
    expect(supabaseAdmin.from).not.toHaveBeenCalled();
  });

  // Who may move an order, of which store, and a courier only to "on the way": the database's
  // set_order_stage holds them now (tests/order-stage-function-migration.test.ts); the route hands
  // the request to it as the person who sent it (tests/orders-bulk-payment-courier.test.tsx).

  it("refuses to set a payment status: a transfer is approved and a balance collected, each recording its amount", async () => {
    supabaseAdmin.auth.getUser.mockResolvedValue({
      data: { user: { id: "admin-1" } },
      error: null,
    });
    const profileMaybeSingle = vi.fn().mockResolvedValue({
      data: { role: "admin", status: "active", brand_id: "brand-1", permissions: [] },
      error: null,
    });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "order-1",
        brand_id: "brand-1",
        status: "pending",
        payment_status: "unpaid",
        payment_method: "benefit",
        fulfillment_method: "delivery",
        fulfillment_status: "ON_HOLD",
        total: 30,
        advance_paid: 0,
        assigned_to: null,
      },
      error: null,
    });
    const updateSpy = vi.fn(() => {
      throw new Error("A payment status must not be written by this route");
    });
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: table === "profiles" ? profileMaybeSingle : orderMaybeSingle,
        }),
      }),
      update: updateSpy,
    }));

    for (const body of [
      { id: "order-1", payment_status: "paid", admin_override: true },
      { id: "order-1", payment_status: "paid", fulfillment_status: "READY_FOR_PICKUP" },
      { id: "order-1", payment_status: "refunded" },
    ]) {
      const response = await handler(
        OrderStatusRoute,
        "PATCH",
      )({
        request: new Request("https://example.test/api/orders/status", {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: "Bearer valid-token" },
          body: JSON.stringify(body),
        }),
      });
      expect(response.status).toBe(400);
      expect(((await response.json()) as { error: string }).error).toContain(
        "approving the transfer",
      );
    }
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("rejects a Tap redirect whose verified metadata targets another order", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({
      data: { slug: "shop" },
      error: null,
    });
    const brandEq = vi.fn().mockReturnValue({ maybeSingle: brandMaybeSingle });
    const brandSelect = vi.fn().mockReturnValue({ eq: brandEq });
    supabaseAdmin.from.mockImplementation((table: string) => {
      if (table === "brands") return { select: brandSelect };
      throw new Error(`Unexpected table access: ${table}`);
    });
    supabaseAdmin.rpc.mockResolvedValue({
      data: [{ api_key: "test-key" }],
      error: null,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "CAPTURED",
            metadata: { order_id: "different-order", brand_id: "brand-1" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await handler(
      TapRedirectRoute,
      "GET",
    )({
      request: new Request(
        "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
      ),
    });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("metadata verification failure");
    expect(supabaseAdmin.from).toHaveBeenCalledTimes(1);
  });

  it("rejects a Tap redirect when the verified charge is not the order's stored reference", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({
      data: { slug: "shop" },
      error: null,
    });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", payment_gateway_reference: "chg_expected" },
      error: null,
    });
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi
          .fn()
          .mockReturnValue(
            table === "brands"
              ? { maybeSingle: brandMaybeSingle }
              : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
          ),
      }),
      update: vi.fn(() => {
        throw new Error("Mismatched payment must not update the order");
      }),
      delete: vi.fn(() => {
        throw new Error("Mismatched payment must not delete the order");
      }),
    }));
    supabaseAdmin.rpc.mockResolvedValue({
      data: [{ api_key: "test-key" }],
      error: null,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "CAPTURED",
            amount: 12.5,
            currency: "BHD",
            metadata: { order_id: "order-1", brand_id: "brand-1" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await handler(
      TapRedirectRoute,
      "GET",
    )({
      request: new Request(
        "https://example.test/api/public/payments/tap-redirect?tap_id=chg_attacker&order_id=order-1&brand_id=brand-1",
      ),
    });

    expect(response.status).toBe(400);
    expect(await response.text()).toContain("reference verification failure");
  });

  it("rejects a Tap charge whose amount or currency differs from the persisted order", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({ data: { slug: "shop" }, error: null });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", total: 12.5, currency: "BHD", payment_gateway_reference: "chg_1" },
      error: null,
    });
    const updateSpy = vi.fn();
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi
          .fn()
          .mockReturnValue(
            table === "brands"
              ? { maybeSingle: brandMaybeSingle }
              : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
          ),
      }),
      update: updateSpy,
    }));
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));

    for (const charge of [
      { amount: 1.0, currency: "BHD" },
      { amount: 12.5, currency: "USD" },
    ]) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              status: "CAPTURED",
              ...charge,
              metadata: { order_id: "order-1", brand_id: "brand-1" },
            }),
            { status: 200 },
          ),
        ),
      );
      const response = await handler(
        TapRedirectRoute,
        "GET",
      )({
        request: new Request(
          "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
        ),
      });
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("verification failure");
    }
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it("takes only a booking's deposit and records the rest as due", async () => {
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", total: 12.5, currency: "BHD", payment_gateway_reference: "chg_1" },
      error: null,
    });
    const updateEqBrand = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({ eq: updateEqBrand }),
    });
    supabaseAdmin.from.mockImplementation((table: string) =>
      table === "bookings"
        ? bookingDeposit(3.75)
        : {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }),
                maybeSingle: vi.fn().mockResolvedValue({ data: { slug: "shop" }, error: null }),
              }),
            }),
            update,
          },
    );
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));
    const redirect = (amount: number) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              status: "CAPTURED",
              amount,
              currency: "BHD",
              metadata: { order_id: "order-1", brand_id: "brand-1" },
            }),
            { status: 200 },
          ),
        ),
      );
      return handler(
        TapRedirectRoute,
        "GET",
      )({
        request: new Request(
          "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
        ),
      });
    };

    // The full total is not what this order's charge should be.
    expect((await redirect(12.5)).status).toBe(400);
    expect(update).not.toHaveBeenCalled();

    expect((await redirect(3.75)).status).toBe(302);
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith("reconcile_verified_tap_order", {
      p_order_id: "order-1",
      p_brand_id: "brand-1",
      p_charge_id: "chg_1",
      p_verified_status: "CAPTURED",
      p_verified_amount: 3.75,
      p_verified_currency: "BHD",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("returns 500 instead of reporting payment success when the order update fails", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({
      data: { slug: "shop" },
      error: null,
    });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", total: 12.5, currency: "BHD", payment_gateway_reference: "chg_1" },
      error: null,
    });
    const updateEqBrand = vi.fn().mockResolvedValue({ error: { message: "write failed" } });
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi
          .fn()
          .mockReturnValue(
            table === "brands"
              ? { maybeSingle: brandMaybeSingle }
              : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
          ),
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({ eq: updateEqBrand }),
      }),
    }));
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? null
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: name === "reconcile_verified_tap_order" ? { message: "write failed" } : null,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "CAPTURED",
            amount: 12.5,
            currency: "BHD",
            metadata: { order_id: "order-1", brand_id: "brand-1" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await handler(
      TapRedirectRoute,
      "GET",
    )({
      request: new Request(
        "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
      ),
    });

    expect(response.status).toBe(500);
    expect(await response.text()).toContain("order update failed");
  });

  it("retains the order and reports pending for a transient Tap status", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({
      data: { slug: "shop" },
      error: null,
    });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", total: 12.5, currency: "BHD", payment_gateway_reference: "chg_1" },
      error: null,
    });
    const deleteOrder = vi.fn(() => {
      throw new Error("Payment redirect must never delete an order");
    });
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi
          .fn()
          .mockReturnValue(
            table === "brands"
              ? { maybeSingle: brandMaybeSingle }
              : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
          ),
      }),
      delete: deleteOrder,
    }));
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "INITIATED",
            amount: 12.5,
            currency: "BHD",
            metadata: { order_id: "order-1", brand_id: "brand-1" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await handler(
      TapRedirectRoute,
      "GET",
    )({
      request: new Request(
        "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
      ),
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("payment_error=pending");
    expect(deleteOrder).not.toHaveBeenCalled();
    expect(supabaseAdmin.rpc).not.toHaveBeenCalledWith("sync_order_stock", expect.anything());
  });

  it("cancels a terminally failed Tap order and releases its reservation", async () => {
    const brandMaybeSingle = vi.fn().mockResolvedValue({ data: { slug: "shop" }, error: null });
    const orderMaybeSingle = vi.fn().mockResolvedValue({
      data: { id: "order-1", total: 12.5, currency: "BHD", payment_gateway_reference: "chg_1" },
      error: null,
    });
    const updateEqBrand = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({ eq: updateEqBrand }),
    });
    supabaseAdmin.from.mockImplementation((table: string) => ({
      select: vi.fn().mockReturnValue({
        eq: vi
          .fn()
          .mockReturnValue(
            table === "brands"
              ? { maybeSingle: brandMaybeSingle }
              : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
          ),
      }),
      update,
    }));
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: "DECLINED",
            amount: 12.5,
            currency: "BHD",
            metadata: { order_id: "order-1", brand_id: "brand-1" },
          }),
          { status: 200 },
        ),
      ),
    );

    const response = await handler(
      TapRedirectRoute,
      "GET",
    )({
      request: new Request(
        "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
      ),
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toContain("payment_error=failed");
    expect(supabaseAdmin.rpc).toHaveBeenCalledWith(
      "reconcile_verified_tap_order",
      expect.objectContaining({ p_verified_status: "DECLINED", p_charge_id: "chg_1" }),
    );
    expect(update).not.toHaveBeenCalled();
    expect(supabaseAdmin.rpc).not.toHaveBeenCalledWith("sync_order_stock", expect.anything());
  });

  it.each([
    ["pickup", null, "fulfillment=pickup&channel=email"],
    ["digital", "whatsapp", "fulfillment=digital&channel=whatsapp"],
  ])(
    "builds the success redirect from persisted %s fulfillment details",
    async (fulfillmentMethod, digitalChannel, expectedSearch) => {
      const brandMaybeSingle = vi.fn().mockResolvedValue({
        data: { slug: "shop" },
        error: null,
      });
      const orderMaybeSingle = vi.fn().mockResolvedValue({
        data: {
          id: "order-1",
          total: 12.5,
          currency: "BHD",
          payment_gateway_reference: "chg_1",
          fulfillment_method: fulfillmentMethod,
          digital_delivery_channel: digitalChannel,
        },
        error: null,
      });
      const updateEqBrand = vi.fn().mockResolvedValue({ error: null });
      supabaseAdmin.from.mockImplementation((table: string) => ({
        select: vi.fn().mockReturnValue({
          eq: vi
            .fn()
            .mockReturnValue(
              table === "brands"
                ? { maybeSingle: brandMaybeSingle }
                : { eq: vi.fn().mockReturnValue({ maybeSingle: orderMaybeSingle }) },
            ),
        }),
        update: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({ eq: updateEqBrand }),
        }),
      }));
      supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
        data:
          name === "reconcile_verified_tap_order"
            ? true
            : name === "order_advance_due"
              ? null
              : [{ api_key: "test-key" }],
        error: null,
      }));
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(
            JSON.stringify({
              status: "CAPTURED",
              amount: 12.5,
              currency: "BHD",
              metadata: { order_id: "order-1", brand_id: "brand-1" },
            }),
            { status: 200 },
          ),
        ),
      );

      const response = await handler(
        TapRedirectRoute,
        "GET",
      )({
        request: new Request(
          "https://example.test/api/public/payments/tap-redirect?tap_id=chg_1&order_id=order-1&brand_id=brand-1",
        ),
      });

      expect(response.status).toBe(302);
      expect(response.headers.get("Location")).toBe(
        `/shop/thank-you/order-1?payment=success&${expectedSearch}`,
      );
      expect(supabaseAdmin.rpc).not.toHaveBeenCalledWith("sync_order_stock", expect.anything());
    },
  );

  it("rejects a paid or non-card order before calling Tap", async () => {
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: "order-1",
        brand_id: "brand-1",
        payment_method: "cod",
        payment_status: "unpaid",
        status: "pending",
      },
      error: null,
    });
    const thirdEq = vi.fn().mockReturnValue({ maybeSingle });
    const secondEq = vi.fn().mockReturnValue({ eq: thirdEq });
    const firstEq = vi.fn().mockReturnValue({ eq: secondEq });
    supabaseAdmin.from.mockReturnValue({ select: vi.fn().mockReturnValue({ eq: firstEq }) });
    const tapFetch = vi.fn();
    vi.stubGlobal("fetch", tapFetch);

    const response = await handler(
      CreateTapChargeRoute,
      "POST",
    )({
      request: new Request("https://example.test/api/public/payments/create-tap-charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: "order-1",
          brandId: "brand-1",
          confirmationToken: "confirmation-1",
        }),
      }),
    });

    expect(response.status).toBe(409);
    expect(tapFetch).not.toHaveBeenCalled();
  });

  it("uses a stable Tap idempotency reference and ignores caller redirect URLs", async () => {
    supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
      data:
        name === "reconcile_verified_tap_order"
          ? true
          : name === "order_advance_due"
            ? null
            : [{ api_key: "test-key" }],
      error: null,
    }));
    const order = {
      id: "order-1",
      brand_id: "brand-1",
      total: 12.5,
      payment_method: "card",
      payment_status: "unpaid",
      status: "pending",
      payment_gateway_reference: null,
      idempotency_key: "checkout-1",
      customers: { name: "Test Buyer", phone: "33333333", email: "buyer@example.test" },
    };
    const fetchOrder = vi.fn().mockResolvedValue({ data: order, error: null });
    const orderEq3 = vi.fn().mockReturnValue({ maybeSingle: fetchOrder });
    const orderEq2 = vi.fn().mockReturnValue({ eq: orderEq3 });
    const orderEq1 = vi.fn().mockReturnValue({ eq: orderEq2 });

    const persistSingle = vi.fn().mockResolvedValue({
      data: { payment_gateway_reference: "chg_1" },
      error: null,
    });
    const persistSelect = vi.fn().mockReturnValue({ maybeSingle: persistSingle });
    const persistIs = vi.fn().mockReturnValue({ select: persistSelect });
    const persistEq2 = vi.fn().mockReturnValue({ is: persistIs });
    const persistEq1 = vi.fn().mockReturnValue({ eq: persistEq2 });
    const update = vi.fn().mockReturnValue({ eq: persistEq1 });
    supabaseAdmin.from.mockImplementation((table: string) =>
      // The order pays for no booking: the charge is the order's total.
      table === "bookings"
        ? bookingDeposit(null)
        : { select: vi.fn().mockReturnValue({ eq: orderEq1 }), update },
    );

    const tapFetch = vi.fn().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            id: "chg_1",
            transaction: { url: "https://tap.test/checkout/chg_1" },
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", tapFetch);
    await import("../src/integrations/supabase/client.server");

    const makeRequest = () =>
      new Request("https://example.test/api/public/payments/create-tap-charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: "order-1",
          brandId: "brand-1",
          confirmationToken: "confirmation-1",
          redirectUrl: "https://attacker.example/collect",
        }),
      });
    const response = await handler(CreateTapChargeRoute, "POST")({ request: makeRequest() });
    const duplicateResponse = await handler(
      CreateTapChargeRoute,
      "POST",
    )({
      request: makeRequest(),
    });

    expect(response.status).toBe(200);
    expect(duplicateResponse.status).toBe(200);
    const tapRequest = JSON.parse(String(tapFetch.mock.calls[0]?.[1]?.body));
    const concurrentTapRequest = JSON.parse(String(tapFetch.mock.calls[1]?.[1]?.body));
    expect(tapRequest.reference.idempotent).toBe(
      await buildTapIdempotentReference("brand-1", "order-1", "checkout-1"),
    );
    expect(concurrentTapRequest.reference.idempotent).toBe(tapRequest.reference.idempotent);
    expect(tapRequest.redirect.url).toBe(
      "https://example.test/api/public/payments/tap-redirect?order_id=order-1&brand_id=brand-1",
    );
    expect(tapRequest.redirect.url).not.toContain("attacker.example");
    expect(update).toHaveBeenCalledWith({ payment_gateway_reference: "chg_1" });
  });

  describe("paying again on an order that had a card payment", () => {
    /** An order with a charge already, and a gateway that answers for it. */
    const retry = async (charge: Record<string, unknown>, over: Record<string, unknown> = {}) => {
      supabaseAdmin.rpc.mockImplementation(async (name: string) => ({
        data: name === "order_advance_due" ? null : [{ api_key: "test-key" }],
        error: null,
      }));
      const order = {
        id: "order-1",
        brand_id: "brand-1",
        total: 40,
        gift_card_paid: 10,
        advance_paid: 10,
        payment_method: "card",
        payment_status: "partially_paid",
        status: "pending",
        payment_gateway_reference: "chg_old",
        idempotency_key: "checkout-1",
        customers: { name: "Buyer", phone: "33333333", email: "b@example.test" },
        ...over,
      };
      const filters: unknown[][] = [];
      const chain = (data: unknown) => {
        const link: Record<string, unknown> = {};
        for (const name of ["select", "eq", "is"])
          link[name] = vi.fn((...args: unknown[]) => {
            filters.push([name, ...args]);
            return link;
          });
        link.maybeSingle = vi.fn().mockResolvedValue({ data, error: null });
        return link;
      };
      const update = vi.fn(() => chain({ payment_gateway_reference: "chg_new" }));
      supabaseAdmin.from.mockImplementation((table: string) =>
        table === "bookings" ? bookingDeposit(null) : { ...chain(order), update },
      );
      const tapFetch = vi.fn(async (_url: string, init: RequestInit) =>
        Response.json(
          init.method === "GET"
            ? { metadata: { order_id: "order-1", brand_id: "brand-1" }, ...charge }
            : { id: "chg_new", transaction: { url: "https://tap.test/new" } },
        ),
      );
      vi.stubGlobal("fetch", tapFetch);
      const response = await handler(
        CreateTapChargeRoute,
        "POST",
      )({
        request: new Request("https://example.test/api/public/payments/create-tap-charge", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            orderId: "order-1",
            brandId: "brand-1",
            confirmationToken: "confirmation-1",
          }),
        }),
      });
      const posts = tapFetch.mock.calls.filter(([, init]) => init.method === "POST");
      return { response, body: await response.json(), posts, update, filters };
    };

    it("starts a new charge in place of one that ended without paying", async () => {
      const dead = { status: "DECLINED", transaction: { url: "https://tap.test/old" } };
      const { body, posts, update, filters } = await retry(dead);
      expect(body).toEqual({ redirectUrl: "https://tap.test/new" });
      const sent = JSON.parse(String(posts[0][1].body));
      // What the gift card left, under a reference the gateway has not answered yet.
      expect(sent.amount).toBe(30);
      expect(sent.reference.idempotent).not.toBe(
        await buildTapIdempotentReference("brand-1", "order-1", "checkout-1"),
      );
      expect(update).toHaveBeenCalledWith({ payment_gateway_reference: "chg_new" });
      // Only over the failed one: a payment another tab started meanwhile is never replaced.
      expect(filters).toContainEqual(["eq", "payment_gateway_reference", "chg_old"]);
    });

    it("continues one still open and settles one already paid, charging nothing new", async () => {
      const open = await retry({
        status: "INITIATED",
        transaction: { url: "https://tap.test/old" },
      });
      expect(open.body).toEqual({ redirectUrl: "https://tap.test/old" });
      expect(open.posts).toHaveLength(0);
      const paid = await retry({ status: "CAPTURED", transaction: { url: "x" } });
      expect(paid.body.redirectUrl).toContain("/api/public/payments/tap-redirect?");
      expect(paid.body.redirectUrl).toContain("tap_id=chg_old");
      expect(paid.posts).toHaveLength(0);
    });

    it("charges nothing for another order's payment, or for an order that was cancelled", async () => {
      const foreign = await retry({ status: "FAILED", metadata: { order_id: "other" } });
      expect(foreign.response.status).toBe(409);
      expect(foreign.posts).toHaveLength(0);
      const closed = await retry({}, { status: "cancelled", payment_status: "failed" });
      expect(closed.body.code).toBe("PAYMENT_ORDER_CLOSED");
      expect(closed.posts).toHaveLength(0);
    });
  });

  it("requires the checkout confirmation token before database or gateway access", async () => {
    const tapFetch = vi.fn();
    vi.stubGlobal("fetch", tapFetch);

    const response = await handler(
      CreateTapChargeRoute,
      "POST",
    )({
      request: new Request("https://example.test/api/public/payments/create-tap-charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: "order-1", brandId: "brand-1" }),
      }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "PAYMENT_REQUEST_INVALID" });
    expect(supabaseAdmin.from).not.toHaveBeenCalled();
    expect(supabaseAdmin.rpc).not.toHaveBeenCalled();
    expect(tapFetch).not.toHaveBeenCalled();
  });

  it("rejects cross-site browser requests before database or gateway access", async () => {
    const response = await handler(
      CreateTapChargeRoute,
      "POST",
    )({
      request: new Request("https://example.test/api/public/payments/create-tap-charge", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://attacker.example",
          "Sec-Fetch-Site": "cross-site",
        },
        body: JSON.stringify({
          orderId: "order-1",
          brandId: "brand-1",
          confirmationToken: "confirmation-1",
        }),
      }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "PAYMENT_ORIGIN_FORBIDDEN" });
    expect(supabaseAdmin.from).not.toHaveBeenCalled();
  });

  it("does not expose thrown internal error details", async () => {
    supabaseAdmin.from.mockImplementation(() => {
      throw new Error("database-secret-detail");
    });

    const response = await handler(
      CreateTapChargeRoute,
      "POST",
    )({
      request: new Request("https://example.test/api/public/payments/create-tap-charge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: "order-1",
          brandId: "brand-1",
          confirmationToken: "confirmation-1",
        }),
      }),
    });

    const body = await response.text();
    expect(response.status).toBe(500);
    expect(body).toContain("PAYMENT_INTERNAL_ERROR");
    expect(body).not.toContain("database-secret-detail");
  });
});
