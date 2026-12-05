import React, { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { FASHION_FIT_PROFILES } from "../src/addons/fit-passport/lib/fit-passport";
import { productColours } from "../src/features/orders/lib/product-colours";
import {
  appliedPassportVersion,
  lineMeasurements,
  optionFields,
  passportAfterSave,
  tailoredReadyDay,
  withAnswer,
  withColourText,
  type LineField,
} from "../src/addons/made-to-order/lib/tailored-piece";

const saved = vi.hoisted(() => ({ saveCustomerFitPassport: vi.fn(async () => ({ version: 3 })) }));
vi.mock("../src/lib/data/addons", async (original) => ({
  ...(await original<object>()),
  saveCustomerFitPassport: saved.saveCustomerFitPassport,
}));
vi.mock("@/lib/data/addons", async (original) => ({
  ...(await original<object>()),
  saveCustomerFitPassport: saved.saveCustomerFitPassport,
}));

const { TailoredPieceDetails } =
  await import("../src/addons/made-to-order/components/admin/TailoredPieceDetails");
const { PassportSaveBack } =
  await import("../src/addons/made-to-order/components/admin/PassportSaveBack");

const field = (key: string, value: string): LineField => ({
  key,
  label_ar: key,
  label_en: key,
  value,
});

describe("the piece's colour and choices", () => {
  it("offers every colour of the product once, sold out or not", () => {
    expect(
      productColours([{ color: "Black" }, { color: "Navy" }, { color: "black " }, { color: null }]),
    ).toEqual(["Black", "Navy"]);
  });

  it("offers the product's own choices, never its measurement fields or free text", () => {
    const fields = optionFields([
      { key: "closure", type: "select", label_en: "Closure", options: ["Snaps", "Zip"] },
      { key: "f1-passport_abaya_length", type: "select", options: ["1"] },
      { key: "note", type: "text", label_en: "Note" },
      { key: "empty", type: "select", options: [] },
    ]);
    expect(fields).toEqual([
      { key: "closure", label_ar: "Closure", label_en: "Closure", options: ["Snaps", "Zip"] },
    ]);
  });

  it("sets an answer, and takes it out when emptied", () => {
    const closure = { key: "closure", label_ar: "الإغلاق", label_en: "Closure" };
    const one = withAnswer([field("tailoring_notes", "x")], closure, "Snaps");
    expect(one.map((f) => [f.key, f.value])).toEqual([
      ["tailoring_notes", "x"],
      ["closure", "Snaps"],
    ]);
    expect(withAnswer(one, closure, "").map((f) => f.key)).toEqual(["tailoring_notes"]);
  });

  it("keeps the line's text saying the colour it is cut in", () => {
    const text = "عباية | غالة\nاللون: أسود";
    expect(withColourText(text, "أسود", "بنفسجي غامق", "ar")).toBe(
      "عباية | غالة\nاللون: بنفسجي غامق",
    );
    expect(withColourText(text, "أسود", "", "ar")).toBe("عباية | غالة");
    expect(withColourText("Abaya | Ghala", null, "Navy", "en")).toBe("Abaya | Ghala\nColour: Navy");
  });

  it("chooses a colour from the product's, or another typed", () => {
    function Harness() {
      const [item, setItem] = useState({
        description: "Abaya | Ghala\nColour: Black",
        selected_variant: { size: null, color: "Black" },
        custom_field_values: [] as LineField[],
      });
      return (
        <>
          <TailoredPieceDetails
            item={item}
            isAr={false}
            colours={["Black", "Navy"]}
            productFields={[]}
            onChange={(patch) => setItem((prev) => ({ ...prev, ...(patch as object) }))}
          />
          <output data-testid="text">{item.description}</output>
        </>
      );
    }
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Black" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Navy" }));
    expect(screen.getByTestId("text").textContent).toBe("Abaya | Ghala\nColour: Navy");
    fireEvent.click(screen.getByRole("button", { name: "Another colour" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Type the colour" }), {
      target: { value: "Dark purple" },
    });
    expect(screen.getByTestId("text").textContent).toBe("Abaya | Ghala\nColour: Dark purple");
  });
});

describe("the customer's saved measurements", () => {
  it("says Applied only when the saved ones were applied", () => {
    expect(appliedPassportVersion([field("fit_passport_abaya_length", "55 in")])).toBeNull();
    expect(appliedPassportVersion([field("fit_passport_version", "2")])).toBe("2");
  });

  it("keeps the line's measurements in the record's unit, and the rest as it was", () => {
    const line = lineMeasurements(
      [
        field("fit_passport_unit", "cm"),
        field("fit_passport_abaya_length", "142.2 cm"),
        field("fit_passport_abaya_chest_width", ""),
        field("tailoring_notes", "x"),
      ],
      "abaya",
    );
    expect(line).toEqual({ values: { length: 142.2 }, unit: "cm" });
    const next = passportAfterSave(
      {
        measurements: { abaya: { length: 54, sleeve: 26 }, dress: { length: 50 } },
        preferred_length_unit: "in",
      },
      FASHION_FIT_PROFILES,
      "abaya",
      line,
    );
    expect(next.unit).toBe("in");
    expect(next.measurements.abaya).toEqual({ length: 56, sleeve: 26 });
    expect(next.measurements.dress).toEqual({ length: 50 });
  });

  function renderSave(customerId: string | null) {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PassportSaveBack
          brandId="brand-1"
          customerId={customerId}
          fields={[field("fit_passport_unit", "in"), field("fit_passport_abaya_length", "55 in")]}
          profileKey="abaya"
          profiles={FASHION_FIT_PROFILES}
          saved={{ measurements: { abaya: { length: 54 } }, preferred_length_unit: "in" }}
          isAr={false}
        />
      </QueryClientProvider>,
    );
  }

  it("asks for the customer first", () => {
    renderSave(null);
    expect(screen.getByText(/Choose the customer/)).toBeTruthy();
  });

  it("keeps them only once the customer agreed", async () => {
    renderSave("cust-1");
    const button = screen.getByRole("button", { name: "Update the customer's measurements" });
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    await waitFor(() => expect(saved.saveCustomerFitPassport).toHaveBeenCalled());
    expect(saved.saveCustomerFitPassport).toHaveBeenCalledWith(
      expect.objectContaining({
        brandId: "brand-1",
        customerId: "cust-1",
        unit: "in",
        measurements: expect.objectContaining({ abaya: { length: 55 } }),
      }),
    );
  });
});

describe("when a piece started today is ready", () => {
  it("counts the store's own days, and makes none up", () => {
    const now = new Date("2026-12-05T09:00:00Z");
    const ready = tailoredReadyDay(
      { delivery_estimate_tailored_en: "10 to 14 working days" },
      "en",
      now,
    );
    expect(ready).toEqual({ text: "10 to 14 working days", day: "19 December" });
    expect(tailoredReadyDay({ delivery_estimate_tailored_en: "Ask us" }, "en", now)).toEqual({
      text: "Ask us",
      day: null,
    });
    expect(tailoredReadyDay({}, "en", now)).toBeNull();
  });
});
