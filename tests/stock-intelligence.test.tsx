import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { stockIntelligence } from "../src/features/inventory/lib/stock-intelligence";
import { InventoryInsights } from "../src/features/inventory/components/InventoryInsights";
import { stockDemandRate } from "../src/lib/stock-demand";
import type { Product, Variant } from "../src/features/inventory/types";

const now = new Date("2026-12-28T12:00:00Z");
const old = "2026-10-01T00:00:00Z";
const product = (id: string, extra: Partial<Product> = {}) =>
  ({ id, name: id, is_active: true, cost_price: 5, ...extra }) as Product;
const variant = (
  id: string,
  product_id: string,
  stock_main: number,
  extra: Partial<Variant> = {},
) =>
  ({
    id,
    product_id,
    stock_main,
    stock_incubator: 100,
    created_at: old,
    cost_price: 0,
    ...extra,
  }) as Variant;
const sale = (variant_id: string, quantity: number, created_at = "2026-12-20T00:00:00Z") => ({
  created_at,
  order_items: [{ variant_id, quantity }],
});

describe("store shelf intelligence", () => {
  it("ranks demand, compares main stock only, and values slow pieces at entered cost", () => {
    const result = stockIntelligence({
      products: [product("p"), product("unknown", { cost_price: 0 })],
      variants: [
        variant("risk", "p", 2),
        variant("soldout", "p", 0),
        variant("slow", "p", 20),
        variant("none", "unknown", 3),
      ],
      orders: [sale("risk", 45), sale("soldout", 9), sale("slow", 1)],
      now,
      canViewCosts: true,
    });
    expect(result.risk.map((r) => [r.variantId, r.coverage])).toEqual([
      ["soldout", 0],
      ["risk", 2],
    ]);
    expect(result.best.map((r) => r.variantId)).toEqual(["risk", "soldout", "slow"]);
    expect(result.slow.map((r) => r.variantId)).toEqual(["none", "slow"]);
    expect(result.slowKnownCost).toBe(100);
    expect(result.slowPieces).toBe(23);
    expect(result.slowPiecesWithoutCost).toBe(3);
  });

  it("does not classify recently listed or unknown-age stock as slow, or expose costs to unauthorized staff", () => {
    const result = stockIntelligence({
      products: [
        product("p"),
        product("made", { is_made_to_order: true }),
        product("hidden", { is_active: false }),
        product("service", { item_kind: "service" }),
        product("bundle", { is_package: true }),
        { ...product("untracked"), tracks_inventory: false },
      ],
      variants: [
        variant("new", "p", 20, { created_at: "2026-12-27" }),
        variant("unknown", "p", 10, { created_at: undefined }),
        variant("old", "p", 9),
        ...["made", "hidden", "service", "bundle", "untracked"].map((id) => variant(id, id, 10)),
      ],
      orders: ["made", "hidden", "service", "bundle", "untracked"].map((id) => sale(id, 90)),
      now,
      canViewCosts: false,
    });
    expect(result.slow.map((r) => r.variantId)).toEqual(["old"]);
    expect(result.slow[0].knownCost).toBeNull();
    expect(result.slowKnownCost).toBeNull();
    expect(result.best).toEqual([]);
    expect(result.risk).toEqual([]);
  });

  it("ignores malformed, future, out-of-window and invalid quantity records", () => {
    const result = stockIntelligence({
      products: [product("p")],
      variants: [variant("v", "p", 10)],
      orders: [
        sale("v", 2),
        sale("v", -10),
        sale("v", 1.5),
        sale("v", 30, "2027-01-01"),
        sale("v", 30, "bad"),
        sale("v", 30, "2026-10-01"),
      ],
      now,
      canViewCosts: false,
    });
    expect(result.best[0].sold).toBe(2);
    expect(stockDemandRate(45, "bad", now)).toBe(1);
    expect(stockDemandRate(45, "2027-01-01", now)).toBe(1);
  });
});

describe("inventory insights panel", () => {
  const props = {
    products: [product("p")],
    variants: [variant("v", "p", 9)],
    sales: [],
    currency: "BHD",
    lang: "en" as const,
    canViewCosts: false,
    onEdit: vi.fn(),
  };
  it("shows failed history as unavailable instead of no sales, and retries", () => {
    const retry = vi.fn();
    const { container } = render(<InventoryInsights {...props} state="failed" onRetry={retry} />);
    container.querySelector("details")!.open = true;
    expect(screen.getByRole("alert")).toHaveTextContent("Sales history unavailable");
    expect(screen.queryByText("No matching product options.")).not.toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });
  it("hides cost from unauthorized staff and opens the actual product", () => {
    const { container } = render(
      <InventoryInsights
        {...props}
        state="ready"
        variants={[variant("v", "p", 9, { created_at: "2000-01-01" })]}
      />,
    );
    container.querySelector("details")!.open = true;
    fireEvent.click(screen.getByRole("button", { name: /Slow-moving/ }));
    expect(screen.queryByText(/Slow stock at recorded cost/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "p" }));
    expect(props.onEdit).toHaveBeenCalledWith(props.products[0]);
  });
});
