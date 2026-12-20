import React from "react";
import { render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// "Offers & rewards" (the ease-of-use review of 2026-11-28): an owner opened five pages to answer
// "what does a customer get from me right now, and does it add up?". The page reads what each
// feature saved and words it; it never writes and never works out what an order gets.

const client = { supabase: { from: vi.fn(), rpc: vi.fn() } };
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);

const NOW = new Date("2026-11-29T10:00:00Z");
const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000).toISOString();

const offerRow = (over: Record<string, unknown> = {}) => ({
  id: "o1",
  brand_id: "b1",
  kind: "discount",
  name_ar: "",
  name_en: "",
  is_active: true,
  starts_at: day(-2),
  ends_at: day(10),
  min_subtotal: null,
  min_items: null,
  product_ids: [],
  category_slugs: [],
  exclude_sale_items: false,
  discount_type: "percentage",
  discount_value: 20,
  max_discount: null,
  buy_quantity: null,
  get_quantity: null,
  get_product_ids: [],
  get_category_slugs: [],
  get_percent: null,
  max_sets: null,
  local_only: false,
  regions: [],
  pieces: "any",
  terms_ar: "",
  terms_en: "",
  created_at: day(-3),
  updated_at: day(-3),
  ...over,
});

const code = (over: Record<string, unknown> = {}) => ({
  id: "p1",
  code: "EID20",
  discount_type: "percentage",
  discount_value: 20,
  is_active: true,
  start_date: null,
  end_date: null,
  max_redemptions: null,
  minimum_order_amount: null,
  first_time_customers_only: false,
  returning_customers_only: false,
  product_ids: [],
  category_slugs: [],
  ...over,
});

const program = (over: Record<string, unknown> = {}) => ({
  is_enabled: true,
  points_per_currency_unit: 10,
  redemption_rate: 0.01,
  welcome_bonus_points: 0,
  first_order_bonus_points: 50,
  review_bonus_points: 25,
  referral_bonus_points: 0,
  ...over,
});

// ── The page's data, mocked ──────────────────────────────────────────────────────────────────

const data = {
  offers: [offerRow()] as unknown[],
  combine: "best" as string,
  codes: [code()] as unknown[],
  program: program() as unknown,
  tiers: [] as unknown[],
  settings: { review_reward_points: true, review_reward_promo_id: null } as unknown,
  gift: {
    sell_online: true,
    min_amount: 10,
    max_amount: 100,
    amounts: [],
    print_enabled: false,
    print_fee: 0,
  } as unknown,
  bookingRules: [] as unknown[],
};
const q = (key: string, value: () => unknown) => (brandId: string) => ({
  queryKey: [key, brandId],
  queryFn: async () => value(),
});
const mock = (path: string, factory: () => object) => {
  vi.doMock(`../src/lib/data/${path}`, factory);
  vi.doMock(`@/lib/data/${path}`, factory);
};
mock("offers", () => ({
  offersQueries: {
    list: q("offers", () => data.offers),
    combine: q("combine", () => data.combine),
  },
}));
mock("promo-codes", () => ({ promoCodesQueries: { list: q("codes", () => data.codes) } }));
mock("loyalty", () => ({
  loyaltyQueries: {
    program: q("program", () => data.program),
    tiers: q("tiers", () => data.tiers),
  },
}));
mock("gift-cards/online", () => ({
  giftCardOnlineQueries: { settings: q("gift", () => data.gift) },
}));
mock("business-settings", () => ({
  businessSettingsQueries: { detail: q("settings", () => data.settings) },
}));
mock("booking-discounts", () => ({
  bookingDiscountsQueries: { list: q("booking-rules", () => data.bookingRules) },
}));
mock("bookings", () => ({
  bookingsQueries: { settings: q("booking-settings", () => ({ timezone: "Asia/Bahrain" })) },
}));
mock("catalog", () => ({ catalogQueries: { products: q("products", () => []) } }));

const currency = { useStoreCurrency: () => "SAR", useMoneyLabel: () => "SAR" };
vi.mock("../src/hooks/use-store-currency", () => currency);
vi.mock("@/hooks/use-store-currency", () => currency);
const store = { modules: { bookings: false } as Record<string, boolean> };
const storeProfile = { useAdminStoreProfile: () => ({ profile: { modules: store.modules } }) };
vi.mock("../src/hooks/use-store-profile", () => storeProfile);
vi.mock("@/hooks/use-store-profile", () => storeProfile);
const lang = { value: "en" as "ar" | "en" };
const i18n = { useI18n: () => ({ lang: lang.value }) };
vi.mock("../src/lib/i18n", () => i18n);
vi.mock("@/lib/i18n", () => i18n);
const brand = { useBrand: () => ({ id: "b1", slug: "pura" }) };
vi.mock("../src/lib/brand-context", () => brand);
vi.mock("@/lib/brand-context", () => brand);
const person = { perms: ["manage_settings", "manage_orders"] as string[] };
const profileCtx = {
  useProfile: () => ({ isAdmin: false, hasPermission: (p: string) => person.perms.includes(p) }),
};
vi.mock("../src/lib/profile-context", () => profileCtx);
vi.mock("@/lib/profile-context", () => profileCtx);
const router = {
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string;
    params?: { slug: string };
    children: React.ReactNode;
  }) => (
    <a href={to.replace("$slug", params?.slug ?? "")} {...rest}>
      {children}
    </a>
  ),
};
vi.mock("@tanstack/react-router", () => router);

const rules = await import("../src/features/offers-overview/lib/overview");
const { OffersOverviewPage } =
  await import("../src/features/offers-overview/components/OffersOverviewPage");
const { formatMoney } = await import("../src/lib/format");

const flat = (text: string) => text.replace(/\u00a0/g, " ");
const sar = (amount: number, l: "ar" | "en" = "en") => flat(formatMoney(amount, "SAR", l));

// ── Pure rules ────────────────────────────────────────────────────────────────────────────────

describe("what is live and usable now", () => {
  it("keeps the offers that are on, started and not ended", () => {
    const live = rules.liveOffers(
      [
        offerRow({ id: "live" }),
        offerRow({ id: "off", is_active: false }),
        offerRow({ id: "later", starts_at: day(2) }),
        offerRow({ id: "ended", ends_at: day(-1) }),
      ] as never,
      NOW,
    );
    expect(live.map((o) => o.id)).toEqual(["live"]);
  });

  it("lists a code anyone can type, and counts the rest", () => {
    const out = rules.usableCodes(
      [
        code({ id: "a" }),
        code({ id: "off", is_active: false }),
        code({ id: "ended", end_date: day(-1) }),
        code({ id: "later", start_date: day(3) }),
        code({ id: "one", max_redemptions: 1 }),
        code({ id: "two", max_redemptions: 1 }),
      ],
      NOW,
    );
    expect(out.advertised.map((c) => c.id)).toEqual(["a"]);
    expect(out).toMatchObject({ personal: 2, expired: 2, later: 1 });
    expect(rules.personalCodesLine(2, "en")).toMatch(/^\+ 2 personal codes, one customer each/);
    expect(rules.personalCodesLine(0, "en")).toBeNull();
    expect(rules.unusableCodesLine(2, 1, "en")).toBe(
      "2 codes ended or switched off, 1 code not started yet",
    );
  });

  it("words a code with its minimum, who it is for and its end, in the store's currency", () => {
    const line = rules.codeOverviewLine(
      code({ minimum_order_amount: 30, first_time_customers_only: true, end_date: day(5) }),
      "en",
      "SAR",
      (n) => formatMoney(n, "SAR", "en"),
    );
    expect(line.text).toBe("\u2068EID20\u2069 · 20% off");
    expect(flat(line.detail ?? "")).toContain(`On orders of ${sar(30)} or more`);
    expect(line.detail).toContain("New customers only");
    expect(line.detail).toContain("Until 4 Dec");
  });
});

describe("how a code meets the offers", () => {
  it("says each rule, in both languages, with free delivery always on", () => {
    for (const value of ["best", "code_first", "together"] as const) {
      expect(rules.combineSentence(value, "en")).toMatch(/free delivery always applies too\.$/);
      expect(rules.combineSentence(value, "ar")).toContain("التوصيل المجاني");
    }
    expect(rules.combineSentence("best", "en")).toContain("whichever saves more");
    expect(rules.combineSentence("code_first", "en")).toContain("replaces the automatic offers");
    expect(rules.combineSentence("together", "en")).toContain("both apply");
    expect(rules.combineSentence("best", "ar")).toContain("الأوفر");
  });

  it("says how a pieces-for-one-price offer shares an order with the percentages, only while one is on", () => {
    expect(rules.addsUpLines("best", "en")).toHaveLength(4);
    const withBundle = rules.addsUpLines("best", "en", true);
    expect(withBundle).toHaveLength(5);
    expect(withBundle[1]).toBe(
      "A pieces-for-one-price offer takes the dearest pieces and the rest take their percentage, split the way that saves most.",
    );
    expect(rules.addsUpLines("best", "ar", true)[1]).toContain("أغلى القطع");
  });
});

describe("loyalty", () => {
  const money = (n: number) => formatMoney(n, "SAR", "en");
  it("is never on without a saved programme", () => {
    expect(rules.loyaltyLines(null, [], "en", money)).toEqual({ state: "not_set_up", lines: [] });
    expect(rules.loyaltyLines(program({ is_enabled: false }), [], "en", money).state).toBe("off");
  });

  it("says what is earned, what points are worth, the bonuses and a tier's discount", () => {
    const { state, lines } = rules.loyaltyLines(
      program(),
      [
        { tier_key: "gold", name_ar: "ذهبي", name_en: "Gold", discount_percent: 5, min_spend: 200 },
        {
          tier_key: "bronze",
          name_ar: "برونزي",
          name_en: "Bronze",
          discount_percent: 0,
          min_spend: 0,
        },
      ],
      "en",
      money,
    );
    const text = lines.map((l) => flat(l.text));
    expect(state).toBe("on");
    expect(text[0]).toBe(`10 points for every ${sar(1)} spent`);
    expect(text).toContain(`100 points are worth ${sar(1)}`);
    expect(text).toContain("50 points for the first order");
    expect(text.some((t) => t.startsWith("0 points"))).toBe(false);
    expect(text).toContain("Gold: 5% off");
    expect(text.at(-1)).toContain("the larger, never both");
  });
});

describe("the thank-you for a review", () => {
  const money = (n: number) => formatMoney(n, "SAR", "en");
  const settings = (over: Record<string, unknown>) => ({
    review_reward_points: false,
    review_reward_promo_id: null,
    ...over,
  });

  it("prefers the programme's points when the store thanks with points", () => {
    const out = rules.reviewRewardLine(
      settings({ review_reward_points: true }),
      program(),
      [],
      "en",
      "SAR",
      money,
      NOW,
    );
    expect(out).toMatchObject({ on: true, line: { text: "25 loyalty points" } });
  });

  it("says a points thank-you gives nothing while loyalty is off", () => {
    const out = rules.reviewRewardLine(
      settings({ review_reward_points: true }),
      program({ is_enabled: false }),
      [],
      "en",
      "SAR",
      money,
      NOW,
    );
    expect(out.on).toBe(false);
    expect(out.line.text).toContain("earns nothing");
  });

  it("shows a code only while anyone can use it", () => {
    const usable = rules.reviewRewardLine(
      settings({ review_reward_promo_id: "p1" }),
      null,
      [code({ code: "THANKS", discount_value: 10 })],
      "en",
      "SAR",
      money,
      NOW,
    );
    expect(usable).toMatchObject({ on: true, line: { text: "10% off on the next order" } });
    const ended = rules.reviewRewardLine(
      settings({ review_reward_promo_id: "p1" }),
      null,
      [code({ end_date: day(-1) })],
      "en",
      "SAR",
      money,
      NOW,
    );
    expect(ended.on).toBe(false);
    expect(rules.reviewRewardLine(settings({}), null, [], "en", "SAR", money, NOW).line.text).toBe(
      "No thank-you is set.",
    );
  });
});

describe("gift cards", () => {
  it("says the range and the printing fee in the store's currency", () => {
    const money = (n: number) => formatMoney(n, "SAR", "en");
    const out = rules.giftCardLines(
      {
        sell_online: true,
        min_amount: 10,
        max_amount: 100,
        amounts: [],
        print_enabled: true,
        print_fee: 3,
      },
      "en",
      money,
    );
    expect(out.on).toBe(true);
    expect(flat(out.lines[0].text)).toContain(`from ${sar(10)} to ${sar(100)}`);
    expect(flat(out.lines[1].text)).toBe(`The store prints and delivers a card for ${sar(3)}`);
    expect(rules.giftCardLines(null, "en", money)).toEqual({ on: false, lines: [] });
  });
});

// ── The page ──────────────────────────────────────────────────────────────────────────────────

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <OffersOverviewPage />
    </QueryClientProvider>,
  );
}

const sections = () =>
  Array.from(document.querySelectorAll("[data-section]")).map((el) =>
    el.getAttribute("data-section"),
  );

describe("the page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    lang.value = "en";
    store.modules = { bookings: false };
    person.perms = ["manage_settings", "manage_orders"];
  });

  it("draws the sections in order, each linking to its own page", async () => {
    renderPage();
    expect(await screen.findByText("20% off")).toBeTruthy();
    await screen.findByText(/EID20.* · 20% off/);
    await screen.findByText("25 loyalty points");
    expect(sections()).toEqual(["offers", "codes", "combine", "loyalty", "gift-cards", "review"]);
    const link = (id: string) =>
      within(document.querySelector(`[data-section="${id}"]`) as HTMLElement)
        .getAllByRole("link")
        .map((a) => a.getAttribute("href"));
    expect(link("offers")).toEqual(["/admin/b/pura/discounts"]);
    expect(link("loyalty")).toEqual(["/admin/b/pura/loyalty"]);
    expect(link("gift-cards")).toEqual(["/admin/b/pura/gift-cards"]);
    expect(link("review")).toEqual(["/admin/b/pura/reviews"]);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Offers & rewards");
  });

  it("leaves out gift cards for a person who may not open them, and bookings without the module", async () => {
    person.perms = ["manage_settings"];
    renderPage();
    await screen.findByText("25 loyalty points");
    expect(sections()).not.toContain("gift-cards");
    expect(sections()).not.toContain("bookings");
  });

  it("adds booking offers for a store that books", async () => {
    store.modules = { bookings: true };
    data.bookingRules = [
      {
        id: "r1",
        name_ar: "",
        name_en: "Early bird",
        kind: "percent",
        value: 10,
        min_days: 30,
        max_days: null,
        weekdays: null,
        product_ids: null,
        valid_from: null,
        valid_to: null,
        requires_product_ids: null,
        stackable: false,
        event_from: null,
        event_to: null,
        is_active: true,
        created_at: day(-5),
      },
    ];
    renderPage();
    expect(await screen.findByText(/^Early bird: 10% off/)).toBeTruthy();
    expect(sections()).toContain("bookings");
    data.bookingRules = [];
  });

  it("speaks Arabic, in the store's currency", async () => {
    lang.value = "ar";
    data.offers = [offerRow({ discount_type: "fixed", discount_value: 5 })];
    renderPage();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("العروض والمكافآت");
    expect(flat((await screen.findByText(/^خصم/)).textContent ?? "")).toBe(`خصم ${sar(5, "ar")}`);
    data.offers = [offerRow()];
  });
});
