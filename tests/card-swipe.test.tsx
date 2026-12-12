import React from "react";
import { act, fireEvent, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOVER_SCREEN_QUERY } from "../src/lib/card-hover";
import { resetCardPeek } from "../src/lib/card-photos";

// A product card on a phone: a finger swipes its photos, lines under the photo say which one, the
// next is fetched only when it is about to be needed, and a laptop keeps its hover instead.
// The rules are tested in tests/card-photos.test.tsx.

const storefront = vi.hoisted(() => ({
  brand: { id: "b1", slug: "pura", name_en: "Pura", primary_color: null, hero_media: null },
  settings: { storefront_design_version: 2 } as Record<string, unknown>,
  lang: "en",
  t: (_ar: string, en: string) => en,
  currency: "BHD",
  wishlist: [] as string[],
  toggleWishlist: () => undefined,
  addToCart: () => undefined,
}));
const storefrontModule = async (importOriginal: () => Promise<object>) => ({
  ...(await importOriginal()),
  useStorefront: () => storefront,
  useStoreModules: () => ({}),
});
vi.mock("../src/lib/storefront-context", (io) => storefrontModule(io));
vi.mock("@/lib/storefront-context", (io) => storefrontModule(io));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <a onClick={onClick}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}));

const { ProductCardV2 } = await import("../src/components/storefront/ProductCardV2");
const { I18nProvider } = await import("../src/lib/i18n");

const url = (name: string) => `https://media.boutq.store/${name}.jpg`;
const product = {
  id: "p3",
  name: "Linen Abaya",
  name_en: "Linen Abaya",
  base_price: 30,
  image_url: url("front"),
  media: [
    { type: "image", url: url("front") },
    { type: "image", url: url("back") },
    { type: "image", url: url("side") },
  ],
  product_variants: [{ id: "v1", size: "52", selling_price: 30, stock_main: 3 }],
};

const screenThatHovers = (hovers: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: hovers && query === HOVER_SCREEN_QUERY,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as never;
};

const mount = (item: object = product) => {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider>
        <ProductCardV2 product={item} />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return container.querySelector("[data-product-id='p3']") as HTMLElement;
};
const track = (card: HTMLElement) => card.querySelector(".sf-card-track") as HTMLElement | null;
const lines = (card: HTMLElement) => card.querySelectorAll("[aria-hidden='true'] > div > span");
const shownLine = (card: HTMLElement) =>
  Array.from(lines(card)).findIndex((line) => line.getAttribute("data-photo-line") === "shown");
const drawnPhotos = (card: HTMLElement) =>
  Array.from(card.querySelectorAll("img[data-photo-url]")).map((img) =>
    img.getAttribute("data-photo-url"),
  );

const swipeTo = (card: HTMLElement, photo: number, width = 180) => {
  const node = track(card)!;
  Object.defineProperty(node, "clientWidth", { configurable: true, value: width });
  node.scrollLeft = photo * width;
  act(() => {
    fireEvent.scroll(node);
  });
};

beforeEach(() => {
  localStorage.setItem("lang", "en");
  resetCardPeek();
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((step: FrameRequestCallback) => {
    step(0);
    return 1;
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  screenThatHovers(false);
});

describe("a product card on a phone", () => {
  beforeEach(() => screenThatHovers(false));

  it("swipes its photos, one a swipe, with a line under the photo for each", () => {
    const card = mount();
    const photos = track(card);
    expect(photos).not.toBeNull();
    expect(photos!.className).toMatch(/snap-x snap-mandatory overflow-x-auto/);
    expect(photos!.className).toContain("overscroll-x-contain");
    const slides = Array.from(photos!.children);
    expect(slides).toHaveLength(3);
    for (const slide of slides) expect(slide.className).toMatch(/snap-start snap-always/);
    expect(lines(card)).toHaveLength(3);
    expect(shownLine(card)).toBe(0);
  });

  it("fetches only its first photo with the page, and the next ones as a swipe needs them", () => {
    const card = mount();
    expect(drawnPhotos(card)).toEqual([url("front")]);
    swipeTo(card, 1);
    expect(shownLine(card)).toBe(1);
    // The photo after the one shown is ready before the next swipe.
    expect(drawnPhotos(card)).toEqual([url("front"), url("back"), url("side")]);
    const current = card.querySelector('img[data-current-photo="true"]');
    expect(current?.getAttribute("data-photo-url")).toBe(url("back"));
  });

  it("reads a right-to-left swipe the same way", () => {
    const card = mount();
    const node = track(card)!;
    Object.defineProperty(node, "clientWidth", { configurable: true, value: 180 });
    node.scrollLeft = -360;
    act(() => {
      fireEvent.scroll(node);
    });
    expect(shownLine(card)).toBe(2);
  });

  it("does not swipe a single photo, nor a sold-out piece under its notice", () => {
    expect(track(mount({ ...product, media: [] }))).toBeNull();
    document.body.innerHTML = "";
    const soldOut = mount({
      ...product,
      product_variants: [{ id: "v1", size: "52", selling_price: 30, stock_main: 0 }],
    });
    expect(track(soldOut)).toBeNull();
    expect(lines(soldOut)).toHaveLength(0);
  });
});

describe("a product card on a laptop", () => {
  beforeEach(() => screenThatHovers(true));

  it("keeps its hover and draws no swipe track or lines", () => {
    const card = mount();
    expect(track(card)).toBeNull();
    expect(lines(card)).toHaveLength(0);
    expect(drawnPhotos(card)).toEqual([url("front")]);
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    expect(card.querySelector("img.sf-hover-photo")?.getAttribute("data-photo-url")).toBe(
      url("back"),
    );
  });
});
