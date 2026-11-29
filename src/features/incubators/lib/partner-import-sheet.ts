import {
  COUNT_FORMAT,
  moneyFormat,
  type XCell,
  type XSheet,
} from "@/features/finance-reports/lib/workbook";

/**
 * The partner's own import sheet (RA Boutique's, the owner's request of 2026-11-29): their system
 * reads five columns, Item Name, Quantity, Category, Selling Price and Product ID, one row a piece
 * line, nothing above the heading. The name in both languages (the owner's choice), the category
 * the partner's own word (`incubators.sheet_category`, else the store's name), the price the one
 * agreed with the partner, the ID the partner's code (`external_code`, numbered by the database
 * for a partner with a prefix). Pure; a batch's lines or what the partner holds today.
 */

export type ImportLine = {
  nameAr: string;
  nameEn: string;
  quantity: number;
  price: number;
  code: string;
};

export const IMPORT_HEADINGS = [
  "Item Name",
  "Quantity",
  "Category",
  "Selling Price",
  "Product ID",
] as const;

/** "عباية | أثر - Abaya | Athar"; one name when the two are the same or one is missing. */
export function importItemName(nameAr: string, nameEn: string): string {
  const ar = nameAr.trim();
  const en = nameEn.trim();
  if (!ar || !en || ar === en) return ar || en;
  return `${ar} - ${en}`;
}

/** The sheet: the five headings and a row a line holding a piece, in the order given. */
export function partnerImportSheet(
  lines: readonly ImportLine[],
  context: { category: string; digits: number },
): XSheet {
  const money = moneyFormat(context.digits);
  const rows = lines
    .filter((line) => line.quantity > 0)
    .map((line): XCell[] => [
      { value: importItemName(line.nameAr, line.nameEn) },
      { value: line.quantity, format: COUNT_FORMAT },
      { value: context.category },
      { value: line.price, format: money },
      line.code.trim() ? { value: line.code.trim(), text: true } : null,
    ]);
  return {
    name: "Sheet1",
    widths: [44, 10, 16, 13, 14],
    stickyRows: 1,
    rows: [IMPORT_HEADINGS.map((label): XCell => ({ value: label, heading: true })), ...rows],
  };
}

/** "pura-ra-boutique-TR-0003.xlsx": the store, the partner and the batch (or "stock"). */
export function importFileName(store: string, partner: string, what: string): string {
  const slug = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  return `${[slug(store), slug(partner), what].filter(Boolean).join("-")}.xlsx`;
}
