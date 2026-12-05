import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { FASHION_FIT_PROFILES } from "../src/lib/addons/addon-presets";
import {
  measurementGaps,
  orderHasCustomer,
  orderHasPayment,
  workshopReadiness,
} from "../src/features/orders/lib/workshop-readiness";
import { lineSupplyFor, supplyNeedsChoice } from "../src/features/orders/lib/line-supply";

const storeProfile = { profile: { fitProfiles: FASHION_FIT_PROFILES, modules: {} } };
vi.mock("../src/hooks/use-store-profile", () => ({ useAdminStoreProfile: () => storeProfile }));
vi.mock("@/hooks/use-store-profile", () => ({ useAdminStoreProfile: () => storeProfile }));
vi.mock("../src/lib/profile-context", () => ({ useProfileOptional: () => null }));
vi.mock("@/lib/profile-context", () => ({ useProfileOptional: () => null }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));

const { SendToTailorButton } =
  await import("../src/features/supplier-orders/components/TailorButtons");
const { SendPiecesList } =
  await import("../src/features/supplier-orders/components/SendPiecesList");

const field = (key: string, value: string) => ({ key, label_ar: key, label_en: key, value });
const abaya = (fields: Array<[string, string]>, location = "custom") => ({
  id: "line-1",
  description: "عباية | غالة\nاللون: أسود",
  location,
  quantity: 1,
  custom_field_values: [
    field("fit_passport_profile", "عباية / Abaya"),
    field("fit_passport_unit", "in"),
    ...fields.map(([k, v]) => field(`fit_passport_abaya_${k}`, v)),
  ],
});

describe("a piece made to measure needs its required measurements", () => {
  it("names what is still missing, in the profile's order", () => {
    const gaps = measurementGaps(abaya([["length", "55 in"]]), FASHION_FIT_PROFILES);
    expect(gaps.map((g) => g.label_en)).toEqual(["Chest width", "Sleeve length"]);
    expect(gaps.map((g) => g.label_ar)).toEqual(["عرض الصدر", "طول الكم"]);
  });

  it("is satisfied once every required measurement is above zero", () => {
    const line = abaya([
      ["length", "55 in"],
      ["chest_width", "21"],
      ["sleeve", "26 in"],
    ]);
    expect(measurementGaps(line, FASHION_FIT_PROFILES)).toEqual([]);
    expect(
      measurementGaps(
        abaya([
          ["length", "55"],
          ["chest_width", "0"],
          ["sleeve", "26"],
        ]),
        FASHION_FIT_PROFILES,
      ).map((g) => g.key),
    ).toEqual(["chest_width"]);
  });

  it("asks nothing of a ready piece or a made-to-order piece in a stock size", () => {
    expect(measurementGaps(abaya([["length", "55"]], "main"), FASHION_FIT_PROFILES)).toEqual([]);
    expect(measurementGaps(abaya([]), FASHION_FIT_PROFILES)).toEqual([]);
    expect(measurementGaps(abaya([["length", "55"]]), [])).toEqual([]);
  });
});

describe("what stands between an order and the workshop", () => {
  it("stops on missing measurements and warns of no customer and no payment", () => {
    const readiness = workshopReadiness(
      [abaya([["length", "55"]])],
      FASHION_FIT_PROFILES,
      { hasCustomer: false, paid: false },
      "en",
    );
    expect(readiness.blockers).toHaveLength(1);
    expect(readiness.blockers[0].name).toBe("عباية | غالة");
    expect(readiness.warnings).toEqual(["no_customer", "unpaid"]);
  });

  it("knows an order's customer by its record or the name and number it was placed with", () => {
    expect(orderHasCustomer({ customer_id: "c1" })).toBe(true);
    expect(orderHasCustomer({ customer_name_snapshot: "Fatima" })).toBe(true);
    expect(orderHasCustomer({ customer_phone_snapshot: " " })).toBe(false);
    expect(orderHasCustomer({})).toBe(false);
  });

  it("reads a payment from the status or what was collected", () => {
    expect(orderHasPayment({ payment_status: "paid" })).toBe(true);
    expect(orderHasPayment({ payment_status: "partially_paid", advance_paid: 10 })).toBe(true);
    expect(orderHasPayment({ payment_status: "pending", advance_paid: 0 })).toBe(false);
  });
});

describe("where a piece with no ready stock comes from", () => {
  it("asks only when a partner shop's and one made to order would both do", () => {
    expect(supplyNeedsChoice({ mainStock: 0, partnerStock: 1, madeToOrder: true })).toBe(true);
    expect(supplyNeedsChoice({ mainStock: 2, partnerStock: 1, madeToOrder: true })).toBe(false);
    expect(supplyNeedsChoice({ mainStock: 0, partnerStock: 0, madeToOrder: true })).toBe(false);
    expect(supplyNeedsChoice({ mainStock: 0, partnerStock: 1, madeToOrder: false })).toBe(false);
    expect(lineSupplyFor({ mainStock: 0, partnerStock: 0, madeToOrder: true })).toBe("custom");
  });
});

function renderButton(lines: unknown[], order: { hasCustomer: boolean; paid: boolean }) {
  const onPlainSend = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SendToTailorButton
        brandId="brand-1"
        orderId="order-1"
        lines={lines as never}
        order={order}
        lang="en"
        title="Send to workshop"
        onPlainSend={onPlainSend}
        onSent={() => {}}
      >
        Send to workshop
      </SendToTailorButton>
    </QueryClientProvider>,
  );
  return onPlainSend;
}

describe("Send to workshop checks first", () => {
  it("does not send a piece missing its measurements, and says which", () => {
    const send = renderButton([abaya([["length", "55"]])], { hasCustomer: true, paid: true });
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop" }));
    expect(screen.getByText("Not ready for the workshop yet")).toBeTruthy();
    expect(screen.getByText(/Chest width, Sleeve length/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /anyway/ })).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it("says an unpaid order with no customer, and sends when asked to", () => {
    const send = renderButton([abaya([])], { hasCustomer: false, paid: false });
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop" }));
    expect(screen.getByText(/has no customer/)).toBeTruthy();
    expect(screen.getByText(/No payment is recorded/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop anyway" }));
    expect(send).toHaveBeenCalledWith(true);
  });

  it("goes straight on when nothing stands in the way", () => {
    const send = renderButton([abaya([])], { hasCustomer: true, paid: true });
    fireEvent.click(screen.getByRole("button", { name: "Send to workshop" }));
    expect(send).toHaveBeenCalledWith(true);
  });
});

describe("the batch send keeps a piece missing measurements", () => {
  it("cannot be ticked, and says what it lacks", () => {
    render(
      <SendPiecesList
        lines={[{ id: "line-1", description: "غالة", quantity: 1 }]}
        groups={[{ orderId: "o1", lines: [] }]}
        form={{ vendorId: "", target: "new", expectedAt: "", pieces: {} }}
        setForm={() => {}}
        prices={false}
        costProblem={() => false}
        onTyped={() => {}}
        numberFormat={null}
        lang="en"
        gaps={
          new Map([
            ["line-1", [{ key: "sleeve", label_ar: "طول الكم", label_en: "Sleeve length" }]],
          ])
        }
      />,
    );
    const box = screen.getByRole("checkbox", { name: "Send غالة" });
    expect(box.getAttribute("data-state")).toBe("unchecked");
    expect(box.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText(/Missing: Sleeve length/)).toBeTruthy();
  });
});
