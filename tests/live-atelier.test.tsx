import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  atelierContact,
  atelierJourney,
  orderHandedOver,
} from "../src/features/order-receipt/lib/order-track";
import { AtelierJourney } from "../src/features/order-receipt/components/AtelierJourney";
import { OrderTimelineTracker } from "../src/features/storefront-account/components/OrderTimelineTracker";

const base = {
  status: "confirmed",
  paymentStatus: "paid",
  fulfillmentStatus: "NEEDS_PACKING",
  fulfillmentMethod: "delivery",
  lang: "en" as const,
};
const contact = (
  fulfillmentStatus: string,
  over: Partial<Parameters<typeof atelierContact>[0]> = {},
) =>
  atelierContact({
    status: "confirmed",
    fulfillmentStatus,
    fulfillmentMethod: "delivery",
    tailored: true,
    chat: "https://wa.me/97312345678",
    number: "PL-123",
    lang: "en",
    ...over,
  });

describe("Live Atelier", () => {
  it("only reports the workshop stage when the order has been sent there", () => {
    expect(atelierJourney(base)).toMatchObject({ current: 0, title: "Awaiting preparation" });
    expect(
      atelierJourney({
        ...base,
        fulfillmentStatus: "SENT_TO_TAILOR",
        makingLabel: "In the atelier",
      }),
    ).toMatchObject({ current: 1, title: "In the atelier" });
    expect(atelierJourney({ ...base, fulfillmentStatus: "RECEIVED_FROM_TAILOR" })).toMatchObject({
      current: 2,
      title: "Returned from the workshop",
    });
    expect(atelierJourney({ ...base, fulfillmentStatus: "PACKING" })).toMatchObject({
      current: 2,
      title: "Being packed",
    });
  });
  it("does not turn assignment or readiness into dispatch", () => {
    expect(atelierJourney({ ...base, fulfillmentStatus: "ASSIGNED" })).toMatchObject({
      current: null,
      title: "Courier assigned",
    });
    expect(atelierJourney({ ...base, fulfillmentStatus: "READY_FOR_DELIVERY" })).toMatchObject({
      current: 2,
      title: "Ready for delivery",
    });
    expect(atelierJourney({ ...base, fulfillmentStatus: "OUT_FOR_DELIVERY" })).toMatchObject({
      current: 3,
      title: "On the way",
    });
    expect(
      atelierJourney({
        ...base,
        fulfillmentStatus: "READY_FOR_PICKUP",
        fulfillmentMethod: "pickup",
      }),
    ).toMatchObject({ current: 3, title: "Ready to collect" });
  });
  it("stops the journey on failures, refunds, returns and cancellation even with a stale stage", () => {
    for (const status of ["cancelled", "refunded", "voided", "failed", "returned", "draft"]) {
      expect(atelierJourney({ ...base, status, fulfillmentStatus: "COMPLETED" })).toBeNull();
      expect(orderHandedOver(status, "COMPLETED")).toBe(false);
    }
    expect(atelierJourney({ ...base, fulfillmentStatus: "CANCELLED" })).toBeNull();
    expect(atelierJourney({ ...base, fulfillmentStatus: "DELIVERY_FAILED" })).toBeNull();
  });
  it("offers only the appropriate contextual request, never an automatic edit", () => {
    expect(contact("ON_HOLD")).toMatchObject({
      label: "Change measurements",
      url: expect.stringContaining("PL-123"),
    });
    expect(contact("SENT_TO_TAILOR")).toBeNull();
    expect(contact("COMPLETED")).toMatchObject({ label: "Ask for an alteration" });
    expect(contact("COMPLETED", { status: "refunded" })).toBeNull();
    expect(contact("ON_HOLD", { chat: null })).toBeNull();
    expect(contact("ON_HOLD", { tailored: false })).toBeNull();
    expect(contact("ON_HOLD", { fulfillmentMethod: "digital" })).toBeNull();
  });
  it("renders the localized journey with only one current stage", () => {
    const { rerender } = render(<AtelierJourney {...base} fulfillmentStatus="SENT_TO_TAILOR" />);
    const region = screen.getByRole("region", { name: "Made-to-order journey" });
    expect(within(region).getByRole("heading", { name: "Being made" })).toBeInTheDocument();
    expect(region.querySelectorAll('[aria-current="step"]')).toHaveLength(1);
    rerender(
      <AtelierJourney
        {...base}
        lang="ar"
        fulfillmentMethod="pickup"
        fulfillmentStatus="READY_FOR_PICKUP"
      />,
    );
    const ar = screen.getByRole("region", { name: "رحلة الطلب المصنوع حسب الطلب" });
    expect(ar).toHaveAttribute("dir", "rtl");
    expect(ar.querySelector('[aria-current="step"]')).toHaveTextContent("جاهز للاستلام");
  });
  it("leaves ready orders on their normal timeline and does not show progress for cancelled orders", () => {
    const props = { ...base, isAr: false, t: (_ar: string, en: string) => en };
    const { rerender } = render(<OrderTimelineTracker {...props} tailored={false} />);
    expect(screen.queryByRole("region", { name: "Made-to-order journey" })).toBeNull();
    expect(screen.getByText("Placed")).toBeInTheDocument();
    rerender(<OrderTimelineTracker {...props} tailored fulfillmentStatus="CANCELLED" />);
    expect(screen.getByRole("status")).toHaveTextContent("This order was cancelled");
  });
});
