import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  brand: { id: "pura-id", slug: "pura" },
  settings: { analytics_consent_required: true },
  searchStr: "?utm_source=instagram",
  setFunnelRecording: vi.fn(),
  rememberAdClick: vi.fn(),
  trackStorefrontEvent: vi.fn(),
  setStorefrontAnalyticsConfig: vi.fn(),
}));
const storefront = vi.hoisted(() => () => ({
  useStorefront: () => ({
    brand: state.brand,
    settings: state.settings,
    lang: "en",
    t: (_ar: string, en: string) => en,
  }),
}));
vi.mock("@/lib/storefront-context", storefront);
vi.mock("../src/lib/storefront-context", storefront);
vi.mock("@tanstack/react-router", () => ({
  useLocation: () => ({ pathname: "/pura", searchStr: state.searchStr }),
}));
const analytics = vi.hoisted(() => () => ({
  setFunnelRecording: state.setFunnelRecording,
  rememberAdClick: state.rememberAdClick,
  trackStorefrontEvent: state.trackStorefrontEvent,
  setStorefrontAnalyticsConfig: state.setStorefrontAnalyticsConfig,
}));
vi.mock("@/lib/storefront-analytics", analytics);
vi.mock("../src/lib/storefront-analytics", analytics);
const { StorefrontAnalytics } = await import("../src/components/storefront-analytics");

describe("consent before campaign tracking", () => {
  beforeEach(() => {
    localStorage.clear();
    state.brand = { id: "pura-id", slug: "pura" };
    vi.clearAllMocks();
  });

  it("does not record a draft choice before it is saved", async () => {
    render(<StorefrontAnalytics />);
    fireEvent.click(await screen.findByRole("button", { name: "Customize" }));
    fireEvent.click(screen.getByRole("switch", { name: "Analytics" }));
    fireEvent.click(screen.getByRole("switch", { name: "Marketing" }));
    expect(state.setFunnelRecording).not.toHaveBeenCalledWith({ slug: "pura", allowed: true });
    expect(state.rememberAdClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Save choices" }));
    await waitFor(() =>
      expect(state.setFunnelRecording).toHaveBeenLastCalledWith({ slug: "pura", allowed: true }),
    );
    expect(state.rememberAdClick).toHaveBeenCalledWith("pura-id", "?utm_source=instagram");
  });

  it("keeps the ad's click though the shopper answered on a later page", async () => {
    state.searchStr = "?fbclid=IwAR2abc";
    const view = render(<StorefrontAnalytics />);
    await screen.findByRole("button", { name: "Accept all" });
    state.searchStr = "";
    view.rerender(<StorefrontAnalytics />);
    expect(state.rememberAdClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Accept all" }));
    await waitFor(() =>
      expect(state.rememberAdClick).toHaveBeenCalledWith("pura-id", "?fbclid=IwAR2abc"),
    );
  });

  it("does not carry a brand's consent into another brand", async () => {
    localStorage.setItem(
      "boutq-consent:pura-id",
      JSON.stringify({ decided: true, analytics: true, marketing: true }),
    );
    const view = render(<StorefrontAnalytics />);
    await waitFor(() =>
      expect(state.setFunnelRecording).toHaveBeenLastCalledWith({ slug: "pura", allowed: true }),
    );
    state.brand = { id: "another-id", slug: "another" };
    view.rerender(<StorefrontAnalytics />);
    expect(await screen.findByRole("button", { name: "Accept all" })).toBeInTheDocument();
    expect(state.setFunnelRecording).not.toHaveBeenCalledWith({ slug: "another", allowed: true });
    expect(state.rememberAdClick.mock.calls.map(([id]) => id)).not.toContain("another-id");
  });
});
