import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A payment link that opens nothing stays inside the store, says so in the shopper's language and
// offers the store's chat. It once left the store for an English page saying the brand has no
// storefront, as did any store page that failed to load.

const state = vi.hoisted(() => ({
  lang: "ar" as "ar" | "en",
  settings: {} as Record<string, unknown>,
  read: vi.fn(),
  invalidate: vi.fn(async () => undefined),
}));
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<object>()),
  useRouter: () => ({ invalidate: state.invalidate }),
  useMatches: () => [{ loaderData: { initialLang: state.lang } }],
  Link: ({ children, params }: { children: React.ReactNode; params: { slug: string } }) => (
    <a href={`/${params.slug}`}>{children}</a>
  ),
}));
const storefront = vi.hoisted(() => ({
  useStorefront: () => ({
    brand: { id: "b1", slug: "pura" },
    settings: state.settings,
    t: (ar: string, en: string) => (state.lang === "ar" ? ar : en),
  }),
}));
vi.mock("../src/lib/storefront-context", () => storefront);
vi.mock("@/lib/storefront-context", () => storefront);
const link = vi.hoisted(() => ({ getOrderPayment: state.read, sendOrderReceipt: vi.fn() }));
vi.mock("../src/lib/order-payment-link.functions", () => link);
vi.mock("@/lib/order-payment-link.functions", () => link);
const page = vi.hoisted(() => ({ OrderPaymentPage: () => null }));
vi.mock("../src/features/order-payment/components/OrderPaymentPage", () => page);
vi.mock("@/features/order-payment/components/OrderPaymentPage", () => page);

const { Route } = await import("../src/routes/$slug.pay.$token");
const { StorefrontError } =
  await import("../src/features/storefront-shell/components/StorefrontError");

const options = Route.options as unknown as {
  loader: (input: { params: { slug: string; token: string } }) => Promise<unknown>;
  notFoundComponent: React.ComponentType;
  errorComponent: React.ComponentType<{ error: Error }>;
};
const open = (token: string) =>
  options.loader({ params: { slug: "pura", token } }).catch((reason) => reason);
const TOKEN = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  state.lang = "ar";
  state.settings = { whatsapp_enabled: true, whatsapp_number: "39950016", store_country: "BH" };
});

describe("a payment link that opens nothing", () => {
  it("is not found when it was cut short, without asking the server, or when it is unknown", async () => {
    expect(await open("2222-22")).toMatchObject({ isNotFound: true });
    expect(state.read).not.toHaveBeenCalled();
    state.read.mockResolvedValue(null);
    expect(await open(TOKEN)).toMatchObject({ isNotFound: true });
  });

  it("says so in the shopper's language and opens the store's chat with the words written", () => {
    const { unmount } = render(<options.notFoundComponent />);
    expect(screen.getByRole("heading").textContent).toBe("رابط الدفع لا يعمل");
    const chat = screen.getByRole("link", { name: "تواصل مع المتجر على واتساب" });
    expect(decodeURIComponent(chat.getAttribute("href")!)).toBe(
      "https://wa.me/97339950016?text=رابط الدفع الذي وصلني لا يعمل. أحتاج رابطًا جديدًا.",
    );
    expect(screen.getByRole("link", { name: "العودة للرئيسية" }).getAttribute("href")).toBe(
      "/pura",
    );
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    state.lang = "en";
    render(<options.notFoundComponent />);
    expect(screen.getByRole("heading").textContent).toBe("This payment link does not work");
  });

  it("offers no chat when the store has none", () => {
    state.settings = { whatsapp_enabled: false, whatsapp_number: "39950016" };
    render(<options.notFoundComponent />);
    expect(screen.queryByRole("link", { name: /واتساب/ })).toBeNull();
  });

  it("is not called broken when it only could not be read, and can be tried again", async () => {
    state.lang = "en";
    render(<options.errorComponent error={new Error("PAYMENT_PAGE_UNAVAILABLE")} />);
    expect(screen.getByRole("heading").textContent).toBe("The payment page could not be opened");
    expect(document.body.textContent).not.toMatch(/PAYMENT_PAGE_UNAVAILABLE|does not work/);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(state.invalidate).toHaveBeenCalledTimes(1));
  });
});

describe("the screen in place of a whole store", () => {
  it("says in the page's language that no store is at this address", () => {
    render(<StorefrontError />);
    expect(screen.getByRole("heading").textContent).toBe("المتجر غير متاح");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("never says a store does not exist because a page failed, nor shows the failure's words", () => {
    state.lang = "en";
    render(<StorefrontError error={new Error("permission denied for table orders")} />);
    expect(screen.getByRole("heading").textContent).toBe("This page could not be opened");
    expect(document.body.textContent).not.toMatch(/permission denied|no store/i);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
