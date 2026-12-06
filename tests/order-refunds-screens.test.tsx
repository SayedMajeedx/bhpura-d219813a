import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The refund card on a cancelled order's page (migration 20270106100000): what was paid, refunded
// and left, a refund recorded or sent to the card through Tap, and an admin settling one Tap left
// waiting.

const state = vi.hoisted(() => ({
  refunds: [] as Array<Record<string, unknown>>,
  admin: false,
  record: vi.fn(async (..._args: unknown[]) => ({})),
  resolve: vi.fn(async (..._args: unknown[]) => ({})),
  toCard: vi.fn(async (..._args: unknown[]) => ({ refundId: "r9", status: "recorded" })),
  confirm: vi.fn(async () => true),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: state.toastSuccess, error: state.toastError } }));
const ordersData = vi.hoisted(() => ({
  refundKeys: { forOrder: (b: string, o: string) => ["refunds", b, o] },
  refundQueries: {
    forOrder: (b: string, o: string, enabled = true) => ({
      queryKey: ["refunds", b, o],
      queryFn: async () => state.refunds,
      enabled,
    }),
  },
  recordOrderRefund: state.record,
  resolvePendingRefund: state.resolve,
  invalidateOrders: vi.fn(async () => undefined),
}));
vi.mock("../src/lib/data/orders", () => ordersData);
vi.mock("@/lib/data/orders", () => ordersData);
const card = vi.hoisted(() => ({ refundOrderToCard: state.toCard }));
vi.mock("../src/lib/order-refund.functions", () => card);
vi.mock("@/lib/order-refund.functions", () => card);
const confirm = vi.hoisted(() => ({ confirmDialog: state.confirm }));
vi.mock("../src/components/ui/confirm-dialog", () => confirm);
vi.mock("@/components/ui/confirm-dialog", () => confirm);
const logs = vi.hoisted(() => ({ invalidateActivityLogs: vi.fn() }));
vi.mock("../src/lib/data/activity-logs", () => logs);
vi.mock("@/lib/data/activity-logs", () => logs);
const profile = vi.hoisted(() => ({ useProfileOptional: () => ({ isAdmin: state.admin }) }));
vi.mock("../src/lib/profile-context", () => profile);
vi.mock("@/lib/profile-context", () => profile);

import { OrderRefundCard } from "../src/features/orders/components/OrderRefundCard";
import type { Order } from "../src/features/orders/types";

const ID = "11111111-1111-4111-8111-111111111111";
const order = (patch: Record<string, unknown> = {}) =>
  ({
    id: ID,
    status: "cancelled",
    fulfillment_status: "CANCELLED",
    payment_method: "benefit",
    payment_gateway_reference: null,
    advance_paid: 40,
    currency: "BHD",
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

const card$ = (o: Order) =>
  wrap(<OrderRefundCard order={o} brandId="b1" lang="en" onChanged={vi.fn()} />);

beforeEach(() => {
  vi.clearAllMocks();
  state.refunds = [];
  state.admin = false;
});

describe("the refund card", () => {
  it("is not drawn on an open order or a cancelled one that took nothing", async () => {
    const open = card$(order({ status: "confirmed", fulfillment_status: "NEEDS_PACKING" }));
    await new Promise((r) => setTimeout(r, 20));
    expect(open.container.textContent).toBe("");
    open.unmount();
    const nothing = card$(order({ advance_paid: 0 }));
    await new Promise((r) => setTimeout(r, 20));
    expect(nothing.container.textContent).toBe("");
  });

  it("records a refund given back by the store, the way it came in", async () => {
    card$(order());
    fireEvent.click(await screen.findByRole("button", { name: /^Refund$/ }));
    expect(screen.getByLabelText(/Amount/)).toHaveValue("40.000");
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "15" } });
    fireEvent.change(screen.getByLabelText(/Reference/), { target: { value: "TX-77" } });
    fireEvent.click(screen.getByRole("button", { name: "Record the refund" }));
    await waitFor(() => expect(state.record).toHaveBeenCalled());
    expect(state.record.mock.calls[0][0]).toMatchObject({
      orderId: ID,
      amount: 15,
      method: "benefit",
      reference: "TX-77",
    });
    expect(state.toCard).not.toHaveBeenCalled();
  });

  it("refuses more than is left before asking anyone", async () => {
    state.refunds = [
      { id: "r1", amount: 30, currency: "BHD", method: "cash", status: "recorded", createdAt: "x" },
    ];
    card$(order());
    expect(await screen.findByText(/Refunded BHD 30.000 · Left BHD 10.000/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Refund$/ }));
    fireEvent.change(screen.getByLabelText(/Amount/), { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Record the refund" }));
    expect(await screen.findByText("That is more than is left to refund.")).toBeTruthy();
    expect(state.record).not.toHaveBeenCalled();
  });

  it("sends a card order's refund to Tap", async () => {
    card$(order({ payment_method: "card", payment_gateway_reference: "chg_1" }));
    fireEvent.click(await screen.findByRole("button", { name: /^Refund$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Refund to the card" }));
    await waitFor(() => expect(state.toCard).toHaveBeenCalled());
    expect(state.toCard.mock.calls[0][0]).toMatchObject({ data: { orderId: ID, amount: 40 } });
    expect(state.record).not.toHaveBeenCalled();
  });

  it("offers only an admin the settling of a refund Tap left waiting", async () => {
    state.refunds = [
      { id: "r2", amount: 40, currency: "BHD", method: "tap", status: "pending", createdAt: "x" },
    ];
    const staff = card$(order({ payment_method: "card", payment_gateway_reference: "chg_1" }));
    expect(await screen.findByText("Waiting for Tap")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Refunded in Tap" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Refund$/ })).toBeNull();
    staff.unmount();

    state.admin = true;
    card$(order({ payment_method: "card", payment_gateway_reference: "chg_1" }));
    fireEvent.click(await screen.findByRole("button", { name: "Refunded in Tap" }));
    await waitFor(() => expect(state.resolve).toHaveBeenCalledWith("r2", true));
  });
});
