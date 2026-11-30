import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// A partner shop's own numbering (the owner's request of 2026-11-29): RA Boutique's system reads
// its own five columns and asks every piece as PL001-56. The database numbers the codes
// (tests/partner-numbered-codes-migration.test.ts); these are the form and the sheet.

const client = { supabase: { from: vi.fn(), rpc: vi.fn() } };
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);

const forms = await import("../src/features/incubators/lib/forms");
const sheet = await import("../src/features/incubators/lib/partner-import-sheet");
const transferSheets = await import("../src/features/incubators/lib/transfer-sheet");
const { PartnerCodeFields, NumberedCodesNote } =
  await import("../src/features/incubators/components/PartnerCodeFields");

const details = (values: Record<string, string>) =>
  forms.incubatorDetails({ name: "RA Boutique", ...values });

describe("the partner's code prefix", () => {
  it("keeps capitals and digits, and none when empty", () => {
    expect(details({ code_prefix: " p l " }).code_prefix).toBe("PL");
    expect(details({ code_prefix: "" }).code_prefix).toBeNull();
    expect(details({}).sheet_category).toBeNull();
    expect(details({ sheet_category: " Pura line " }).sheet_category).toBe("Pura line");
  });

  it("refuses what the database would", () => {
    expect(forms.incubatorDetailsProblem(details({ code_prefix: "PL" }), "en")).toBeNull();
    expect(forms.incubatorDetailsProblem(details({ code_prefix: "PL-1" }), "en")).toMatch(
      /1 to 6 English letters or digits/,
    );
    expect(forms.incubatorDetailsProblem(details({ code_prefix: "ABCDEFG" }), "ar")).toMatch(
      /من 1 إلى 6/,
    );
  });

  it("writes a code as the database does", () => {
    expect(forms.numberedCodeExample("PL", 1, "56")).toBe("PL001-56");
    expect(forms.numberedCodeExample("PL", 17, "8")).toBe("PL017-08");
  });
});

describe("the partner's own import sheet", () => {
  const lines = [
    { nameAr: "عباية | أثر", nameEn: "Abaya | Athar", quantity: 1, price: 35, code: "PL001-56" },
    { nameAr: "فستان | طيف", nameEn: "", quantity: 2, price: 8, code: "PL015-54" },
    { nameAr: "عباية | وتر", nameEn: "Abaya | Wtar", quantity: 0, price: 33, code: "PL011-54" },
  ];

  it("has their five columns and nothing above them", () => {
    const xs = sheet.partnerImportSheet(lines, { category: "Pura line", digits: 3 });
    expect(xs.rows[0].map((cell) => cell?.value)).toEqual([
      "Item Name",
      "Quantity",
      "Category",
      "Selling Price",
      "Product ID",
    ]);
    expect(xs.rows).toHaveLength(3); // a line holding nothing is left out
    expect(xs.rows[1].map((cell) => cell?.value)).toEqual([
      "عباية | أثر - Abaya | Athar",
      1,
      "Pura line",
      35,
      "PL001-56",
    ]);
    expect(xs.rows[2][0]?.value).toBe("فستان | طيف");
    expect(xs.rows[1][4]).toMatchObject({ text: true });
    expect(xs.rtl).toBeFalsy();
  });

  it("names the file by the store, the partner and the batch", () => {
    expect(sheet.importFileName("pura", "RA Boutique", "TR-0003")).toBe(
      "pura-ra-boutique-TR-0003.xlsx",
    );
    expect(sheet.importItemName("Same", "Same")).toBe("Same");
  });
});

describe("a batch sent before the partner was numbered", () => {
  // RA Boutique's TR-0001 was sent with our codes; the prefix was set afterwards (2026-11-29),
  // and both the delivery note and their sheet still said 4046.
  const transfer = {
    id: "t1",
    number: 1,
    kind: "send" as const,
    from_incubator_id: null,
    to_incubator_id: "ra",
    pieces: 1,
    notes: null,
    created_at: "2026-11-29T08:00:00Z",
    incubator_transfer_items: [
      {
        id: "i1",
        variant_id: "v-athar-56",
        quantity: 1,
        external_code: "4045",
        price: 35,
        commission_type: "percentage",
        commission_value: 20,
        previous_code: null,
        product_name: "عباية | أثر",
        product_name_ar: "عباية | أثر",
        product_name_en: "Abaya | Athar",
        size: "56",
        color: null,
        sku: "4045",
        barcode: null,
      },
    ],
  };
  const money = (n: number) => n.toFixed(3);

  it("names each piece by its code at the partner today", () => {
    const now = (id: string) => (id === "v-athar-56" ? "PL001-56" : undefined);
    expect(transferSheets.sheetLines(transfer, money, "ar", 3, now)[0].code).toBe("PL001-56");
    const context = {
      lang: "en" as const,
      store: "Pura Line",
      from: "Store",
      to: "RA Boutique",
      partner: "RA Boutique",
      date: "29 Nov 2026",
      money,
      digits: 3,
      codeNow: now,
    };
    expect(transferSheets.transferHtml(transfer, context)).toContain("PL001-56");
  });

  it("keeps the batch's own code for a partner that does not number its codes", () => {
    expect(transferSheets.sheetLines(transfer, money, "en")[0].code).toBe("4045");
    expect(transferSheets.sheetLines(transfer, money, "en", 3, () => undefined)[0].code).toBe(
      "4045",
    );
  });
});

describe("the partner form", () => {
  const ra = {
    id: "ra",
    name: "RA Boutique",
    code_prefix: null,
    sheet_category: null,
  } as unknown as Parameters<typeof PartnerCodeFields>[0]["editing"];

  it("shows an example and warns that every piece there will be recoded", () => {
    render(<PartnerCodeFields isAr={false} editing={ra} />);
    expect(screen.queryByText(/every piece this partner holds is recoded/)).toBeNull();
    fireEvent.change(screen.getByLabelText("Code prefix"), { target: { value: "pl" } });
    expect(screen.getByText("PL001-56")).toBeTruthy();
    expect(screen.getByText(/every piece this partner holds is recoded/)).toBeTruthy();
    expect(screen.getByLabelText("Category in their sheet")).toBeTruthy();
  });

  it("says under a send that this partner's codes are numbered", () => {
    const { rerender } = render(<NumberedCodesNote isAr partner={{ code_prefix: "PL" }} />);
    expect(screen.getByText("PL001-56")).toBeTruthy();
    rerender(<NumberedCodesNote isAr partner={{ code_prefix: null }} />);
    expect(screen.queryByText("PL001-56")).toBeNull();
  });
});
