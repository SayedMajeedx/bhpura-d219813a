import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { buildCustomerCrmStats, resolveCustomerSegmentBadge } from "../src/lib/commerce-metrics";
import {
  customerIntelligence,
  customerProfileMetrics,
} from "../src/features/customers/lib/customer-intelligence";
import { CustomerIntelligence } from "../src/features/customers/components/CustomerIntelligence";

const NOW = Date.parse("2026-12-28T12:00:00Z");
const order = (id: string, days: number, total = 20, extra = {}) => ({
  customer_id: id,
  created_at: new Date(NOW - days * 86_400_000).toISOString(),
  total,
  currency: "BHD",
  status: "confirmed",
  payment_status: "paid",
  ...extra,
});
const orders = [
  order("vip", 100, 300),
  order("vip", 75),
  order("inactive", 100),
  order("inactive", 70),
  order("single", 80),
  order("tooLate", 150),
  order("tooLate", 80),
  order("recent", 5),
  order("recent", 2, 20, { status: "draft" }),
  order("young", 15),
  order("young", 3),
  order("old", 200),
  order("old", 40),
  order("deleted", 100),
  order("deleted", 90),
  order("uncertain", 90),
  order("uncertain", 5, 20, { created_at: "bad" }),
];
const customerIds = ["vip", "inactive", "single", "tooLate", "recent", "young", "old", "uncertain"];
const stats = buildCustomerCrmStats(orders, NOW, "BHD");

describe("customer purchase intelligence", () => {
  it("uses only valid store-currency orders for the profile average and totals", () => {
    const result = customerProfileMetrics(
      [
        order("c", 1, 20),
        order("c", 2, 40, { currency: "BHD", payment_status: "partially_paid", advance_paid: 10 }),
        order("c", 3, 1000, { currency: "USD" }),
        order("c", 4, 500, { status: "cancelled" }),
        order("c", -1, 800),
      ],
      "c",
      "BHD",
      NOW,
    );
    expect(result.crm?.totalOrders).toBe(3);
    expect(result.totalSpent).toBe(60);
    expect(result.totalPaid).toBe(30);
    expect(result.pendingCollection).toBe(30);
    expect(result.aov).toBe(30);
    expect(result.hasExcludedOrders).toBe(true);
  });

  it("uses mature first-purchase cohorts, excludes missing customers, and flags inactive VIPs separately", () => {
    const result = customerIntelligence(customerIds, stats, orders, NOW);
    expect(result.cohortBuyers).toBe(4);
    expect(result.cohortRepeatBuyers).toBe(2);
    expect(result.secondPurchaseRate).toBe(50);
    expect(result.opportunities.inactiveVip).toEqual(["vip"]);
    expect(result.opportunities.inactiveRepeat).toEqual(["inactive", "tooLate"]);
    expect(result.opportunities.firstTime).toEqual(["recent"]);
    expect(result.buyers).toBe(7);
    expect(result.repeatBuyers).toBe(5);
  });

  it("agrees with the list when the profile buyer has only one old order", () => {
    expect(
      resolveCustomerSegmentBadge({
        totalOrders: 1,
        lifetimeSpend: 20,
        lastOrderDate: orders.find((o) => o.customer_id === "single")?.created_at,
        nowMs: NOW,
      }).segment,
    ).toBe("one_time");
    expect(stats.get("single")?.badge).toBe("One-time");
  });

  it("returns unknown rather than zero when no buyer has had a full 60 days", () => {
    expect(customerIntelligence(["recent"], stats, orders, NOW).secondPurchaseRate).toBeNull();
  });

  it("excludes abandoned/refunded records, and never mixes currency totals or applies BHD VIP thresholds to SAR", () => {
    const rows = [
      order("c", 5, 40, { currency: "SAR" }),
      order("c", 6, 40, { currency: "SAR" }),
      order("c", 7, 40, { currency: "SAR" }),
      order("c", 9, 5000, { currency: "USD" }),
      ...[
        "draft",
        "pending",
        "pending_verification",
        "failed",
        "returned",
        "refunded",
        "archived_historical",
      ].map((status) => order("c", 1, 5000, { status })),
      order("c", 1, 5000, { payment_status: "refunded" }),
      order("c", -5, 5000),
    ];
    const result = buildCustomerCrmStats(rows, NOW, "SAR").get("c");
    expect(result?.totalOrders).toBe(4);
    expect(result?.lifetimeSpend).toBe(120);
    expect(result?.totalPaid).toBe(120);
    expect(result?.badge).toBe("Regular");
    expect(
      resolveCustomerSegmentBadge({
        totalOrders: 4,
        lifetimeSpend: 120,
        currency: "SAR",
        nowMs: NOW,
      }).segment,
    ).toBe("repeat");
  });

  it("opens the customer record and never labels an opted-out contact as eligible", () => {
    const onOpen = vi.fn();
    const insight = customerIntelligence(customerIds, stats, orders, NOW);
    const { container } = render(
      <CustomerIntelligence
        insight={insight}
        customers={customerIds.map((id) => ({
          id,
          name: id,
          phone: "97339000000",
          marketing_consent: true,
          opted_out_at: id === "vip" ? "2026-12-01" : null,
        }))}
        stats={stats}
        isAr={false}
        onOpen={onOpen}
      />,
    );
    container.querySelector("details")!.open = true;
    expect(screen.getByText("50%")).toBeInTheDocument();
    expect(
      screen.getByText("0 / 1 meet existing marketing eligibility rules. No messages are sent."),
    ).toBeInTheDocument();
    expect(screen.getByText(/Not marketing eligible/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "vip" }));
    expect(onOpen).toHaveBeenCalledWith("vip");
    fireEvent.click(screen.getByRole("button", { name: /Recent first-time buyers/ }));
    expect(screen.getByRole("button", { name: "recent" })).toBeInTheDocument();
  });
});
