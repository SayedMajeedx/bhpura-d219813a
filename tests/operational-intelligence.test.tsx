import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import {
  missedRequestedWindow,
  operationalIntelligence,
  type OperationsOrder,
} from "../src/features/orders/lib/operational-intelligence";
import { OperationsIntelligence } from "../src/features/orders/components/OperationsIntelligence";

const now = new Date("2026-12-28T12:00:00Z"); // 15:00 in Bahrain
const day = 86_400_000;
const ago = (days: number) => new Date(now.getTime() - days * day).toISOString();
const order = (id: string, fields: Partial<OperationsOrder> = {}): OperationsOrder => ({
  id,
  invoice_number: 100,
  created_at: ago(20),
  stage_changed_at: ago(6),
  updated_at: ago(0),
  total: 20,
  advance_paid: 20,
  status: "confirmed",
  payment_status: "paid",
  payment_method: "card",
  fulfillment_method: "delivery",
  fulfillment_status: "NEEDS_PACKING",
  order_items: [],
  ...fields,
});
const calculate = (orders: OperationsOrder[], timezone: string | null = "Asia/Bahrain") =>
  operationalIntelligence(orders, { now, productionStages: true, timezone });

describe("operational intelligence", () => {
  it("uses the recorded workshop stage, not later notes, and counts only explicit custom pieces", () => {
    const result = calculate([
      order("ready"),
      order("waiting", {
        order_items: [
          { location: "custom", quantity: 3 },
          { location: "main", quantity: 2 },
        ],
      }),
      order("workshop", {
        fulfillment_status: "SENT_TO_TAILOR",
        order_items: [{ location: "custom", quantity: 2 }],
      }),
      order("returned-workshop", { fulfillment_status: "RECEIVED_FROM_TAILOR" }),
      order("courier", { fulfillment_status: "OUT_FOR_DELIVERY" }),
      order("pickup", { fulfillment_method: "pickup", fulfillment_status: "READY_FOR_PICKUP" }),
      order("draft", { status: "draft" }),
      order("historical", { status: "archived_historical" }),
      order("abandoned", { status: "pending", payment_status: "unpaid", advance_paid: 0 }),
      order("refunded", { payment_status: "refunded" }),
      order("future-booking", {
        fulfillment_method: "appointment",
        bookings: [{ starts_at: ago(-2) }],
      }),
      order("receipt", {
        payment_method: "benefit",
        payment_status: "unpaid",
        status: "pending_verification",
        advance_paid: 0,
        benefit_receipt_key: "recorded",
      }),
      order("no-receipt", {
        payment_method: "benefit",
        payment_status: "unpaid",
        status: "pending_verification",
        advance_paid: 0,
      }),
      order("failed-delivery", { fulfillment_status: "DELIVERY_FAILED" }),
    ]);
    expect(result.groups.workshop.map((o) => o.id)).toEqual(["waiting", "workshop"]);
    expect(result.workshopPieces).toBe(5);
    expect(result.groups.preparation.map((o) => o.id)).toEqual(["ready", "returned-workshop"]);
    expect(result.groups.handover.map((o) => o.id)).toEqual(["courier", "pickup"]);
    expect(result.groups.deliveryIssues.map((o) => o.id)).toEqual(["failed-delivery"]);
    expect(result.groups.waiting).toHaveLength(8);
    expect(result.groups.waiting.every((o) => o.waitingDays === 6)).toBe(true);
    expect(result.groups.waiting.every((o) => o.late)).toBe(true);
  });

  it("uses the store timezone and actual requested window, not a fabricated deadline", () => {
    expect(
      missedRequestedWindow(
        { requested_date: "2026-12-28", requested_slot: "11:00-14:00" },
        now,
        "Asia/Bahrain",
      ),
    ).toBe(true);
    expect(missedRequestedWindow({ requested_date: "2026-12-28" }, now, "Asia/Bahrain")).toBe(
      false,
    );
    expect(missedRequestedWindow({ requested_date: "2026-12-27" }, now, "Asia/Bahrain")).toBe(true);
    expect(missedRequestedWindow({ requested_date: "2026-02-30" }, now, "Asia/Bahrain")).toBeNull();
    expect(
      missedRequestedWindow(
        { requested_date: "2026-12-28", requested_slot: "invalid" },
        now,
        "Asia/Bahrain",
      ),
    ).toBeNull();
    const orders = [
      order("late", { requested_date: "2026-12-27" }),
      order("today", { requested_date: "2026-12-28" }),
      order("missing"),
      order("cancelled", { status: "cancelled", requested_date: "2026-12-01" }),
      order("pickup", {
        fulfillment_method: "pickup",
        requested_date: "2026-12-28",
        requested_slot: "11:00-14:00",
      }),
    ];
    expect(calculate(orders).groups.missed.map((o) => o.id)).toEqual(["late", "pickup"]);
    expect(calculate(orders, null).groups.missed).toEqual([]);
  });

  it("reports recorded delivery performance without assuming completed or missing dates were deliveries", () => {
    const completed = { status: "completed", fulfillment_status: "DELIVERED" };
    const result = calculate([
      order("on-time", {
        ...completed,
        created_at: ago(5),
        delivered_at: ago(3),
        requested_date: "2026-12-25",
      }),
      order("late", {
        ...completed,
        created_at: ago(5),
        delivered_at: ago(1),
        requested_date: "2026-12-25",
      }),
      order("undated", { ...completed, created_at: ago(4), completed_at: ago(2) }),
      order("old", { ...completed, created_at: ago(40), delivered_at: ago(31) }),
      order("pickup", { ...completed, fulfillment_method: "pickup", delivered_at: ago(2) }),
      order("invalid", { ...completed, created_at: ago(-1), delivered_at: ago(1) }),
    ]);
    expect(result.deliveries).toBe(2);
    expect(result.completedWithoutDeliveryTime).toBe(1);
    expect(result.measuredLeadTime).toBe(2);
    expect(result.averageLeadDays).toBe(3);
    expect(result.scheduledDeliveries).toBe(2);
    expect(result.onTimeRate).toBe(50);
    expect(calculate([]).averageLeadDays).toBeNull();
    expect(calculate([]).onTimeRate).toBeNull();
  });
});

describe("operational intelligence panel", () => {
  const onOpen = vi.fn();
  const onRetry = vi.fn();
  const props = {
    orders: [],
    state: "ready" as const,
    productionStages: true,
    timezone: "Asia/Bahrain",
    lang: "en" as const,
    onOpen,
    onRetry,
  };
  it("shows unavailable data and retries, not zero counts", () => {
    const { container } = render(<OperationsIntelligence {...props} state="failed" />);
    container.querySelector("details")!.open = true;
    expect(screen.getByRole("alert")).toHaveTextContent("Cannot calculate insights");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Recorded deliveries/)).not.toBeInTheDocument();
  });
  it("opens the actual flagged order with the store's formatted order number", () => {
    const { container } = render(
      <OperationsIntelligence
        {...props}
        numberFormat={{ order_number_prefix: "PL-", order_number_digits: 5 }}
        orders={[order("real-id", { created_at: "2000-01-01", stage_changed_at: "2000-01-01" })]}
      />,
    );
    container.querySelector("details")!.open = true;
    fireEvent.click(screen.getByRole("button", { name: "PL-00100" }));
    expect(onOpen).toHaveBeenCalledWith("real-id");
  });
});
