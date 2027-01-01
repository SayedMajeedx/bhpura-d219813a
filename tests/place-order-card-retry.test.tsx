import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Paying again after a card payment did not go through: the token this tab kept proves the order
// already placed, and an order that payment cancelled is placed afresh, never charged twice.

const stubs = vi.hoisted(() => ({
  placeStorefrontOrder: vi.fn(),
  redeemLoyaltyForOrder: vi.fn(),
  redeemGiftCardAtCheckout: vi.fn(),
  navigate: vi.fn(),
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(() => "t"),
    dismiss: vi.fn(),
  },
}));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => stubs.navigate }));
vi.mock("sonner", () => ({ toast: stubs.toast }));
const checkout = {
  placeStorefrontOrder: stubs.placeStorefrontOrder,
  recordOrderWhatsappOptIn: vi.fn(),
};
vi.mock("../src/lib/data/checkout", () => checkout);
vi.mock("@/lib/data/checkout", () => checkout);
const loyalty = {
  redeemLoyaltyForOrder: stubs.redeemLoyaltyForOrder,
};
vi.mock("../src/lib/loyalty-checkout.functions", () => loyalty);
vi.mock("@/lib/loyalty-checkout.functions", () => loyalty);
const giftCards = { redeemGiftCardAtCheckout: stubs.redeemGiftCardAtCheckout };
vi.mock("../src/lib/gift-card-checkout.functions", () => giftCards);
vi.mock("@/lib/gift-card-checkout.functions", () => giftCards);
const carts = { markCartRecoveredOnOrder: vi.fn(async () => null) };
vi.mock("../src/lib/abandoned-carts.functions", () => carts);
vi.mock("@/lib/abandoned-carts.functions", () => carts);
const analytics = { trackStorefrontEvent: vi.fn(), recordCheckoutProgress: vi.fn() };
vi.mock("../src/lib/storefront-analytics", () => analytics);
vi.mock("@/lib/storefront-analytics", () => analytics);
const receipt = { uploadBenefitReceipt: vi.fn() };
vi.mock("../src/lib/benefit-receipt", () => receipt);
vi.mock("@/lib/benefit-receipt", () => receipt);

const { usePlaceOrder } = await import("../src/features/checkout/hooks/use-place-order");

const ORDER = "00000000-0000-4000-8000-0000000000d1";
const t = (_ar: string, en: string) => en;

function props(over: Record<string, unknown> = {}) {
  return {
    brand: { id: "brand-1", slug: "pura" },
    session: { user: { id: "u1" } },
    cart: [
      {
        variant_id: "v1",
        product_id: "p1",
        name: "Abaya",
        image: null,
        price: 40,
        size: "54",
        color: "black",
        qty: 1,
        max_stock: 5,
        custom_fields: [],
      },
    ],
    grandTotal: 38,
    shipping: 2,
    currency: "BHD",
    lang: "en",
    t,
    clearCart: vi.fn(),
    form: {
      name: "Sara",
      phone: "39001122",
      email: "",
      region: "Manama",
      block: "1",
      road: "2",
      house: "3",
      flat: "",
      notes: "",
    },
    acceptedTerms: true,
    saveToProfile: false,
    whatsappOrderUpdates: false,
    isGift: false,
    giftRecipient: "",
    giftMessage: "",
    fulfillment: "delivery",
    selectedDestination: "BH",
    selectedCountryCode: "BH",
    selectedZone: undefined,
    method: "cod",
    benefitReceipt: null,
    branches: [],
    branchId: "",
    digitalChannel: "email",
    digitalContact: "",
    appliedPromo: null,
    setAppliedPromo: vi.fn(),
    customerId: "customer-1",
    effectiveRedeemedPoints: 0,
    cartSessionId: "cart-session",
    paymentErrorState: null,
    ...over,
  };
}

async function place(over: Record<string, unknown> = {}) {
  const { result } = renderHook(() => usePlaceOrder(props(over) as never));
  await act(async () => {
    await result.current.submit();
  });
}

const fetchMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  stubs.placeStorefrontOrder.mockResolvedValue({ orderId: ORDER, confirmationToken: "tok" });
  stubs.redeemGiftCardAtCheckout.mockResolvedValue({ applied: true, amount: 30, owed: 8 });
});

const SCOPE = "boutq-checkout:brand-1:u1";
const OLD = "00000000-0000-4000-8000-0000000000aa";
const answers = (...list: [number, unknown][]) => {
  for (const [status, body] of list)
    fetchMock.mockResolvedValueOnce({ ok: status < 300, status, json: async () => body });
};
const asked = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
const keep = () => {
  sessionStorage.setItem(`${SCOPE}:pending_order`, OLD);
  sessionStorage.setItem(`${SCOPE}:pending_token`, "old-token");
};
const again = (status: string) => ({
  method: "card",
  paymentErrorState: { status, orderId: OLD },
});

describe("paying again by card", () => {
  const location = { href: "" };
  beforeEach(() => {
    sessionStorage.clear();
    fetchMock.mockReset();
    location.href = "";
    vi.stubGlobal("location", location);
  });

  it("keeps the order's token with it when it goes to the gateway", async () => {
    answers([200, { redirectUrl: "https://pay.example/1" }]);
    await place({ method: "card" });
    expect(location.href).toBe("https://pay.example/1");
    expect(sessionStorage.getItem(`${SCOPE}:pending_order`)).toBe(ORDER);
    expect(sessionStorage.getItem(`${SCOPE}:pending_token`)).toBe("tok");
  });

  it("continues a payment still open on the same order, with its token", async () => {
    keep();
    answers([200, { redirectUrl: "https://pay.example/2" }]);
    await place(again("pending"));
    expect(asked()).toEqual([{ orderId: OLD, brandId: "brand-1", confirmationToken: "old-token" }]);
    expect(stubs.placeStorefrontOrder).not.toHaveBeenCalled();
    expect(location.href).toBe("https://pay.example/2");
  });

  it("places the order again when the failed payment cancelled it", async () => {
    keep();
    answers(
      [409, { code: "PAYMENT_ORDER_CLOSED", error: "closed" }],
      [200, { redirectUrl: "https://pay.example/3" }],
    );
    await place(again("failed"));
    expect(stubs.placeStorefrontOrder).toHaveBeenCalledTimes(1);
    expect(asked()[1]).toMatchObject({ orderId: ORDER, confirmationToken: "tok" });
    expect(location.href).toBe("https://pay.example/3");
  });

  it("places it again when this tab has no proof of the failed one", async () => {
    answers([200, { redirectUrl: "https://pay.example/4" }]);
    await place(again("failed"));
    expect(stubs.placeStorefrontOrder).toHaveBeenCalledTimes(1);
    expect(asked()).toHaveLength(1);
  });

  it("never places a second order while the first payment may still arrive", async () => {
    answers([400, { code: "PAYMENT_REQUEST_INVALID", error: "missing" }]);
    await place(again("pending"));
    expect(stubs.placeStorefrontOrder).not.toHaveBeenCalled();
    expect(stubs.toast.error).toHaveBeenCalled();
  });
});
