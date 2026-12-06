import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A delivery that could not be made, on the staff's side (migration 20270105100000): the order
// page's delivery card, sending it again with a courier, the order page's "Pack & Assign" asking
// for the courier, and the public API's status words moved through set_order_stage.

const state = vi.hoisted(() => ({
  attempts: [] as Array<Record<string, unknown>>,
  setStage: vi.fn(async (..._args: unknown[]) => ({})),
  recordFailed: vi.fn(async (..._args: unknown[]) => ({ attempt: 1 })),
  confirm: vi.fn(async () => true),
  log: vi.fn(async () => undefined),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: state.toastSuccess, error: state.toastError } }));
const ordersData = vi.hoisted(() => ({
  deliveryAttemptKeys: { forOrder: (b: string, o: string) => ["attempts", b, o] },
  deliveryAttemptQueries: {
    forOrder: (b: string, o: string, enabled = true) => ({
      queryKey: ["attempts", b, o],
      queryFn: async () => state.attempts,
      enabled,
    }),
  },
  setOrderStage: state.setStage,
  recordFailedDelivery: state.recordFailed,
  invalidateOrders: vi.fn(async () => undefined),
}));
vi.mock("../src/lib/data/orders", () => ordersData);
vi.mock("@/lib/data/orders", () => ordersData);
const confirm = vi.hoisted(() => ({ confirmDialog: state.confirm }));
vi.mock("../src/components/ui/confirm-dialog", () => confirm);
vi.mock("@/components/ui/confirm-dialog", () => confirm);
const activity = vi.hoisted(() => ({ logActivity: state.log }));
vi.mock("../src/lib/activity-log", () => activity);
vi.mock("@/lib/activity-log", () => activity);
const logs = vi.hoisted(() => ({ invalidateActivityLogs: vi.fn() }));
vi.mock("../src/lib/data/activity-logs", () => logs);
vi.mock("@/lib/data/activity-logs", () => logs);
const couriers = vi.hoisted(() => ({
  useBrandCouriers: () => ({
    data: [{ id: "c1", name: "Ali", email: "ali@x", phone: null }],
  }),
}));
vi.mock("../src/features/orders/hooks/use-brand-couriers", () => couriers);
vi.mock("@/features/orders/hooks/use-brand-couriers", () => couriers);
const brandContext = vi.hoisted(() => ({ useBrand: () => ({ id: "b1", slug: "pura" }) }));
vi.mock("../src/lib/brand-context", () => brandContext);
vi.mock("@/lib/brand-context", () => brandContext);
const numbers = vi.hoisted(() => ({ useOrderNumberFormat: () => null }));
vi.mock("../src/hooks/use-order-number", () => numbers);
vi.mock("@/hooks/use-order-number", () => numbers);

import { OrderDeliveryCard } from "../src/features/orders/components/OrderDeliveryCard";
import { AssignCourierButton } from "../src/features/orders/components/AssignCourierButton";
import {
  attemptLine,
  canRecordFailure,
  failureFormProblem,
} from "../src/features/orders/lib/delivery-failure";
import { apiStatusStage } from "../src/lib/order-stage-rules";
import { moveOrderStageForApi } from "../src/lib/public-api/order-stage.server";
import type { Order } from "../src/features/orders/types";

const ID = "11111111-1111-4111-8111-111111111111";
const order = (patch: Record<string, unknown> = {}) =>
  ({
    id: ID,
    fulfillment_method: "delivery",
    fulfillment_status: "DELIVERY_FAILED",
    status: "shipped",
    assigned_to: "c1",
    delivery_notes: null,
    ...patch,
  }) as unknown as Order;

const wrap = (node: React.ReactNode) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      {node}
    </QueryClientProvider>,
  );

beforeEach(() => {
  state.attempts = [];
  Object.values(state).forEach((v) => typeof v === "function" && "mockClear" in v && v.mockClear());
  state.confirm.mockResolvedValue(true);
});

describe("the rules", () => {
  it("records a failure only on a delivery on its way", () => {
    expect(canRecordFailure({ fulfillment_status: "OUT_FOR_DELIVERY" })).toBe(true);
    expect(
      canRecordFailure({ fulfillment_status: "SHIPPED", fulfillment_method: "delivery" }),
    ).toBe(true);
    expect(canRecordFailure({ fulfillment_status: "ASSIGNED" })).toBe(false);
    expect(canRecordFailure({ fulfillment_status: "SHIPPED", fulfillment_method: "pickup" })).toBe(
      false,
    );
  });

  it("asks for a reason, and for words when it is another one", () => {
    expect(failureFormProblem(null, "", "en")).toMatch(/Choose why/);
    expect(failureFormProblem("other", " ", "ar")).toBe("اكتب السبب.");
    expect(failureFormProblem("refused", "", "en")).toBeNull();
  });

  it("writes an attempt in the reader's words", () => {
    const attempt = {
      id: "a",
      reason: "wrong_address",
      note: "No block",
      courierId: null,
      createdAt: "",
    };
    expect(attemptLine(attempt, 2, "en")).toBe("Attempt 2: Wrong or incomplete address · No block");
    expect(attemptLine(attempt, 1, "ar")).toBe("المحاولة 1: العنوان خاطئ أو ناقص · No block");
  });

  it("reads the public API's status words as stages, and nothing else", () => {
    expect(apiStatusStage("Delivered")).toBe("COMPLETED");
    expect(apiStatusStage("confirmed")).toBe("NEEDS_PACKING");
    expect(apiStatusStage("PACKING")).toBe("PACKING");
    expect(apiStatusStage("lost_in_space")).toBeNull();
    expect(apiStatusStage("")).toBeNull();
  });
});

describe("the public API's status change", () => {
  const fakeDb = (error: unknown = null) => {
    const rpc = vi.fn(async () => ({ error }));
    const single = vi.fn(async () => ({ data: { id: ID, status: "packing" } }));
    const chain = { select: () => chain, eq: () => chain, single };
    return { rpc, from: vi.fn(() => chain) };
  };

  it("moves the stage through set_order_stage as the store, and answers the order", async () => {
    const db = fakeDb();
    const moved = await moveOrderStageForApi(db, "b1", ID, "packing");
    expect(db.rpc).toHaveBeenCalledWith("set_order_stage", {
      p_order_id: ID,
      p_stage: "PACKING",
      p_options: { brand_id: "b1" },
    });
    expect(moved).toEqual({ ok: true, stage: "PACKING", updated: { id: ID, status: "packing" } });
  });

  it("refuses an unknown word, and says why a move is refused", async () => {
    const db = fakeDb();
    expect(await moveOrderStageForApi(db, "b1", ID, "teleported")).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(db.rpc).not.toHaveBeenCalled();
    expect(
      await moveOrderStageForApi(fakeDb({ message: "ORDER_UNPAID: unpaid" }), "b1", ID, "shipped"),
    ).toMatchObject({ ok: false, status: 409, details: { code: "ORDER_UNPAID" } });
    expect(
      await moveOrderStageForApi(fakeDb({ message: "ORDER_NOT_FOUND" }), "b1", ID, "shipped"),
    ).toMatchObject({ ok: false, status: 404 });
  });
});

describe("the order page's delivery card", () => {
  it("lists the attempts and takes the parcel back to the store, off the courier", async () => {
    state.attempts = [
      {
        id: "a1",
        reason: "not_home",
        note: null,
        courierId: "c1",
        createdAt: "2026-12-06T10:00:00Z",
      },
    ];
    const changed = vi.fn();
    wrap(<OrderDeliveryCard order={order()} brandId="b1" lang="en" onChanged={changed} />);
    expect(await screen.findByText(/Attempt 1: Customer not home or not answering/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back at the store" }));
    await waitFor(() =>
      expect(state.setStage).toHaveBeenCalledWith(ID, "NEEDS_PACKING", { courierId: null }),
    );
    expect(changed).toHaveBeenCalled();
  });

  it("lets staff record a failed delivery for a store that delivers itself", async () => {
    wrap(
      <OrderDeliveryCard
        order={order({ fulfillment_status: "SHIPPED" })}
        brandId="b1"
        lang="en"
        onChanged={vi.fn()}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Couldn't deliver" }));
    fireEvent.click(screen.getByRole("radio", { name: "Customer refused the order" }));
    fireEvent.click(screen.getByRole("button", { name: "Record failed delivery" }));
    await waitFor(() => expect(state.recordFailed).toHaveBeenCalledWith(ID, "refused", ""));
  });

  it("draws nothing for an order not yet out, or one collected in the store", async () => {
    const { container } = wrap(
      <>
        <OrderDeliveryCard
          order={order({ fulfillment_status: "PACKING" })}
          brandId="b1"
          lang="en"
          onChanged={vi.fn()}
        />
        <OrderDeliveryCard
          order={order({ fulfillment_method: "pickup", fulfillment_status: "READY_FOR_PICKUP" })}
          brandId="b1"
          lang="en"
          onChanged={vi.fn()}
        />
      </>,
    );
    await waitFor(() => expect(container.textContent).toBe(""));
  });
});

describe("assigning a courier from the order page", () => {
  it("asks which courier, and hands the order to them", async () => {
    const done = vi.fn();
    wrap(
      <AssignCourierButton
        order={order({ fulfillment_status: "NEEDS_PACKING", assigned_to: null })}
        brandId="b1"
        lang="en"
        title="Pack and assign the order"
        onDone={done}
      >
        Pack & Assign
      </AssignCourierButton>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pack & Assign" }));
    expect(await screen.findByText("Pack and assign the order")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Assign" }));
    await waitFor(() =>
      expect(state.setStage).toHaveBeenCalledWith(ID, "ASSIGNED", { courierId: null }),
    );
    expect(done).toHaveBeenCalled();
  });

  it("sends it again with the courier who had it", async () => {
    wrap(
      <AssignCourierButton
        order={order()}
        brandId="b1"
        lang="en"
        title="Send the order again"
        onDone={vi.fn()}
      >
        Send again
      </AssignCourierButton>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Assign" }));
    await waitFor(() =>
      expect(state.setStage).toHaveBeenCalledWith(ID, "ASSIGNED", { courierId: "c1" }),
    );
  });
});
