import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  searchSettings,
  settingHref,
  settingPage,
  settingPlace,
} from "../src/features/settings/lib/settings-search";

// The tidy-up of the ease-of-use review (2026-11-28): settings another page owns are found by
// search and open that page, and an empty report says what to try instead of "No data".

const state = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => state.navigate }));

const { ReportEmpty, reportEmptyText } = await import("../src/components/reports/ReportEmpty");

describe("a setting another page owns", () => {
  it("is found by search and opens that page", () => {
    const [pause] = searchSettings("pause orders", null);
    expect(pause.key).toBe("orders_paused_until");
    expect(settingPage(pause)).toBe("dashboard");
    expect(settingPlace(pause, "en")).toBe("Dashboard");
    expect(settingPlace(pause, "ar")).toBe("لوحة التحكم");
    expect(settingHref(pause, "pura")).toBe("/admin/b/pura/dashboard");

    const lowStock = searchSettings("low stock", null).find(
      (e) => e.key === "low_stock_threshold",
    )!;
    expect(settingHref(lowStock, "pura")).toBe("/admin/b/pura/inventory");
  });

  it("is left out for a person who may not open its page", () => {
    const keys = (mayOpen: (page: string) => boolean) =>
      searchSettings("low stock", null, 8, { mayOpen }).map((e) => e.key);
    expect(keys(() => true)).toContain("low_stock_threshold");
    expect(keys((page) => page !== "inventory")).not.toContain("low_stock_threshold");
    // A setting on the Settings page needs Settings.
    expect(searchSettings("logo", null, 8, { mayOpen: (page) => page !== "settings" })).toEqual([]);
  });
});

describe("an empty report", () => {
  it("says what is missing and what to try, and offers the first order or product", () => {
    render(<ReportEmpty kind="sales" lang="en" slug="pura" />);
    expect(screen.getByText("No sales in this period")).toBeTruthy();
    expect(screen.getByText(/Try a longer period/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Record an order/ }));
    expect(state.navigate).toHaveBeenCalledWith({ href: "/admin/b/pura/orders/new" });
    fireEvent.click(screen.getByRole("button", { name: /Add a product/ }));
    expect(state.navigate).toHaveBeenLastCalledWith({
      href: "/admin/b/pura/inventory?action=new",
    });
  });

  it("is only words in a chart's own space, and in the reader's language", () => {
    render(<ReportEmpty kind="orders" lang="ar" compact slug="pura" />);
    expect(screen.getByText("لا طلبات في هذه الفترة")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(reportEmptyText("export", "en")).toBe(
      "There is nothing to export in this period. Try a longer period. This fills in as orders come in.",
    );
  });
});
