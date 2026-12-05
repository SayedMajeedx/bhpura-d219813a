import React, { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { foldSearchText, matchesSearch } from "../src/lib/search-terms";
import { isRowId } from "../src/lib/row-id";
import {
  filterCustomers,
  filterVariantsForSearch,
  isSavedOrderId,
  lineEdited,
} from "../src/features/orders/lib/order-editor";
import { leavingTailoringLosesWork, readyPiecePatch } from "../src/features/orders/lib/line-supply";
import { convertLength, measurementsInUnit } from "../src/addons/fit-passport/lib/fit-passport";
import type { OrderItem } from "../src/features/orders/types";

vi.mock("../src/components/addons/AddonSlot", () => ({ AddonSlot: () => null }));
vi.mock("@/components/addons/AddonSlot", () => ({ AddonSlot: () => null }));
vi.mock("../src/lib/profile-context", () => ({ useProfileOptional: () => null }));
vi.mock("@/lib/profile-context", () => ({ useProfileOptional: () => null }));

const { OrderItemEditDialog } =
  await import("../src/features/orders/components/OrderItemEditDialog");

describe("admin searches read Arabic as it is typed", () => {
  it("folds diacritics, alef forms, closing ta and ya, and Arabic digits", () => {
    expect(foldSearchText("غُصن")).toBe("غصن");
    expect(foldSearchText("أمل إيمان آمنة")).toBe("امل ايمان امنه");
    expect(foldSearchText("مصطفى")).toBe("مصطفي");
    expect(foldSearchText("٥٤ ۵۶")).toBe("54 56");
  });

  it("finds a name however it is spelt, every word in any order", () => {
    expect(matchesSearch("عباية | غُصن", "غصن")).toBe(true);
    expect(matchesSearch("عباية | غالة", "غاله")).toBe(true);
    expect(matchesSearch("Abaya Watar 54", "٥٤ watar")).toBe(true);
    expect(matchesSearch("عباية | وتر", "")).toBe(true);
    expect(matchesSearch("عباية | وتر", "غصن")).toBe(false);
  });

  it("does not turn a ta marbuta inside a word into ha", () => {
    // Only a word's closing ة folds, so «عباية» never looks like «عبايه» in the middle of a word.
    expect(foldSearchText("مكتبةالبحرين")).toBe("مكتبةالبحرين");
  });

  it("the order editor's product search finds a size by the product's Arabic name", () => {
    const products = [{ id: "p1", name: "عباية | غالة", name_en: "Abaya | Ghala" }];
    const variants = [
      { id: "v1", product_id: "p1", size: "53", color: "أسود" },
      { id: "v2", product_id: "p2", size: "54", color: "كحلي" },
    ];
    expect(filterVariantsForSearch(variants, products, "غاله").map((v) => v.id)).toEqual(["v1"]);
    expect(filterVariantsForSearch(variants, products, "غالة ٥٣").map((v) => v.id)).toEqual(["v1"]);
  });

  it("the order editor's customer search ignores how a name's alef is written", () => {
    const customers = [
      { id: "c1", name: "أمينة", phone: "97333445566", email: null },
      { id: "c2", name: "مريم", phone: null, email: null },
    ];
    expect(filterCustomers(customers as never, "امينه").map((c) => c.id)).toEqual(["c1"]);
  });
});

const fields = (rows: Array<[string, string]>): NonNullable<OrderItem["custom_field_values"]> =>
  rows.map(([key, value]) => ({ key, label_ar: key, label_en: key, value }));

const tailoredLine: OrderItem = {
  product_id: "p1",
  variant_id: "v53",
  description: "عباية | غالة",
  quantity: 1,
  unit_price: 32,
  customizations: [],
  customization_total: 0,
  line_total: 32,
  location: "custom",
  selected_variant: { size: null, color: "أسود", fabric: null, made_to_measure: true } as never,
  custom_field_values: fields([
    ["fit_passport_profile", "عباية / Abaya"],
    ["fit_passport_unit", "in"],
    ["fit_passport_abaya_full_length", "55 in"],
    ["tailoring_notes", "كم أوسع"],
    ["gift_wrap", "نعم"],
  ]),
};

describe("a made-to-measure line moved back to a ready piece", () => {
  it("asks first only when measurements or workshop notes were typed", () => {
    expect(leavingTailoringLosesWork(tailoredLine)).toBe(true);
    expect(
      leavingTailoringLosesWork({
        ...tailoredLine,
        custom_field_values: fields([["gift_wrap", "نعم"]]),
      }),
    ).toBe(false);
  });

  it("takes back its stock size and leaves the measurements behind", () => {
    const patch = readyPiecePatch(tailoredLine, "incubator", {
      description: "عباية | غالة\nSize: 53",
      selected_variant: { size: "53", color: "أسود", fabric: null },
    });
    expect(patch.location).toBe("incubator");
    expect(patch.selected_variant?.size).toBe("53");
    expect(patch.description).toContain("53");
    expect(patch.custom_field_values?.map((f) => f.key)).toEqual(["gift_wrap"]);
  });

  it("changes only the source of a line that was already ready", () => {
    expect(readyPiecePatch({ ...tailoredLine, location: "main" }, "incubator", null)).toEqual({
      location: "incubator",
    });
  });
});

describe("the in / cm switch", () => {
  it("converts a length to a tenth and back", () => {
    expect(convertLength(56, "in", "cm")).toBe(142.2);
    expect(convertLength(142.2, "cm", "in")).toBe(56);
    expect(convertLength(56, "in", "in")).toBe(56);
  });

  it("rewrites what was typed, and the unit, keeping everything else", () => {
    const out = measurementsInUnit(tailoredLine.custom_field_values ?? [], "cm");
    const value = (key: string) => out.find((f) => f.key === key)?.value;
    expect(value("fit_passport_abaya_full_length")).toBe("139.7 cm");
    expect(value("fit_passport_unit")).toBe("cm");
    expect(value("fit_passport_profile")).toBe("عباية / Abaya");
    expect(value("tailoring_notes")).toBe("كم أوسع");
  });

  it("reads a bare number in the line's own unit", () => {
    const out = measurementsInUnit(
      fields([
        ["fit_passport_unit", "cm"],
        ["fit_passport_abaya_chest_width", "53.3"],
      ]),
      "in",
    );
    expect(out.find((f) => f.key === "fit_passport_abaya_chest_width")?.value).toBe("21 in");
  });
});

describe("a new order asks the database nothing", () => {
  it("knows an unsaved order's id", () => {
    for (const id of ["new", "draft_123", "", null, undefined]) {
      expect(isRowId(id)).toBe(false);
      expect(isSavedOrderId(id)).toBe(false);
    }
    expect(isRowId("4f7c1a52-0d1b-4a8e-9a1a-6b1e0f3c2d10")).toBe(true);
  });
});

describe("the line editor's Cancel", () => {
  it("says a line changed only when something in it did", () => {
    expect(lineEdited(tailoredLine, { ...tailoredLine })).toBe(false);
    expect(lineEdited(tailoredLine, { ...tailoredLine, quantity: 2 })).toBe(true);
  });

  function Harness({ onState }: { onState: (line: OrderItem) => void }) {
    const [items, setItems] = useState<OrderItem[]>([
      { ...tailoredLine, location: "main", custom_field_values: [], description: "وتر" },
    ]);
    const [editing, setEditing] = useState<number | null>(0);
    onState(items[0]);
    return (
      <>
        <button type="button" onClick={() => setEditing(0)}>
          open
        </button>
        <OrderItemEditDialog
          currency="BHD"
          customerPassportQ={{ data: null } as never}
          editingItemSheetIdx={editing}
          idx={0}
          isAr={false}
          it={items[0]}
          lang="en"
          pickVariant={() => {}}
          product={null}
          productsQ={{ data: [] } as never}
          restoreItem={(item) => setItems([item])}
          setEditingItemSheetIdx={setEditing}
          storeProfile={{ modules: { made_to_order: true, fit_passport: true } } as never}
          t={((key: string) => key) as never}
          updateItem={(_, patch) => setItems((prev) => [{ ...prev[0], ...patch }])}
          variantsQ={{ data: [] } as never}
          vocabulary={{} as never}
        />
      </>
    );
  }

  it("puts the line back as it was, and Save keeps what was typed", () => {
    let line: OrderItem = tailoredLine;
    render(<Harness onState={(l) => (line = l)} />);

    const description = screen.getByLabelText("orderDetail.description");
    fireEvent.change(description, { target: { value: "وتر مع حزام" } });
    expect(line.description).toBe("وتر مع حزام");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(line.description).toBe("وتر");

    fireEvent.click(screen.getByRole("button", { name: "open" }));
    fireEvent.change(screen.getByLabelText("orderDetail.description"), {
      target: { value: "وتر بحزام" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(line.description).toBe("وتر بحزام");
  });
});
