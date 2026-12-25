import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  blankZone,
  draftOfZone,
  feeFromText,
  missingEstimate,
  toggleCountry,
  withZone,
  withZoneMethodToggled,
  zonePreset,
  zoneProblem,
} from "../src/features/settings/lib/shipping-zones";
import type { ShippingZone } from "../src/lib/shipping";

// Orders → Fulfillment → shipping zones. A saved zone could only be deleted, and its delivery time
// was typed in one language while a quick start filled the other in unseen (2026-12-25).

const state = vi.hoisted(() => ({ bs: {} as Record<string, unknown>, setBs: vi.fn() }));
const form = vi.hoisted(() => ({
  useBrandSettingsFormContext: () => ({ form: { bs: state.bs }, setBs: state.setBs }),
}));
vi.mock("../src/features/settings/use-brand-settings-form", () => form);
vi.mock("@/features/settings/use-brand-settings-form", () => form);

const { ShippingZonesField } =
  await import("../src/features/settings/tabs/orders/ShippingZonesField");
const { ConfirmDialogHost } = await import("../src/components/ui/confirm-dialog");

const ksa: ShippingZone = {
  id: "zone-1",
  name_ar: "المملكة العربية السعودية",
  name_en: "KSA",
  countries: ["SA"],
  pricing_type: "bundle",
  bundle_size: 2,
  fee: 5,
  estimate_ar: "الجاهز خلال 7 أيام عمل",
  estimate_en: "3 - 5 business days",
  allowed_payment_methods: ["cod"],
};
const gulf: ShippingZone = {
  ...ksa,
  id: "zone-2",
  name_ar: "الخليج",
  name_en: "Gulf",
  countries: ["AE"],
};

describe("shipping zone rules", () => {
  it("edits a zone in its place and keeps what the form does not ask", () => {
    const next = withZone(
      [ksa, gulf],
      { ...draftOfZone(ksa), estimate_en: " Within 7 working days ", fee: "٦٫٥" },
      { edit: "zone-1" },
    );
    expect(next).toEqual([{ ...ksa, estimate_en: "Within 7 working days", fee: 6.5 }, gulf]);
  });

  it("adds a zone at the end, a blank name taking the other language's", () => {
    const [, added] = withZone(
      [ksa],
      { ...blankZone(), name_en: "Oman", countries: ["OM"], fee: "0" },
      { add: "new" },
    );
    expect(added).toMatchObject({ id: "new", name_ar: "Oman", fee: 0, pricing_type: "flat" });
    expect(added.estimate_ar).toBeUndefined();
  });

  it("never writes a delivery time or the store's own country from a quick start", () => {
    for (const kind of ["gcc", "arab"] as const) {
      const preset = zonePreset(kind, "BH");
      expect([preset.estimate_ar, preset.estimate_en]).toEqual(["", ""]);
      expect(preset.countries).not.toContain("BH");
      expect(zoneProblem(preset)).toBeNull();
    }
    expect(zonePreset("gcc", "SA").countries).toContain("BH");
  });

  it("says what stops a zone and which language has no delivery time", () => {
    expect(zoneProblem(blankZone())).toBe("name");
    expect(zoneProblem({ ...draftOfZone(ksa), countries: [] })).toBe("countries");
    for (const fee of ["", "abc", "-1", "20000"]) {
      expect(zoneProblem({ ...draftOfZone(ksa), fee }), fee).toBe("fee");
    }
    expect(feeFromText("0")).toBe(0);
    expect(missingEstimate(ksa)).toBeNull();
    expect(missingEstimate({ estimate_ar: "خلال أسبوع", estimate_en: " " })).toBe("en");
    expect(missingEstimate({ estimate_ar: "", estimate_en: "A week" })).toBe("ar");
    expect(missingEstimate(blankZone())).toBeNull();
  });

  it("names a new zone after its first country and never renames a named one", () => {
    expect(toggleCountry(blankZone(), "SA").name_en).not.toBe("");
    const emptied = toggleCountry(draftOfZone(ksa), "SA");
    expect(toggleCountry(emptied, "AE")).toMatchObject({ name_en: "KSA", countries: ["AE"] });
  });

  it("turns one zone's payment method on and off", () => {
    const on = withZoneMethodToggled([ksa, gulf], "zone-1", "card");
    expect(on[0].allowed_payment_methods).toEqual(["cod", "card"]);
    expect(on[1]).toBe(gulf);
    expect(withZoneMethodToggled(on, "zone-1", "cod")[0].allowed_payment_methods).toEqual(["card"]);
  });
});

describe("shipping zones on the settings page", () => {
  beforeEach(() => {
    state.bs = { currency: "BHD", store_country: "BH", shipping_zones: [ksa, gulf] };
    state.setBs = vi.fn();
  });

  it("shows both delivery times and edits them side by side", () => {
    render(<ShippingZonesField isAr={false} />);
    expect(screen.getAllByText("الجاهز خلال 7 أيام عمل")[0]).toBeInTheDocument();
    expect(screen.getAllByText("3 - 5 business days")[0]).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Edit KSA" }));
    expect(screen.getByLabelText("Delivery time in Arabic")).toHaveValue("الجاهز خلال 7 أيام عمل");
    fireEvent.change(screen.getByLabelText("Delivery time in English"), {
      target: { value: "Within 7 working days" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(state.setBs).toHaveBeenCalledWith({
      shipping_zones: [{ ...ksa, estimate_en: "Within 7 working days" }, gulf],
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("warns of a language left without a time, and says why it cannot finish", () => {
    render(<ShippingZonesField isAr />);
    fireEvent.click(screen.getByRole("button", { name: "تعديل المملكة العربية السعودية" }));
    fireEvent.change(screen.getByLabelText("مدة التوصيل بالإنجليزية"), { target: { value: "" } });
    expect(screen.getByRole("status")).toHaveTextContent("من يتصفح بالإنجليزية لن يرى مدة توصيل");
    fireEvent.change(screen.getByLabelText(/رسوم الشحن/), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "تم" }));
    expect(screen.getByText("اكتب رسوم الشحن رقمًا، و0 للشحن المجاني")).toBeInTheDocument();
    expect(state.setBs).not.toHaveBeenCalled();
  });

  it("asks before deleting a zone", async () => {
    render(
      <>
        <ConfirmDialogHost />
        <ShippingZonesField isAr={false} />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Delete KSA" }));
    const sure = await screen.findByRole("button", { name: "Delete" });
    expect(state.setBs).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(sure));
    await waitFor(() => expect(state.setBs).toHaveBeenCalledWith({ shipping_zones: [gulf] }));
  });
});
