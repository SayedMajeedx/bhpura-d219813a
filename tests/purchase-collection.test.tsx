import React from "react";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  purchaseMeasurements,
  receivedPurchases,
} from "../src/features/storefront-account/lib/purchase-collection";
import type { OrderRow } from "../src/features/storefront-account/lib/account-shared";

const catalog = vi.hoisted(() =>
  vi.fn(async (_brand: string, _ids: string[]) => [
    {
      id: "p1",
      name: "Ghusn",
      image_url: "/cover.jpg",
      product_variants: [{ id: "v1", image_url: "/variant.jpg" }],
    },
  ]),
);
vi.mock("@/lib/data/storefront", () => ({ fetchProductsByIds: catalog }));
vi.mock("../src/lib/data/storefront", () => ({ fetchProductsByIds: catalog }));
vi.mock("../src/features/storefront-account/components/OrderAgainButton", () => ({
  OrderAgainButton: ({ order }: { order: OrderRow }) => (
    <button>{`Order again (${order.order_items.length})`}</button>
  ),
}));
const storefrontMock = vi.hoisted(() => () => ({
  useStorefront: () => ({
    brand: { id: "b1", slug: "pura", name_en: "Pura" },
    settings: {},
    lang: "en",
    t: (_ar: string, en: string) => en,
  }),
}));
vi.mock("@/lib/storefront-context", storefrontMock);
vi.mock("../src/lib/storefront-context", storefrontMock);
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    params,
  }: {
    children: React.ReactNode;
    params: { slug: string; id: string };
  }) => <a href={`/${params.slug}/product/${params.id}`}>{children}</a>,
}));

const { PurchaseCollection } =
  await import("../src/features/storefront-account/components/PurchaseCollection");

const order = (over: Partial<OrderRow> = {}): OrderRow => ({
  id: "o1",
  invoice_number: 1,
  order_date: "2026-12-10",
  status: "completed",
  payment_status: "paid",
  fulfillment_status: "DELIVERED",
  fulfillment_method: "delivery",
  total: 30,
  currency: "BHD",
  order_items: [
    {
      id: "l1",
      description: "Ghusn",
      quantity: 1,
      unit_price: 30,
      product_id: "p1",
      variant_id: "v1",
      location: "custom",
      custom_field_values: [{ key: "fit_passport_abaya_chest_width", value: "24 in" }],
    },
  ],
  ...over,
});

describe("received purchase collection", () => {
  it("includes received physical purchases only, retaining each order line", () => {
    const orders = [
      order(),
      order({ id: "o2", fulfillment_method: "pickup" }),
      order({ status: "confirmed", fulfillment_status: "NEEDS_PACKING" }),
      order({ status: "cancelled" }),
      order({ payment_status: "refunded" }),
      order({ fulfillment_method: "appointment" }),
      order({ fulfillment_method: "digital" }),
      order({ order_items: [{ id: "manual", description: "Manual", quantity: 1, unit_price: 1 }] }),
    ];
    expect(receivedPurchases(orders).map((p) => p.order.id)).toEqual(["o1", "o2"]);
  });
  it("keeps only explicit historic measurement values and units", () => {
    expect(
      purchaseMeasurements([
        { key: "fit_passport_abaya_chest_width", value: "24 in" },
        { key: "fit_passport_unit", value: "in" },
        { key: "fit_passport_abaya_length", value: "55" },
        null,
        { key: "personal_note", value: "24 in" },
      ]),
    ).toEqual([{ key: "fit_passport_abaya_chest_width", value: "24 in" }]);
    expect(purchaseMeasurements({})).toEqual([]);
  });
  it("shows the historical line, current variant photo, and fit navigation", async () => {
    const onFit = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PurchaseCollection
          orders={[
            order(),
            order({
              id: "o2",
              order_items: [
                {
                  id: "l2",
                  description: "Retired piece",
                  quantity: 1,
                  unit_price: 15,
                  product_id: "retired",
                },
              ],
            }),
          ]}
          loading={false}
          failed={false}
          onRetry={vi.fn()}
          onFit={onFit}
        />
      </QueryClientProvider>,
    );
    const picture = await screen.findByRole("img", { name: "Ghusn" });
    expect(picture).toHaveAttribute("src", "/variant.jpg");
    expect(catalog).toHaveBeenCalledWith("b1", ["p1", "retired"]);
    expect(screen.getByText("Chest width")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View product" })).toHaveAttribute(
      "href",
      "/pura/product/p1",
    );
    expect(screen.getByRole("button", { name: "Order again (1)" })).toBeInTheDocument();
    const retired = screen.getByText("Retired piece").closest("article")!;
    expect(within(retired).queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "My fit" }));
    expect(onFit).toHaveBeenCalledOnce();
  });
});
