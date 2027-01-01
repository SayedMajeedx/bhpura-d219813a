import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProductRow } from "../src/lib/data/storefront";

const state = vi.hoisted(() => ({
  drops: [] as Array<{ id: string }>,
  read: vi.fn(),
  loaded: [] as string[],
}));
const store = vi.hoisted(() => () => ({
  useStorefront: () => ({ brand: { id: "b1", slug: "pura" } }),
}));
vi.mock("@/lib/storefront-context", store);
vi.mock("../src/lib/storefront-context", store);
const data = vi.hoisted(() => () => ({
  dropQueries: {
    public: (slug: string) => ({
      queryKey: ["drops", slug],
      queryFn: async () => {
        state.read();
        return state.drops;
      },
    }),
  },
}));
vi.mock("@/features/collection-drops/lib/data", data);
vi.mock("../src/features/collection-drops/lib/data", data);
vi.mock("../src/features/collection-drops/components/CollectionDrops", () => {
  state.loaded.push("drops");
  return {
    CollectionDrops: () => <p>the drops</p>,
    CollectionDropLanding: ({ id }: { id: string }) => <p>drop {id}</p>,
  };
});
vi.mock("../src/features/storefront-home/components/ShoppableStories", () => {
  state.loaded.push("stories");
  return { ShoppableStories: () => <p>the stories</p> };
});
const { HomeDropLanding, HomeDrops, HomeStories } =
  await import("../src/features/storefront-home/components/HomeLaunches");

const product = (shown: boolean) =>
  ({
    id: "p",
    brand_id: "b1",
    media: [{ type: "video", url: "https://media.example/a.mp4", show_in_stories: shown }],
  }) as unknown as ProductRow;
const mount = (products: ProductRow[]) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <HomeStories products={products} />
      <HomeDrops />
    </QueryClientProvider>,
  );
beforeEach(() => {
  state.drops = [];
  state.read.mockClear();
});

describe("the home page's stories and drops", () => {
  // First on purpose: a module loads once for the whole file.
  it("fetches neither's code for a store that has none", async () => {
    const { container } = mount([product(false)]);
    await waitFor(() => expect(state.read).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    expect(container).toBeEmptyDOMElement();
    expect(state.loaded).toEqual([]);
  });
  it("draws both for a store that has them", async () => {
    state.drops = [{ id: "d1" }];
    mount([product(true)]);
    expect(await screen.findByText("the stories")).toBeVisible();
    expect(await screen.findByText("the drops")).toBeVisible();
  });
  it("opens a shared drop's own page", async () => {
    render(<HomeDropLanding id="d1" />);
    expect(await screen.findByText("drop d1")).toBeVisible();
  });
});
