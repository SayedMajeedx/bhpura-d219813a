import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  setStoryPublished,
  shoppableStories,
  storySource,
  STORY_LIMIT,
} from "../src/lib/shoppable-stories";
import type { ProductRow } from "../src/lib/data/storefront";
import { productColumnsFrom, productFormFrom } from "../src/features/inventory/lib/product-form";

const state = vi.hoisted(() => ({ mode: "shop", lang: "en", click: vi.fn() }));
const storefrontMock = vi.hoisted(() => () => ({
  useStorefront: () => ({
    brand: { id: "b1", slug: "pura", name_en: "Pura" },
    settings: { storefront_mode: state.mode, catalog_show_prices: false },
    lang: state.lang,
    t: (ar: string, en: string) => (state.lang === "ar" ? ar : en),
  }),
  pickName: (lang: string, p: ProductRow) =>
    lang === "ar" ? p.name_ar || p.name : p.name_en || p.name,
}));
vi.mock("@/lib/storefront-context", storefrontMock);
vi.mock("../src/lib/storefront-context", storefrontMock);
vi.mock("@/lib/storefront-tracking", () => ({ trackProductEngagement: state.click }));
vi.mock("../src/lib/storefront-tracking", () => ({ trackProductEngagement: state.click }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
    ...props
  }: {
    children: React.ReactNode;
    params: { slug: string; id: string };
  }) => (
    <a href={`/${params.slug}/product/${params.id}`} {...props}>
      {children}
    </a>
  ),
}));
const mediaMock = vi.hoisted(() => () => ({
  ResponsiveImage: ({ src }: { src: string }) => <img src={src} alt="" />,
  OptimizedVideo: () => <div />,
}));
vi.mock("@/components/responsive-media", mediaMock);
vi.mock("../src/components/responsive-media", mediaMock);
vi.mock("../src/features/storefront-home/components/MerchandisingSection", () => ({
  SectionHeading: ({ fallbackEn }: { fallbackEn: string }) => <h2>{fallbackEn}</h2>,
}));
const quickMock = vi.hoisted(() => () => ({
  QuickViewModal: ({ product }: { product: { name: string } }) => (
    <div data-testid="quick-view">{product.name}</div>
  ),
}));
vi.mock("@/components/storefront/QuickViewModal", quickMock);
vi.mock("../src/components/storefront/QuickViewModal", quickMock);

const { ShoppableStories } =
  await import("../src/features/storefront-home/components/ShoppableStories");
const { ProductMediaTab } = await import("../src/features/inventory/components/ProductMediaTab");
const video = (published: boolean | undefined = true, url = "https://media.example/clip.mp4") => ({
  type: "video" as const,
  url,
  show_in_stories: published,
  poster_url: "https://media.example/poster.jpg",
});
const product = (id: string, media: unknown, over: Partial<ProductRow> = {}) =>
  ({
    id,
    brand_id: "b1",
    name: id,
    name_en: id,
    name_ar: `منتج ${id}`,
    media,
    image_url: "https://media.example/cover.jpg",
    created_at: "2026-12-30",
    product_variants: [{ id: `${id}-v`, stock_main: 4, selling_price: 20 }],
    ...over,
  }) as ProductRow;
beforeEach(() => {
  state.mode = "shop";
  state.lang = "en";
  state.click.mockClear();
});

describe("merchant-published shoppable stories", () => {
  it("only shows explicitly published, valid product videos from this store, using current catalog data", () => {
    const rows = [
      product("a", [
        video(false),
        video(true),
        video(true),
        { ...video(true), type: "image" },
        video(true, "javascript:alert(1)"),
      ]),
      product("other", [video()], { brand_id: "b2" }),
      product("service", [video()], { item_kind: "service" }),
      product("package", [video()], { is_package: true }),
      product("legacy", [{ type: "video", url: "https://media.example/legacy.mp4" }]),
    ];
    const stories = shoppableStories(rows, "b1");
    expect(stories.map((s) => s.product.id)).toEqual(["a"]);
    expect(stories[0]?.poster).toBe("https://media.example/poster.jpg");
  });
  it("bounds the rail, newest products first, and rejects unknown embeds", () => {
    const rows = Array.from({ length: STORY_LIMIT + 2 }, (_, i) =>
      product(String(i), [video()], { created_at: new Date(2026, 11, i + 1).toISOString() }),
    );
    expect(shoppableStories(rows, "b1")).toHaveLength(STORY_LIMIT);
    expect(shoppableStories(rows, "b1")[0]?.product.id).toBe(String(STORY_LIMIT + 1));
    expect(
      storySource({ type: "video", stream_iframe_url: "https://evil.example/iframe" }),
    ).toBeNull();
    expect(
      storySource({
        type: "video",
        stream_iframe_url: "https://customer-ab123.cloudflarestream.com/abc/iframe?controls=false",
      }),
    ).toMatchObject({ kind: "stream", url: expect.stringContaining("controls=true") });
  });
  it("persists opt-in through the existing product save payload without changing other media", () => {
    const form = {
      ...productFormFrom(null),
      media: [video(false), { type: "image" as const, url: "https://media.example/photo.jpg" }],
    };
    const updated = setStoryPublished(form.media, 0, true);
    expect(productColumnsFrom({ ...form, media: updated }).media[0]).toMatchObject({
      show_in_stories: true,
    });
    expect(form.media[0]).toMatchObject({ show_in_stories: false });
    expect(updated[1]).toBe(form.media[1]);
    expect(setStoryPublished(updated, 0, false)[0]).toMatchObject({ show_in_stories: false });
  });
  it("exposes an unchecked publishing control to the merchant", () => {
    function Editor() {
      const [form, setForm] = useState({ ...productFormFrom(null), media: [video(false)] });
      return (
        <ProductMediaTab
          isAr={false}
          form={form}
          uploading={false}
          handleFilesPicked={async () => {}}
          removeMedia={() => {}}
          moveMedia={() => {}}
          onStoryChange={(index, v) =>
            setForm((f) => ({ ...f, media: setStoryPublished(f.media, index, v) }))
          }
        />
      );
    }
    render(<Editor />);
    const toggle = screen.getByRole("checkbox", { name: "Show in store stories" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
  });
  it("loads only posters until opened, navigates one video at a time and hands shopping to the existing quick view", async () => {
    render(
      <ShoppableStories
        products={[
          product("A", [video()]),
          product("B", [video(true, "https://media.example/b.mp4")]),
        ]}
      />,
    );
    expect(document.querySelector("video,iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Watch A" }));
    expect(document.querySelectorAll("video")).toHaveLength(1);
    expect(document.querySelector("video")).toHaveAttribute(
      "src",
      "https://media.example/clip.mp4",
    );
    fireEvent.click(screen.getByRole("button", { name: "Next story" }));
    expect(document.querySelectorAll("video")).toHaveLength(1);
    expect(document.querySelector("video")).toHaveAttribute("src", "https://media.example/b.mp4");
    fireEvent.click(screen.getByRole("button", { name: "Shop this product" }));
    expect(await screen.findByTestId("quick-view")).toHaveTextContent("B");
    expect(document.querySelector("video")).toBeNull();
    expect(state.click).toHaveBeenCalledWith("pura", "B", "click");
  });
  it("respects catalog mode and provides a product link even when video fails", async () => {
    state.mode = "catalog";
    render(<ShoppableStories products={[product("A", [video()])]} />);
    fireEvent.click(screen.getByRole("button", { name: "Watch A" }));
    expect(screen.queryByRole("button", { name: "Shop this product" })).toBeNull();
    fireEvent.error(document.querySelector("video")!);
    expect(await screen.findByRole("status")).toHaveTextContent("Video could not play");
    expect(screen.getByRole("link", { name: "View product" })).toHaveAttribute(
      "href",
      "/pura/product/A",
    );
    fireEvent.click(screen.getByRole("button", { name: "Close story" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
