import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicDrop } from "../src/features/collection-drops/lib/drops";

const state = vi.hoisted(() => ({ drops: [] as PublicDrop[], join: vi.fn(), lang: "en" }));
const store = vi.hoisted(() => () => ({
  useStorefront: () => ({
    brand: { slug: "pura" },
    settings: {},
    lang: state.lang,
    t: (ar: string, en: string) => (state.lang === "ar" ? ar : en),
  }),
}));
vi.mock("@/lib/storefront-context", store);
vi.mock("../src/lib/storefront-context", store);
vi.mock("../src/features/collection-drops/lib/data", () => ({
  dropQueries: {
    public: (slug: string) => ({ queryKey: ["drops", slug], queryFn: async () => state.drops }),
  },
}));
vi.mock("@/lib/collection-drops.functions", () => ({ joinDrop: state.join }));
vi.mock("../src/lib/collection-drops.functions", () => ({ joinDrop: state.join }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
  }: {
    children: React.ReactNode;
    params: { slug: string; id: string };
  }) => <a href={`/${params.slug}/product/${params.id}`}>{children}</a>,
}));
const { CollectionDrops, CollectionDropLanding } =
  await import("../src/features/collection-drops/components/CollectionDrops");

const drop = (over: Partial<PublicDrop> = {}): PublicDrop => ({
  id: "00000000-0000-4000-8000-000000000010",
  title_ar: "مجموعة جديدة",
  title_en: "Midnight collection",
  teaser_url: null,
  launch_at: new Date(Date.now() + 3600000).toISOString(),
  published_at: null,
  products: [],
  ...over,
});
function mount(landingId?: string) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={query}>
      {landingId ? <CollectionDropLanding id={landingId} /> : <CollectionDrops />}
    </QueryClientProvider>,
  );
}
beforeEach(() => {
  state.drops = [];
  state.lang = "en";
  state.join.mockReset().mockResolvedValue({ ok: true });
});
describe("collection drop shopping experience", () => {
  it("shows nothing for stores without a collection drop", async () => {
    mount();
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Collection drops" })).toBeNull(),
    );
  });
  it("requires specific opt-in and submits a normalized number to the scoped server", async () => {
    state.drops = [drop()];
    mount();
    expect(await screen.findByRole("heading", { name: "Midnight collection" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Notify me at launch" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("WhatsApp number with country code"), {
      target: { value: "+973 3995 0016" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Notify me at launch" }));
    expect(await screen.findByRole("status")).toHaveTextContent("You're on the list");
    expect(state.join).toHaveBeenCalledWith({
      data: { slug: "pura", id: drop().id, phone: "97339950016", lang: "en", consent: true },
    });
  });
  it("does not unlock links when the timer reaches zero without server publication", async () => {
    state.drops = [
      drop({
        launch_at: new Date(Date.now() - 1000).toISOString(),
        products: [{ id: "leak", name: "secret", name_ar: null, name_en: null, image_url: null }],
      }),
    ];
    mount();
    expect(await screen.findByRole("status")).toHaveTextContent("launch is being prepared");
    expect(screen.queryByRole("link", { name: "secret" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Notify me at launch" })).toBeNull();
  });
  it("links the released pieces using the existing product route", async () => {
    state.drops = [
      drop({
        published_at: new Date().toISOString(),
        products: [{ id: "p1", name: "One", name_ar: "واحد", name_en: "One", image_url: null }],
      }),
    ];
    mount();
    expect(await screen.findByRole("link", { name: "One" })).toHaveAttribute(
      "href",
      "/pura/product/p1",
    );
    expect(screen.queryByRole("button", { name: "Notify me at launch" })).toBeNull();
  });
  it("renders a dedicated landing heading for a shared drop", async () => {
    state.drops = [drop()];
    mount(drop().id);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Midnight collection" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to store" })).toBeVisible();
  });
});
