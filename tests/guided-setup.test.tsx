import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  firstOpenStep,
  guidedSteps,
  opensBySelf,
  setupStepDone,
  type SetupFacts,
} from "../src/features/launch/lib/guided-setup";

// The guided first hour (the six screens the owner agreed on 2026-11-28): a new store's look,
// first product, payment, delivery, WhatsApp and a look at the store, each saving what it asks,
// each skippable, opening on the first still to do.

const none: SetupFacts = {
  logo: false,
  colour: false,
  products: false,
  payments: false,
  delivery: false,
  whatsapp: false,
  previewed: false,
};

describe("the guided setup's screens", () => {
  it("are six for a shop, fewer where a screen means nothing", () => {
    expect(guidedSteps({ services: false, catalog: false })).toEqual([
      "look",
      "product",
      "payment",
      "delivery",
      "whatsapp",
      "preview",
    ]);
    expect(guidedSteps({ services: true, catalog: false })).not.toContain("delivery");
    expect(guidedSteps({ services: false, catalog: true })).toEqual([
      "look",
      "product",
      "whatsapp",
      "preview",
    ]);
  });

  it("open on the first one still to do", () => {
    const steps = guidedSteps({ services: false, catalog: false });
    expect(firstOpenStep(steps, none)).toBe(0);
    // A logo without a colour is not a finished look.
    expect(setupStepDone("look", { ...none, logo: true })).toBe(false);
    expect(firstOpenStep(steps, { ...none, logo: true, colour: true, products: true })).toBe(2);
    expect(
      firstOpenStep(steps, {
        ...none,
        ...Object.fromEntries(Object.keys(none).map((k) => [k, true])),
      }),
    ).toBe(0);
  });

  it("open by themselves once, for a new store, to someone who may change its settings", () => {
    expect(opensBySelf({ shownBefore: false, done: 0, mayChangeSettings: true })).toBe(true);
    expect(opensBySelf({ shownBefore: false, done: 1, mayChangeSettings: true })).toBe(true);
    expect(opensBySelf({ shownBefore: false, done: 3, mayChangeSettings: true })).toBe(false);
    expect(opensBySelf({ shownBefore: true, done: 0, mayChangeSettings: true })).toBe(false);
    expect(opensBySelf({ shownBefore: false, done: 0, mayChangeSettings: false })).toBe(false);
  });
});

const state = vi.hoisted(() => ({
  steps: [] as { id: string; isComplete: boolean }[],
  settings: {} as Record<string, unknown>,
  save: vi.fn(async () => undefined),
}));

const launchMock = vi.hoisted(() => () => ({
  useLaunchChecklist: () => ({
    steps: state.steps,
    completed: state.steps.filter((s) => s.isComplete).length,
    total: state.steps.length,
    ready: true,
    storefrontUrl: "https://pura.boutq.store/pura",
    milestones: {
      handlePreviewStorefront: vi.fn(),
      handleCopyStoreLink: vi.fn(),
    },
  }),
}));
vi.mock("../src/features/launch/hooks/use-launch-checklist", launchMock);
vi.mock("@/features/launch/hooks/use-launch-checklist", launchMock);
const settingsMock = vi.hoisted(() => () => ({
  businessSettingsQueries: {
    detail: (id: string) => ({ queryKey: ["bs", id], queryFn: async () => state.settings }),
  },
  saveBusinessSettings: state.save,
  invalidateBusinessSettings: async () => undefined,
}));
vi.mock("../src/lib/data/business-settings", settingsMock);
vi.mock("@/lib/data/business-settings", settingsMock);
const profileMock = vi.hoisted(() => () => ({
  useAdminStoreProfile: () => ({
    profile: { modules: { bookings: false, stock: true, shipping: true } },
  }),
}));
vi.mock("../src/hooks/use-store-profile", profileMock);
vi.mock("@/hooks/use-store-profile", profileMock);
const currencyMock = vi.hoisted(() => () => ({ useStoreCurrency: () => "BHD" }));
vi.mock("../src/hooks/use-store-currency", currencyMock);
vi.mock("@/hooks/use-store-currency", currencyMock);
const dialogMock = vi.hoisted(() => () => ({ ProductDialog: () => null }));
vi.mock("../src/features/inventory/components/ProductDialog", dialogMock);
vi.mock("@/features/inventory/components/ProductDialog", dialogMock);
vi.mock("../src/lib/r2-upload", () => ({ uploadPublicMedia: vi.fn() }));
vi.mock("@/lib/r2-upload", () => ({ uploadPublicMedia: vi.fn() }));

const { GuidedSetup } = await import("../src/features/launch/components/GuidedSetup");

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <GuidedSetup open onOpenChange={vi.fn()} brandId="b1" slug="pura" lang="en" />
    </QueryClientProvider>,
  );

describe("the guided setup", () => {
  beforeEach(() => {
    state.save.mockClear();
    state.settings = {};
    state.steps = [];
  });

  it("opens on the first screen still to do", async () => {
    state.steps = [
      { id: "logo", isComplete: true },
      { id: "palette", isComplete: true },
      { id: "products", isComplete: true },
    ];
    show();
    expect(await screen.findByText("Step 3 of 6")).toBeTruthy();
    expect(screen.getByText("How customers pay")).toBeTruthy();
  });

  it("asks for a BenefitPay account before saving BenefitPay", async () => {
    state.steps = [
      { id: "logo", isComplete: true },
      { id: "palette", isComplete: true },
      { id: "products", isComplete: true },
    ];
    show();
    fireEvent.click(await screen.findByRole("switch", { name: "BenefitPay" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(await screen.findByText("Write your BenefitPay number or IBAN.")).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("BenefitPay number or IBAN"), {
      target: { value: "BH12 3456" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() =>
      expect(state.save).toHaveBeenCalledWith("b1", {
        cod_enabled: true,
        benefit_enabled: true,
        benefit_account_number: "BH12 3456",
      }),
    );
    expect(await screen.findByText("Step 4 of 6")).toBeTruthy();
  });

  it("saves the colour picked, and lets a screen be skipped", async () => {
    show();
    // The screen draws once the store's settings are read.
    fireEvent.click(await screen.findByRole("radio", { name: "#1f3a5f" }));
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() => expect(state.save).toHaveBeenCalled());
    const [, patch] = state.save.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(patch.storefront_accent_color).toBe("#1f3a5f");
    expect((patch.brand_palette as { source: string }).source).toBe("manual");
    expect(await screen.findByText("Step 2 of 6")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    expect(await screen.findByText("Step 3 of 6")).toBeTruthy();
  });

  it("leaves a store's own colours alone when no colour is picked", async () => {
    state.settings = { storefront_accent_color: "#7a4a3a", logo_url: "https://media/logo.png" };
    show();
    await screen.findByRole("radio", { name: "#7a4a3a" });
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(await screen.findByText("Step 2 of 6")).toBeTruthy();
    expect(state.save).not.toHaveBeenCalled();
  });

  it("takes a WhatsApp number only with its country code", async () => {
    state.steps = ["logo", "palette", "products", "payments", "fulfillment"].map((id) => ({
      id,
      isComplete: true,
    }));
    show();
    fireEvent.change(await screen.findByLabelText("WhatsApp number"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    expect(await screen.findByText(/with its country code/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("WhatsApp number"), {
      target: { value: "+973 3995 0016" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save and continue" }));
    await waitFor(() =>
      expect(state.save).toHaveBeenCalledWith("b1", { whatsapp_number: "+973 3995 0016" }),
    );
  });
});
