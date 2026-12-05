import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FASHION_FIT_PROFILES } from "../src/lib/addons/addon-presets";
import {
  MEASUREMENTS_CONFIRMED,
  MEASUREMENTS_SENT,
  beforeWorkshop,
  confirmationState,
  measurementConfirmMessage,
  piecePrints,
  piecesToConfirm,
} from "../src/features/orders/lib/measurement-confirm";
import { workshopReadiness } from "../src/features/orders/lib/workshop-readiness";

const logs = vi.hoisted(() => ({ rows: [] as unknown[], written: [] as unknown[] }));
const logsModule = async (original: () => Promise<object>) => {
  const { queryOptions } = await import("@tanstack/react-query");
  return {
    ...(await original()),
    activityLogsQueries: {
      forOrder: (brandId: string, orderId: string) =>
        queryOptions({
          queryKey: ["activity_logs", "order", brandId, orderId],
          queryFn: async () => logs.rows as never[],
        }),
    },
    invalidateActivityLogs: async () => {},
  };
};
vi.mock("../src/lib/data/activity-logs", (original) => logsModule(original));
vi.mock("@/lib/data/activity-logs", (original) => logsModule(original));
vi.mock("../src/lib/activity-log", () => ({
  logActivity: async (row: unknown) => void logs.written.push(row),
}));
vi.mock("@/lib/activity-log", () => ({
  logActivity: async (row: unknown) => void logs.written.push(row),
}));
// Order staff on the card; nobody on the button, which then moves the stage alone.
const who = vi.hoisted(() => ({
  profile: { isAdmin: true, hasPermission: () => true, canViewFinancials: true } as object | null,
}));
vi.mock("../src/lib/profile-context", () => ({ useProfileOptional: () => who.profile }));
vi.mock("@/lib/profile-context", () => ({ useProfileOptional: () => who.profile }));
vi.mock("../src/hooks/use-order-number", () => ({ useOrderNumberFormat: () => null }));
vi.mock("@/hooks/use-order-number", () => ({ useOrderNumberFormat: () => null }));
const storeProfile = { profile: { fitProfiles: FASHION_FIT_PROFILES, modules: {} } };
vi.mock("../src/hooks/use-store-profile", () => ({ useAdminStoreProfile: () => storeProfile }));
vi.mock("@/hooks/use-store-profile", () => ({ useAdminStoreProfile: () => storeProfile }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

const { MeasurementConfirmCard } =
  await import("../src/features/orders/components/MeasurementConfirmCard");
const { SendToTailorButton } =
  await import("../src/features/supplier-orders/components/TailorButtons");

const field = (key: string, value: string, ar = key, en = key) => ({
  key,
  label_ar: ar,
  label_en: en,
  value,
});
const ID = "11111111-1111-4111-8111-111111111111";
const abaya = (length = "55") => ({
  id: ID,
  description: "عباية | غالة",
  location: "custom",
  quantity: 1,
  selected_variant: { size: null, color: "أسود" },
  custom_field_values: [
    field("fit_passport_profile", "عباية / Abaya"),
    field("fit_passport_unit", "in"),
    field("fit_passport_abaya_length", length, "الطول الكامل", "Full length"),
    field("fit_passport_abaya_chest_width", "21 in", "عرض الصدر", "Chest width"),
    field("fit_passport_abaya_sleeve", "26", "طول الكم", "Sleeve length"),
    field("tailoring_notes", "أزرار كاملة"),
  ],
});

describe("which pieces the customer is asked to check", () => {
  it("is the saved pieces made to measure, never a ready one or one not saved yet", () => {
    expect(piecesToConfirm([abaya()]).map((l) => l.id)).toEqual([ID]);
    expect(piecesToConfirm([{ ...abaya(), location: "main" }])).toEqual([]);
    expect(piecesToConfirm([{ ...abaya(), id: "draft_1" }])).toEqual([]);
  });

  it("is asked only before the workshop", () => {
    expect(beforeWorkshop("PENDING")).toBe(true);
    expect(beforeWorkshop(null)).toBe(true);
    expect(beforeWorkshop("SENT_TO_TAILOR")).toBe(false);
  });
});

describe("the message to the customer", () => {
  it("lists each measurement with its unit and the notes, in their language, with no price", () => {
    const text = measurementConfirmMessage({
      lang: "ar",
      storeName: "بيورا",
      customerName: "فاطمة علي",
      invoiceNumber: 1115,
      numberFormat: { order_number_prefix: "PL", order_number_digits: null },
      pieces: [{ name: "غالة", line: abaya() }],
    });
    expect(text).toContain("مرحباً فاطمة،");
    expect(text).toContain("رقم PL1115 من بيورا");
    expect(text).toContain("*غالة · أسود*");
    expect(text).toContain("• الطول الكامل: 55 إنش");
    expect(text).toContain("• عرض الصدر: 21 إنش");
    expect(text).toContain("ملاحظات: أزرار كاملة");
    expect(text).not.toMatch(/عباية \/ Abaya|fit_passport/);
    expect(text).not.toMatch(/د\.ب|BHD/);
    const fromText = measurementConfirmMessage({
      lang: "en",
      storeName: "Pura",
      invoiceNumber: 1115,
      pieces: [{ name: "Abaya | Ghusn\nColour: أسود", line: abaya() }],
    });
    expect(fromText).toContain("*Abaya | Ghusn · أسود*");
    expect(fromText).toContain("Full length: 55 in");
  });
});

describe("where the confirmation stands", () => {
  const entry = (action: string, line = abaya(), at = "2026-12-05T10:00:00Z") => ({
    action,
    created_at: at,
    metadata: { pieces: piecePrints([line]) },
  });

  it("goes from not asked to waiting to confirmed", () => {
    expect(confirmationState([], [abaya()]).state).toBe("not_asked");
    expect(confirmationState([entry(MEASUREMENTS_SENT)], [abaya()]).state).toBe("waiting");
    expect(
      confirmationState(
        [entry(MEASUREMENTS_CONFIRMED), { action: "status_change" }, entry(MEASUREMENTS_SENT)],
        [abaya()],
      ),
    ).toEqual({ state: "confirmed", at: "2026-12-05T10:00:00Z" });
  });

  it("is not confirmed once a measurement changed after the customer saw it", () => {
    expect(confirmationState([entry(MEASUREMENTS_CONFIRMED)], [abaya("56")]).state).toBe("changed");
  });

  it("warns before the workshop, and only when it is known", () => {
    const order = { hasCustomer: true, paid: true };
    expect(workshopReadiness([], [], { ...order, confirmed: false }, "en").warnings).toEqual([
      "unconfirmed",
    ]);
    expect(workshopReadiness([], [], order, "en").warnings).toEqual([]);
  });
});

function renderCard() {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MeasurementConfirmCard
        brandId="brand-1"
        order={{
          id: "22222222-2222-4222-8222-222222222222",
          invoice_number: 1115,
          fulfillment_status: "PENDING",
          language: "ar",
          customer_name_snapshot: "Fatima",
          customer_phone_snapshot: "+973 3995 0016",
        }}
        items={[abaya()]}
        products={[]}
        storeName="Pura"
        lang="en"
      />
    </QueryClientProvider>,
  );
}

describe("the confirmation card", () => {
  it("sends the measurements on WhatsApp in the customer's language and records it", async () => {
    logs.rows = [];
    logs.written = [];
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderCard();
    expect(await screen.findByText(/has not confirmed the measurements/)).toBeTruthy();
    const button = screen.getByRole("button", { name: "Send to the customer" });
    await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
    fireEvent.click(button);
    await waitFor(() => expect(logs.written).toHaveLength(1));
    const url = String(open.mock.calls[0][0]);
    expect(url).toContain("wa.me/97339950016");
    expect(decodeURIComponent(url)).toContain("الطول الكامل: 55 إنش");
    expect(logs.written[0]).toMatchObject({
      action: MEASUREMENTS_SENT,
      metadata: { pieces: piecePrints([abaya()]) },
    });
    open.mockRestore();
  });

  it("records the customer's yes, then says so", async () => {
    logs.rows = [
      {
        action: MEASUREMENTS_CONFIRMED,
        created_at: "2026-12-05T10:00:00Z",
        metadata: { pieces: piecePrints([abaya()]) },
      },
    ];
    renderCard();
    expect(await screen.findByText(/The customer confirmed the measurements on/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Customer confirmed" })).toBeNull();
  });
});

describe("Send to workshop asks about an unconfirmed piece", () => {
  beforeEach(() => {
    who.profile = null;
  });

  it("says the customer has not confirmed, and sends when asked to", async () => {
    logs.rows = [];
    const send = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SendToTailorButton
          brandId="brand-1"
          orderId="22222222-2222-4222-8222-222222222222"
          lines={[abaya()] as never}
          order={{ hasCustomer: true, paid: true }}
          lang="en"
          title="Send to workshop"
          onPlainSend={send}
          onSent={() => {}}
        >
          Send to workshop
        </SendToTailorButton>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop" }));
    expect(await screen.findByText(/has not confirmed the measurements yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop anyway" }));
    expect(send).toHaveBeenCalledWith(true);
  });

  it("goes straight on once the customer confirmed", async () => {
    logs.rows = [
      {
        action: MEASUREMENTS_CONFIRMED,
        created_at: "2026-12-05T10:00:00Z",
        metadata: { pieces: piecePrints([abaya()]) },
      },
    ];
    const send = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SendToTailorButton
          brandId="brand-1"
          orderId="22222222-2222-4222-8222-222222222222"
          lines={[abaya()] as never}
          order={{ hasCustomer: true, paid: true }}
          lang="en"
          title="Send to workshop"
          onPlainSend={send}
          onSent={() => {}}
        >
          Send to workshop
        </SendToTailorButton>
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop" }));
    await waitFor(() => expect(send).toHaveBeenCalledWith(true));
  });
});
