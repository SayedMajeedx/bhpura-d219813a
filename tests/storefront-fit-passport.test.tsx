import React from "react";
import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The account tab mounts the addon through <AddonSlot placement="storefront.account.tab">;
// every declared placement is checked in tests/addon-contributions-consumed.test.ts.

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }));
const db = vi.hoisted(() => ({
  upsert: vi.fn(() => ({
    select: () => ({ maybeSingle: async () => ({ data: { version: 1 }, error: null }) }),
  })),
  read: vi.fn(async (_table: string): Promise<{ data: unknown; error?: Error }> => ({
    data: null,
  })),
  filter: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));
const client = {
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "auth-1" } } }) },
    from: (table: string) => ({
      select: () => ({
        eq: (column: string, value: string) => {
          db.filter(table, column, value);
          return {
            eq: (column: string, value: string) => {
              db.filter(table, column, value);
              return { maybeSingle: () => db.read(table) };
            },
          };
        },
      }),
      upsert: db.upsert,
    }),
  },
};
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);
const storefront = {
  settings: {},
  brand: { id: "b1", slug: "pura", name_en: "Pura" },
  lang: "en",
  t: (_ar: string, en: string) => en,
  session: { user: { id: "auth-1" } },
};
vi.mock("../src/lib/storefront-context", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useStorefront: () => storefront,
}));
vi.mock("@/lib/storefront-context", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useStorefront: () => storefront,
}));

const { StorefrontFitPassport } =
  await import("../src/addons/fit-passport/components/storefront/StorefrontFitPassport");
const { ProductFitPassportSection } =
  await import("../src/addons/fit-passport/components/storefront/ProductFitPassportSection");

beforeEach(() => {
  vi.clearAllMocks();
  db.read.mockImplementation(async () => ({ data: null }));
});

const renderPassport = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StorefrontFitPassport brandId="b1" customerId="c1" isAr={false} />
    </QueryClientProvider>,
  );
// 24 inches is a plausible value for every field (a length, a sleeve, a shoulder width).
const fillMeasurements = async (value = "24") => {
  for (const field of await screen.findAllByRole("spinbutton")) {
    fireEvent.change(field, { target: { value } });
  }
};

describe("storefront Fit Passport", () => {
  it("requires consent before saving measurements", async () => {
    renderPassport();
    await fillMeasurements();
    fireEvent.click(screen.getByRole("button", { name: "Save Fit Passport" }));
    expect(toast.error).toHaveBeenCalledWith("Please consent to storing your measurements.");
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("does not import an unrelated guest's measurements into a signed-in account", async () => {
    const key = "pura_guest_fit_passport_pura_abaya";
    localStorage.setItem(key, JSON.stringify({ draft: { chest_width: 24 }, unit: "in" }));
    try {
      renderPassport();
      const fields = await screen.findAllByRole("spinbutton");
      expect(fields.every((field) => (field as HTMLInputElement).value === "")).toBe(true);
      expect(db.upsert).not.toHaveBeenCalled();
    } finally {
      localStorage.removeItem(key);
    }
  });

  it("saves reusable measurements to the signed-in customer's own record", async () => {
    renderPassport();
    await fillMeasurements();
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: "Save Fit Passport" }));
    await waitFor(() => expect(db.upsert).toHaveBeenCalledTimes(1));
    expect(db.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        brand_id: "b1",
        customer_id: "c1",
        consent_to_store: true,
      }),
      { onConflict: "brand_id,customer_id" },
    );
    expect(db.upsert).not.toHaveBeenCalledWith(
      expect.objectContaining({ auth_user_id: expect.anything() }),
      expect.anything(),
    );
    expect(toast.success).toHaveBeenCalledWith("Measurements saved successfully");
  });

  it("does not save measurements that cannot be right", async () => {
    renderPassport();
    await fillMeasurements("655");
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: "Save Fit Passport" }));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Check these measurements:/));
    expect(db.upsert).not.toHaveBeenCalled();
  });

  it("restricts writes to the authenticated customer's own record", () => {
    const migration = readFileSync(
      "supabase/migrations/20260903220000_storefront_fit_passport_access.sql",
      "utf8",
    );
    expect(migration).toContain("auth_user_id = auth.uid()");
    expect(migration).toContain("brand_id = customer_fit_passports.brand_id");
  });

  it("loads the real customer ID on a product and converts the measurements before saving", async () => {
    db.read.mockImplementation(async (table) => ({
      data:
        table === "customers"
          ? { id: "c1" }
          : {
              measurements: { abaya: { length: 54, chest_width: 24, sleeve: 24 } },
              preferred_length_unit: "in",
              tailoring_notes: null,
            },
    }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProductFitPassportSection
          product={{ id: "p1", category: "abaya", name: "Abaya" }}
          customFields={[{ key: "passport_abaya_length" }]}
        />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(screen.getByRole("spinbutton", { name: /full length/i })).toHaveValue(54),
    );
    expect(db.filter).toHaveBeenCalledWith("customers", "auth_user_id", "auth-1");
    expect(db.filter).toHaveBeenCalledWith("customer_fit_passports", "customer_id", "c1");
    expect(db.filter).not.toHaveBeenCalledWith(
      "customer_fit_passports",
      "auth_user_id",
      expect.anything(),
    );
    fireEvent.click(screen.getByRole("button", { name: /cm/i }));
    expect(screen.getByRole("spinbutton", { name: /full length/i })).toHaveValue(137.16);
    fireEvent.click(screen.getByRole("button", { name: "Save to my account" }));
    await waitFor(() =>
      expect(db.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_id: "c1",
          brand_id: "b1",
          preferred_length_unit: "cm",
          measurements: expect.objectContaining({
            abaya: expect.objectContaining({ length: 137.16 }),
          }),
        }),
        { onConflict: "brand_id,customer_id" },
      ),
    );
  });
});
