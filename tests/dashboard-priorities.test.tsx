import { InventoryInsights } from "../src/features/inventory/components/InventoryInsights";
import { OperationsIntelligence } from "../src/features/orders/components/OperationsIntelligence";
import { CustomerIntelligence } from "../src/features/customers/components/CustomerIntelligence";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { operationalIntelligence } from "../src/features/orders/lib/operational-intelligence";
import { stockIntelligence } from "../src/features/inventory/lib/stock-intelligence";
import { customerIntelligence } from "../src/features/customers/lib/customer-intelligence";
import { buildCustomerCrmStats } from "../src/lib/commerce-metrics";
import { composeOverviewRows } from "../src/lib/reporting-compose";
import { dashboardCurrencyRow } from "../src/features/dashboard/lib/dashboard-figures";
import { priorityRecommendations } from "../src/features/dashboard/lib/priority-recommendations";

const reads = vi.hoisted(() => ({ calls: [] as boolean[] }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: (options: { enabled: boolean }) => {
    reads.calls.push(options.enabled);
    return { isSuccess: options.enabled, isError: false, data: [], refetch: vi.fn() };
  },
}));
vi.mock("../src/lib/data/customers", () => ({ customersQueries: { audience: () => ({}) } }));
vi.mock("@/lib/data/customers", () => ({ customersQueries: { audience: () => ({}) } }));
vi.mock("../src/lib/data/orders", () => ({ ordersQueries: { customerMetrics: () => ({}) } }));
vi.mock("@/lib/data/orders", () => ({ ordersQueries: { customerMetrics: () => ({}) } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
  }: {
    children: React.ReactNode;
    to: string;
    search?: Record<string, unknown>;
  }) => (
    <a href={to} data-search={JSON.stringify(search)}>
      {children}
    </a>
  ),
}));
const { DashboardPriorities } =
  await import("../src/features/dashboard/components/DashboardPriorities");

const now = new Date("2026-12-28T12:00:00Z");
const order = {
  id: "o1",
  status: "confirmed",
  fulfillment_method: "delivery",
  fulfillment_status: "DELIVERY_FAILED",
  payment_status: "paid",
  payment_method: "card",
  total: 20,
  advance_paid: 20,
  created_at: "2026-12-10T00:00:00Z",
  stage_changed_at: "2026-12-20T00:00:00Z",
  requested_date: "2026-12-25",
  order_items: [],
};
const money = (currency: string, net: number, expenses: number) =>
  composeOverviewRows({
    overview: [{ currency, net_merch_sales: net, expenses }],
    returns: [],
    cogs: [],
    fees: [],
    incubatorSummary: [],
  })[0];

describe("priority recommendation rules", () => {
  it("prioritizes actual delivery exceptions, returns and stock risk before financial and customer opportunities", () => {
    const operations = operationalIntelligence([order], {
      now,
      productionStages: true,
      timezone: "Asia/Bahrain",
    });
    const stock = stockIntelligence({
      products: [{ id: "p", is_active: true }],
      variants: [
        { id: "v", product_id: "p", stock_main: 0, created_at: "2025-01-01", cost_price: 5 },
      ],
      orders: [{ created_at: "2026-12-20", order_items: [{ variant_id: "v", quantity: 45 }] }],
      now,
      canViewCosts: false,
    });
    const sales = [
      {
        customer_id: "c",
        total: 300,
        status: "confirmed",
        payment_status: "paid",
        created_at: "2026-08-01",
      },
    ];
    const customers = customerIntelligence(
      ["c"],
      buildCustomerCrmStats(sales, now.getTime()),
      sales,
      now.getTime(),
    );
    const actions = priorityRecommendations({
      operations,
      stock,
      customers,
      finance: money("BHD", 10, 20),
      returns: 2,
    });
    expect(actions.map((a) => a.kind)).toEqual([
      "deliveryIssues",
      "missed",
      "returns",
      "waiting",
      "stockRisk",
      "recordedLoss",
      "inactiveVip",
    ]);
    expect(actions.find((a) => a.kind === "recordedLoss")?.amount).toBe(10);
    expect(priorityRecommendations({})).toEqual([]);
  });
  it("never combines currency groups or treats a failed result as zero", () => {
    const sar = money("SAR", 1000, 20);
    expect(dashboardCurrencyRow([sar], "BHD")?.net_merchandise_after_returns).toBe(0);
    expect(dashboardCurrencyRow([sar], "SAR")).toBe(sar);
    expect(dashboardCurrencyRow(undefined, "BHD")).toBeUndefined();
  });
});

describe("dashboard priorities", () => {
  const query = (data: unknown, error = false) => ({
    data,
    isSuccess: !error,
    isError: error,
    refetch: vi.fn(),
  });
  const props = {
    brandId: "b1",
    slug: "pura",
    lang: "en" as const,
    days: 30 as const,
    canViewFinancials: false,
    mayOrders: true,
    mayInventory: true,
    mayCustomers: true,
    productionStages: true,
    lowStock: 20,
    appointments: 0,
    isCatalog: false,
    data: {
      businessSettings: query({}),
      ordersQ: query([order]),
      productsQ: query(undefined, true),
      variantsQ: query([]),
      pendingReturnsQ: query(2),
      reportingOverviewQ: query([]),
      accountingRow: money("BHD", 1, 5000),
      currency: "BHD",
    } as unknown as Parameters<typeof DashboardPriorities>[0]["data"],
  };
  it("preserves valid operations on failed inventory reads, hides financial data, and deep links to the real panel", () => {
    reads.calls.length = 0;
    render(<DashboardPriorities {...props} />);
    const deliveryLink = screen.getByText("Resolve delivery failures").closest("a");
    expect(deliveryLink).toHaveAttribute(
      "data-search",
      JSON.stringify({ insight: "deliveryIssues" }),
    );
    expect(screen.getByText("Inspect pending returns")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("inventory");
    expect(screen.queryByText("Review low-stock products")).not.toBeInTheDocument();
    expect(screen.queryByText("Review recorded operating loss")).not.toBeInTheDocument();
    expect(reads.calls).toEqual([false, false]);
    fireEvent.click(screen.getByRole("button", { name: "Check customer retention" }));
    expect(reads.calls.slice(-2)).toEqual([true, true]);
  });
  it("never makes customer history reads available without permission", () => {
    reads.calls.length = 0;
    render(
      <DashboardPriorities
        {...props}
        mayCustomers={false}
        mayOrders={false}
        mayInventory={false}
        canViewFinancials={true}
      />,
    );
    expect(screen.queryByText("Check customer retention")).not.toBeInTheDocument();
    expect(screen.queryByText("Resolve delivery failures")).not.toBeInTheDocument();
    expect(screen.getByText("Review recorded operating loss").closest("a")).toHaveAttribute(
      "data-search",
      JSON.stringify({ days: 30 }),
    );
    expect(reads.calls).toEqual([false, false]);
  });
});

describe("priority destinations", () => {
  it("opens stock, operations and customer panels on the chosen groups", () => {
    const inventory = render(
      <InventoryInsights
        products={[]}
        variants={[]}
        sales={[]}
        state="ready"
        initialTab="slow"
        canViewCosts={false}
        currency="BHD"
        lang="en"
        onEdit={vi.fn()}
      />,
    );
    expect(inventory.container.querySelector("details")?.open).toBe(true);
    expect(screen.getByRole("button", { name: /Slow-moving/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    inventory.unmount();
    const operations = render(
      <OperationsIntelligence
        orders={[]}
        state="ready"
        productionStages={true}
        timezone="Asia/Bahrain"
        lang="en"
        initialGroup="deliveryIssues"
        onOpen={vi.fn()}
        onRetry={vi.fn()}
      />,
    );
    expect(operations.container.querySelector("details")?.open).toBe(true);
    expect(screen.getByRole("button", { name: /Delivery exceptions/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    operations.unmount();
    const customers = render(
      <CustomerIntelligence
        insight={customerIntelligence([], new Map(), [])}
        customers={[]}
        stats={new Map()}
        isAr={false}
        initialSegment="inactiveRepeat"
        onOpen={vi.fn()}
      />,
    );
    expect(customers.container.querySelector("details")?.open).toBe(true);
    expect(screen.getByRole("button", { name: /Inactive repeat buyers/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
