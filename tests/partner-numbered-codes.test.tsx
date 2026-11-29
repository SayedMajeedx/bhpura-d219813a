import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// A partner shop's own numbering (the owner's request of 2026-11-29): RA Boutique's system reads
// its own five columns and asks every piece as PL00156. The database numbers the codes
// (tests/partner-numbered-codes-migration.test.ts); these are the form and the sheet.

const client = { supabase: { from: vi.fn(), rpc: vi.fn() } };
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);

const forms = await import("../src/features/incubators/lib/forms");
const sheet = await import("../src/features/incubators/lib/partner-import-sheet");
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
    expect(forms.numberedCodeExample("PL", 1, "56")).toBe("PL00156");
    expect(forms.numberedCodeExample("PL", 17, "8")).toBe("PL01708");
  });
});

describe("the partner's own import sheet", () => {
  const lines = [
    { nameAr: "عباية | أثر", nameEn: "Abaya | Athar", quantity: 1, price: 35, code: "PL00156" },
    { nameAr: "فستان | طيف", nameEn: "", quantity: 2, price: 8, code: "PL01554" },
    { nameAr: "عباية | وتر", nameEn: "Abaya | Wtar", quantity: 0, price: 33, code: "PL01154" },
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
      "PL00156",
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
    expect(screen.getByText("PL00156")).toBeTruthy();
    expect(screen.getByText(/every piece this partner holds is recoded/)).toBeTruthy();
    expect(screen.getByLabelText("Category in their sheet")).toBeTruthy();
  });

  it("says under a send that this partner's codes are numbered", () => {
    const { rerender } = render(<NumberedCodesNote isAr partner={{ code_prefix: "PL" }} />);
    expect(screen.getByText("PL00156")).toBeTruthy();
    rerender(<NumberedCodesNote isAr partner={{ code_prefix: null }} />);
    expect(screen.queryByText("PL00156")).toBeNull();
  });
});
