import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A home page per staff role (part B of docs/offers-overview-and-staff-homes-plan.md, the
// ease-of-use review of 2026-11-28): staff without the owner's finances opened on a page of sales
// counts and KPI cards, with their own work below the fold on a phone. The same address now opens
// on "Today's work" for them; the owner's dashboard is unchanged.

const client = { supabase: { from: vi.fn(), rpc: vi.fn() } };
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);

const NOW = new Date("2026-11-29T10:00:00Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

const order = (over: Record<string, unknown> = {}) => ({
  id: "o1",
  invoice_number: 1042,
  created_at: daysAgo(6),
  updated_at: daysAgo(4),
  stage_changed_at: daysAgo(4),
  currency: "BHD",
  total: 72.5,
  advance_paid: 72.5,
  status: "confirmed",
  fulfillment_status: "unfulfilled",
  fulfillment_method: "delivery",
  payment_status: "paid",
  payment_method: "card",
  benefit_receipt_key: null,
  customer_name_snapshot: "Mariam",
  customers: { name: "Mariam" },
  bookings: [],
  order_items: [{ id: "l1", product_id: "p1", variant_id: "v1", quantity: 1, unit_price: 72.5 }],
  ...over,
});

const PRESETS = {
  full: [
    "manage_orders",
    "manage_inventory",
    "manage_customers",
    "manage_settings",
    "view_financials",
  ],
  sales: ["manage_orders", "manage_customers"],
  inventory: ["manage_inventory", "manage_orders"],
  finance: ["view_financials", "manage_orders"],
};

// ── The page's data, mocked ──────────────────────────────────────────────────────────────────

const data = { orders: [] as unknown[], returns: 0, ordersFail: false };
const q = (key: string, value: () => unknown) => (brandId: string) => ({
  queryKey: [key, brandId],
  queryFn: async () => value(),
});
const reads: string[] = [];
const mock = (path: string, factory: () => object) => {
  vi.doMock(`../src/lib/data/${path}`, factory);
  vi.doMock(`@/lib/data/${path}`, factory);
};
mock("orders", () => ({
  ordersKeys: { all: (b: string) => ["orders", b] },
  ordersQueries: {
    dashboard: q("orders-dashboard", () => {
      reads.push("orders");
      if (data.ordersFail) throw new Error("unreachable");
      return data.orders;
    }),
    variantSales: q("variant-sales", () => []),
  },
}));
mock("returns", () => ({ returnsQueries: { pendingCount: q("returns", () => data.returns) } }));
mock("business-settings", () => ({
  businessSettingsQueries: { detail: q("settings", () => ({ low_stock_threshold: 5 })) },
}));
mock("catalog", () => ({
  catalogKeys: { products: (b: string) => ["p", b], variants: (b: string) => ["v", b] },
  catalogQueries: { products: q("products", () => []), variants: q("variants", () => []) },
}));
mock("stock-counts", () => ({ stockCountQueries: { list: q("stock-counts", () => []) } }));
mock("reporting", () => ({
  reportingQueries: new Proxy(
    {},
    {
      get: () => () => {
        reads.push("reporting");
        return { queryKey: ["reporting"], queryFn: async () => [] };
      },
    },
  ),
}));

const stub = (name: string) => () => <div data-testid={name} />;
const stubs = {
  outreach: { OutreachDashboardLine: stub("outreach") },
  reviews: { ReviewRequestQueue: stub("reviews") },
  bookings: { BookingsGlanceCard: stub("bookings") },
};
vi.mock("../src/features/outreach/components/OutreachDashboardLine", () => stubs.outreach);
vi.mock("@/features/outreach/components/OutreachDashboardLine", () => stubs.outreach);
vi.mock("../src/components/dashboard/ReviewRequestQueue", () => stubs.reviews);
vi.mock("@/components/dashboard/ReviewRequestQueue", () => stubs.reviews);
vi.mock("../src/features/bookings/components/BookingsGlanceCard", () => stubs.bookings);
vi.mock("@/features/bookings/components/BookingsGlanceCard", () => stubs.bookings);
const realtime = { useRealtimeInvalidate: () => undefined };
vi.mock("../src/hooks/use-realtime-invalidate", () => realtime);
vi.mock("@/hooks/use-realtime-invalidate", () => realtime);
const orderNumber = { useOrderNumber: () => (n: number) => `#${n}` };
vi.mock("../src/hooks/use-order-number", () => orderNumber);
vi.mock("@/hooks/use-order-number", () => orderNumber);
const store = { modules: { stock: true, bookings: false, made_to_order: false } };
const storeProfile = { useAdminStoreProfile: () => ({ profile: { modules: store.modules } }) };
vi.mock("../src/hooks/use-store-profile", () => storeProfile);
vi.mock("@/hooks/use-store-profile", () => storeProfile);
const addons = { useAddons: () => ({ isInstalled: () => false }) };
vi.mock("../src/components/addons/AddonsProvider", () => addons);
vi.mock("@/components/addons/AddonsProvider", () => addons);
const lang = { value: "en" as "ar" | "en" };
const i18n = { useI18n: () => ({ lang: lang.value }) };
vi.mock("../src/lib/i18n", () => i18n);
vi.mock("@/lib/i18n", () => i18n);
const brand = { useBrand: () => ({ id: "b1", slug: "pura", name_en: "Pura", name_ar: "بيورا" }) };
vi.mock("../src/lib/brand-context", () => brand);
vi.mock("@/lib/brand-context", () => brand);
const person = { perms: PRESETS.sales as string[] };
const profileCtx = {
  useProfile: () => ({
    profile: { role: "staff", status: "active", permissions: person.perms },
    hasPermission: (p: string) => person.perms.includes(p),
  }),
};
vi.mock("../src/lib/profile-context", () => profileCtx);
vi.mock("@/lib/profile-context", () => profileCtx);
const router = {
  Link: ({
    to,
    params,
    search,
    children,
    className,
  }: {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
    children: React.ReactNode;
    className?: string;
  }) => {
    let href = to;
    for (const [k, v] of Object.entries(params ?? {})) href = href.replace(`$${k}`, v);
    const query = search ? `?${new URLSearchParams(search)}` : "";
    return (
      <a href={`${href}${query}`} className={className}>
        {children}
      </a>
    );
  },
};
vi.mock("@tanstack/react-router", () => router);

const rules = await import("../src/features/dashboard/lib/home-mode");
const { StaffHome } = await import("../src/features/dashboard/components/StaffHome");

// ── Who opens on which home ─────────────────────────────────────────────────────────────────

describe("homeMode", () => {
  it("opens admins and finance staff on the dashboard, everyone else on their work", () => {
    expect(rules.homeMode({ role: "admin", status: "active" })).toBe("owner");
    expect(rules.homeMode({ role: "brand_admin", status: "active" })).toBe("owner");
    const staff = (permissions: string[]) =>
      rules.homeMode({ role: "staff", status: "active", permissions });
    expect(staff(PRESETS.full)).toBe("owner");
    expect(staff(PRESETS.finance)).toBe("owner");
    expect(staff(PRESETS.sales)).toBe("work");
    expect(staff(PRESETS.inventory)).toBe("work");
    expect(staff(["manage_customers"])).toBe("work");
  });

  it("never gives a member who is not active the owner's home", () => {
    expect(rules.homeMode({ role: "admin", status: "inactive" })).toBe("work");
    expect(
      rules.homeMode({ role: "staff", status: "inactive", permissions: PRESETS.finance }),
    ).toBe("work");
    expect(rules.homeMode(null)).toBe("work");
  });
});

describe("workSections", () => {
  const all = { stock: true, bookings: true, made_to_order: true };
  const none = { stock: true, bookings: false, made_to_order: false };
  it("gives each preset its parts, in order", () => {
    expect(rules.workSections(PRESETS.sales, none)).toEqual([
      "attention",
      "waiting",
      "transfers",
      "clients",
      "reviews",
    ]);
    expect(rules.workSections(PRESETS.inventory, none)).toEqual([
      "attention",
      "waiting",
      "transfers",
      "stock",
    ]);
    expect(rules.workSections(PRESETS.sales, all)).toEqual([
      "attention",
      "waiting",
      "transfers",
      "pieces",
      "clients",
      "reviews",
      "bookings",
    ]);
  });

  it("gives no stock to a store that keeps none", () => {
    expect(rules.workSections(PRESETS.inventory, { ...none, stock: false })).not.toContain("stock");
  });
});

describe("the attention list's lines", () => {
  const counts = { prepare: 3, appointments: 1, returns: 2, low_stock: 4 };
  it("leaves out what the person may not act on", () => {
    expect(rules.attentionCountsFor(counts, ["manage_orders"]).low_stock).toBe(0);
    expect(rules.attentionCountsFor(counts, ["manage_inventory"])).toEqual({
      prepare: 0,
      appointments: 0,
      returns: 0,
      low_stock: 4,
    });
    expect(rules.attentionKinds(["manage_customers"])).toEqual([]);
  });
});

describe("the orders waiting and the transfers", () => {
  it("lists orders waiting two days or more, the longest first", () => {
    const rows = rules.waitingOrders(
      [
        order({ id: "fresh", stage_changed_at: daysAgo(0.5) }),
        order({ id: "late", stage_changed_at: daysAgo(6) }),
        order({ id: "two", stage_changed_at: daysAgo(2.2) }),
      ],
      { now: NOW, productionStages: false },
    );
    expect(rows.map((row) => row.order.id)).toEqual(["late", "two"]);
    expect(rows[0]).toMatchObject({ days: 6, late: true });
  });

  it("counts a BenefitPay receipt not yet approved", () => {
    expect(
      rules.transfersToCheck([
        order({
          id: "a",
          payment_method: "benefit",
          benefit_receipt_key: "r1",
          payment_status: "pending",
        }),
        order({
          id: "b",
          payment_method: "benefit",
          benefit_receipt_key: "r2",
          payment_status: "paid",
        }),
        order({
          id: "c",
          payment_method: "benefit",
          benefit_receipt_key: null,
          payment_status: "pending",
        }),
      ]),
    ).toBe(1);
  });
});

describe("what the Team page says", () => {
  it("names each member's home", () => {
    expect(rules.homeModeLabel("owner", PRESETS.finance, "en")).toBe("Opens on: Dashboard");
    expect(rules.homeModeLabel("work", PRESETS.inventory, "en")).toBe(
      "Opens on: Today's work (orders, stock)",
    );
    expect(rules.homeModeLabel("work", PRESETS.sales, "ar")).toBe(
      "يفتح على: عمل اليوم (الطلبات، العملاء)",
    );
    expect(rules.homeModeLabel("work", [], "en", "courier")).toBe("Opens on: Deliveries");
  });
});

// ── The page ──────────────────────────────────────────────────────────────────────────────────

function renderHome() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <StaffHome />
    </QueryClientProvider>,
  );
}

describe("Today's work", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    lang.value = "en";
    person.perms = PRESETS.sales;
    data.orders = [order()];
    data.returns = 0;
    data.ordersFail = false;
    reads.length = 0;
  });

  it("draws a sales member's work first, with no money figure and no Reports read", async () => {
    const view = renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Today's work");
    expect(await screen.findByText("Needs your attention")).toBeTruthy();
    expect(await screen.findByText("Orders waiting on the team")).toBeTruthy();
    const text = view.container.textContent ?? "";
    // The attention list comes first, before the orders waiting.
    expect(text.indexOf("Needs your attention")).toBeLessThan(
      text.indexOf("Orders waiting on the team"),
    );
    expect(text).toContain("#1042 · Mariam");
    expect(text).not.toMatch(/72\.5|BHD/);
    expect(screen.getByTestId("outreach")).toBeTruthy();
    expect(screen.getByTestId("reviews")).toBeTruthy();
    expect(screen.queryByTestId("bookings")).toBeNull();
    expect(reads).not.toContain("reporting");
  });

  it("gives a stock member no client or review parts", async () => {
    person.perms = PRESETS.inventory;
    renderHome();
    expect(await screen.findByText("Orders waiting on the team")).toBeTruthy();
    expect(screen.queryByTestId("outreach")).toBeNull();
    expect(screen.queryByTestId("reviews")).toBeNull();
  });

  it("never claims the workload is clear when orders failed, and can recover", async () => {
    data.orders = [];
    data.ordersFail = true;
    renderHome();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load today’s work");
    expect(screen.queryByText("Nothing needs you right now.")).toBeNull();
    // Independent, permission-scoped navigation remains available.
    expect(screen.getByTestId("outreach")).toBeTruthy();
    data.ordersFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Nothing needs you right now.")).toBeTruthy();
    expect(reads).not.toContain("reporting");
  });

  it("says so calmly when nothing needs the person", async () => {
    data.orders = [];
    renderHome();
    expect(await screen.findByText("Nothing needs you right now.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Orders" }).getAttribute("href")).toBe(
      "/admin/b/pura/orders",
    );
  });

  it("speaks Arabic", async () => {
    lang.value = "ar";
    renderHome();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("عمل اليوم");
    expect(await screen.findByText("طلبات تنتظر الفريق")).toBeTruthy();
  });
});
