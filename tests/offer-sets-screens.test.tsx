import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A live offer of several pieces, sold where the shopper decides: the product page's pair is the
// offer's, at the database's price, and the bag names what would complete it.

const state = vi.hoisted(() => ({
  lang: "en" as "ar" | "en",
  cart: [] as Array<Record<string, unknown>>,
  offers: [] as unknown[],
  products: [] as unknown[],
  addToCart: vi.fn(),
}));
const storefrontModule = async (original: () => Promise<object>) => ({
  ...(await original()),
  useStorefront: () => ({
    brand: { id: "b1", slug: "pura" },
    settings: { primary_color: "#330a0a" },
    lang: state.lang,
    currency: "BHD",
    cart: state.cart,
    addToCart: state.addToCart,
    t: (ar: string, en: string) => (state.lang === "ar" ? ar : en),
  }),
  useStoreModules: () => ({ made_to_order: true }),
});
vi.mock("../src/lib/storefront-context", (io) => storefrontModule(io));
vi.mock("@/lib/storefront-context", (io) => storefrontModule(io));
const live = vi.hoisted(() => ({ useLiveOffers: () => state.offers }));
vi.mock("../src/hooks/use-live-offers", () => live);
vi.mock("@/hooks/use-live-offers", () => live);
const collections = vi.hoisted(() => ({
  useStoreCollectionsSource: () => ({ products: state.products }),
}));
vi.mock("../src/lib/store-collections", () => collections);
vi.mock("@/lib/store-collections", () => collections);
// The database's answer: two pieces are 41, one is 30% off.
const preview = vi.hoisted(() => ({
  useCheckoutOffers: ({ cart, enabled }: { cart: { price: number }[]; enabled: boolean }) => {
    if (!enabled) return null;
    const whole = cart.reduce((sum, item) => sum + item.price, 0);
    return { offer_discount: cart.length === 2 ? whole - 41 : whole * 0.3, applied: [] };
  },
}));
vi.mock("../src/features/checkout/hooks/use-checkout-offers", () => preview);
vi.mock("@/features/checkout/hooks/use-checkout-offers", () => preview);
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
    search,
    onClick,
  }: {
    children: React.ReactNode;
    params: { id: string };
    search: { variant: string };
    onClick: () => void;
  }) => (
    <a
      href={`/pura/product/${params.id}?variant=${search.variant}`}
      onClick={(e) => {
        e.preventDefault();
        onClick();
      }}
    >
      {children}
    </a>
  ),
}));

const { BundleOffer } = await import("../src/components/storefront/BundleOffer");
const { pageSet } = await import("../src/features/product-page/lib/page-set");
const { OfferSetNudge } = await import("../src/components/storefront/OfferSetNudge");

const abaya = (id: string, name: string, price: number) => ({
  id,
  name: `Abaya | ${name}`,
  name_en: `Abaya | ${name}`,
  name_ar: `عباية | ${name}`,
  category: "abayas",
  image_url: "https://media.boutq.store/a.jpg",
  is_made_to_order: true,
  custom_fields: [{ key: "fit_length", required: true }],
  product_variants: [
    { id: `${id}-56`, size: "56", selling_price: price, stock_main: 1, stock_incubator: 0 },
    { id: `${id}-54`, size: "54", selling_price: price, stock_main: 1, stock_incubator: 0 },
  ],
});
const najm = abaya("najm", "Najm", 33);
const wtar = abaya("wtar", "Wtar", 33);
const nasaq = abaya("nasaq", "Nasaq", 32);
const base = {
  ends_at: null,
  min_subtotal: null,
  min_items: null,
  category_slugs: [],
  exclude_sale_items: false,
  max_discount: null,
  get_product_ids: [],
  get_category_slugs: [],
  max_sets: null,
  pieces: "ready",
  product_ids: ["najm", "wtar", "nasaq"],
};
const thirty = {
  ...base,
  id: "o30",
  kind: "discount",
  discount_type: "percentage",
  discount_value: 30,
};
const pair = { ...base, id: "o41", kind: "bundle_price", bundle_quantity: 2, bundle_price: 41 };

beforeEach(() => {
  state.lang = "en";
  state.offers = [thirty, pair];
  state.products = [najm, wtar];
  state.cart = [
    { product_id: "najm", variant_id: "najm-56", price: 33, qty: 1, size: "56", tailored: false },
  ];
  state.addToCart.mockClear();
});

describe("the product page's pair", () => {
  const najm56 = {
    product_id: "najm",
    variant_id: "najm-56",
    price: 33,
    qty: 1,
    size: "56",
    tailored: false,
  };
  const show = (product = najm, goods = [najm, wtar, nasaq]) => {
    const others = goods.filter((item) => item.id !== product.id);
    const set = pageSet({
      offers: state.offers as never,
      cart: state.cart as never,
      product: product as never,
      variant: product.product_variants[0] as never,
      products: others as never[],
      related: others as never[],
      madeToOrderModule: true,
    });
    return render(
      <BundleOffer
        mainProduct={product}
        mainVariant={product.product_variants[0]}
        madeToOrderModule
        set={set as never}
      />,
    );
  };
  const added = () => state.addToCart.mock.calls.map(([item]) => [item.variant_id, item.tailored]);

  it("is the offer's, at the offer's price, with what the two cost apart struck through", () => {
    state.cart = [];
    show();
    expect(screen.getByRole("heading").textContent).toBe("Complete the offer");
    expect(document.body.textContent).toMatch(/Any 2 for.*41\.000/);
    expect(document.querySelector("s")?.textContent).toMatch(/46\.200/);
    fireEvent.click(screen.getByRole("button", { name: /Add bundle to cart/ }));
    expect(added()).toEqual([
      ["najm-56", false],
      ["wtar-56", false],
    ]);
  });

  it("adds the page's piece alone when it completes the offer with the bag", () => {
    state.cart = [najm56];
    show(wtar);
    expect(screen.getByRole("heading").textContent).toBe("Complete the offer");
    expect(document.body.textContent).toMatch(/What is in your bag/);
    // Najm is in the bag: it is not offered again.
    expect(document.body.textContent).not.toMatch(/Najm/);
    expect(document.body.textContent).toMatch(/Adds to your bag:.*17\.900.*23\.100/);
    fireEvent.click(screen.getByRole("button", { name: /Add to cart/ }));
    expect(added()).toEqual([["wtar-56", false]]);
  });

  it("adds only the second piece when the page's is already in the bag", () => {
    state.cart = [najm56];
    show(najm);
    expect(document.body.textContent).toMatch(/Najm.*In your bag/);
    expect(document.body.textContent).toMatch(/Adds to your bag:.*17\.900/);
    fireEvent.click(screen.getByRole("button", { name: /Add to cart/ }));
    expect(added()).toEqual([["wtar-56", false]]);
  });

  it("is an ordinary pair while no such offer is on", () => {
    state.offers = [];
    state.cart = [];
    show();
    expect(screen.getByRole("heading").textContent).toBe("Complete your order");
  });
});

describe("the bag", () => {
  const show = (now: number | null = 23.1, onClose = vi.fn()) => {
    render(<OfferSetNudge now={now} onClose={onClose} />);
    return onClose;
  };

  it("says how many are missing, and what the piece that completes it adds", () => {
    const onClose = show();
    const block = screen.getByRole("region", { name: "Complete the offer" });
    expect(block.textContent).toMatch(/Add 1 piece to complete the offer: Any 2 for.*41\.000/);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/pura/product/wtar?variant=wtar-56");
    expect(link.textContent).toMatch(/Wtar.*56.*17\.900.*33\.000/);
    fireEvent.click(link);
    expect(onClose).toHaveBeenCalled();
  });

  it("reads right in Arabic, and names no amount before the store has answered", () => {
    state.lang = "ar";
    show(null);
    const text = screen.getByRole("region", { name: "أكمل العرض" }).textContent;
    expect(text).toMatch(/أضف قطعة واحدة ليكتمل العرض: أي قطعتين بـ/);
    expect(text).not.toMatch(/17\.900/);
  });

  it("is silent once the pair is in, for a booking, and with no offer", () => {
    state.cart = [...state.cart, { ...state.cart[0], product_id: "wtar", variant_id: "wtar-56" }];
    show();
    expect(screen.queryByRole("region")).toBeNull();
    state.cart = [state.cart[0]];
    state.offers = [];
    show();
    expect(screen.queryByRole("region")).toBeNull();
  });
});
