import { normalizePhoneForWhatsApp } from "@/lib/whatsapp-phone";

/**
 * How an invoice states its facts: what was paid, the date, a phone number and whether it has a
 * tax line. The store chooses how its invoice looks (colours, fonts, template); these rules only
 * decide what the words and figures say, the same on the customer's page and the store's preview.
 */

export type InvoicePayment =
  /** Paid in full: one line says so; no "advance" and no "0.000 remaining". */
  | { kind: "paid"; paid: number }
  /** A real part payment: what was paid now and what is still due. */
  | { kind: "part_paid"; paid: number; remaining: number }
  /** Nothing collected yet. */
  | { kind: "unpaid" }
  /** Refunded or voided: no balance is owed. */
  | { kind: "closed" };

const num = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * What an invoice says was paid. The database records a full payment as `advance_paid` equal to
 * the total (`trg_orders_payment_amounts`), so every paid order read as "Advance paid − 54.000,
 * remaining due 0.000" beside a PAID badge. Part payment is only an advance below the total.
 */
export function invoicePayment(order: {
  payment_status?: string | null;
  total?: number | string | null;
  advance_paid?: number | string | null;
}): InvoicePayment {
  const status = String(order.payment_status ?? "").toLowerCase();
  const total = Math.max(0, num(order.total));
  const advance = Math.max(0, num(order.advance_paid));
  if (status === "refunded" || status === "voided") return { kind: "closed" };
  if (status === "paid" || (total > 0 && advance >= total)) return { kind: "paid", paid: total };
  if (advance > 0) return { kind: "part_paid", paid: advance, remaining: total - advance };
  return { kind: "unpaid" };
}

/**
 * The language an invoice opens in: the one its order was placed in, else Arabic, the
 * storefront's own first language. It opened in English for every customer, who had to find the
 * switch to read their own invoice.
 */
export function invoiceLanguage(orderLanguage: string | null | undefined): "ar" | "en" {
  return orderLanguage === "en" ? "en" : "ar";
}

/** An invoice's date written out: "30 Aug 2026" or «30 أغسطس 2026», Western digits in both. */
export function invoiceDate(value: string | Date | null | undefined, lang: "ar" | "en"): string {
  if (!value) return "—";
  let date: Date;
  if (value instanceof Date) date = value;
  else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    // A day without a time is that day on the reader's calendar, not midnight UTC.
    const [y, m, d] = value.split("-").map(Number);
    date = new Date(y, m - 1, d);
  } else date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-BH-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: lang === "ar" ? "long" : "short",
    year: "numeric",
  }).format(date);
}

/** Local digits after the country code, grouped as people read them aloud. */
const GROUPS: Record<string, number[]> = {
  "973": [4, 4], // Bahrain
  "974": [4, 4], // Qatar
  "965": [4, 4], // Kuwait
  "968": [4, 4], // Oman
  "966": [2, 3, 4], // Saudi Arabia
  "971": [2, 3, 4], // UAE
};

/**
 * A phone number as a reader takes it in: "+973 3995 0016", not "97339950016". A Bahraini number
 * kept as its 8 digits gains +973 (the same rule as the WhatsApp links); a number this cannot
 * place is shown with a + and its digits, never changed.
 */
export function displayPhone(value: string | null | undefined): string {
  if (!value?.trim()) return "";
  const digits = normalizePhoneForWhatsApp(value);
  if (digits.length < 7) return value.trim();
  for (const [code, groups] of Object.entries(GROUPS)) {
    const local = digits.slice(code.length);
    if (digits.startsWith(code) && local.length === groups.reduce((a, b) => a + b, 0)) {
      const parts: string[] = [];
      let at = 0;
      for (const size of groups) {
        parts.push(local.slice(at, at + size));
        at += size;
      }
      return `+${code} ${parts.join(" ")}`;
    }
  }
  return `+${digits}`;
}

/**
 * Whether the invoice has a VAT line: when tax was charged, or the store is registered for VAT
 * (its number is on the invoice). A store with neither showed "VAT (0%) 0.000" on every invoice,
 * as if it were registered.
 */
export function showsTaxLine(
  order: { tax_amount?: number | string | null; tax_rate?: number | string | null },
  vatNumber: string | null | undefined,
): boolean {
  return num(order.tax_amount) > 0 || num(order.tax_rate) > 0 || Boolean(vatNumber?.trim());
}

/** The invoice's title: the store's own words, else "Tax invoice" when it is VAT registered. */
export function invoiceTitle(
  custom: string | null | undefined,
  vatNumber: string | null | undefined,
  lang: "ar" | "en",
): string {
  if (custom?.trim()) return custom.trim();
  if (vatNumber?.trim()) return lang === "ar" ? "فاتورة ضريبية" : "TAX INVOICE";
  return lang === "ar" ? "فاتورة" : "INVOICE";
}

/** A colour safe to write into a style sheet, or null: it comes from the store's settings. */
const PRINTABLE_COLOR =
  /^(#[0-9a-f]{3,8}|[a-z]{3,20}|(?:rgb|rgba|hsl|hsla|oklch)\([\d\s.,%/-]+\))$/i;

/**
 * The invoice on paper. The page has no margin of its own and the invoice carries it as padding,
 * so a dark invoice runs to the sheet's edge with no white band and the browser prints no address
 * or date around it. The padding repeats on a second page, and a block that belongs together
 * (a line, the totals, the terms) moves to the next page whole instead of being cut across two.
 */
export function invoicePrintCss(background: string | null | undefined): string {
  const color = (background ?? "").trim();
  const sheet = PRINTABLE_COLOR.test(color) ? `background:${color}!important;` : "";
  return [
    "@media print{",
    "@page{size:A4;margin:0}",
    `html,body{${sheet}-webkit-print-color-adjust:exact;print-color-adjust:exact}`,
    ".invoice-card{overflow:visible!important}",
    ".pdf-invoice-body{padding:12mm!important;-webkit-box-decoration-break:clone;box-decoration-break:clone}",
    ".pdf-keep,.pdf-totals-row,.pdf-line-items tr{break-inside:avoid}",
    "}",
  ].join("");
}

/** Browsers inside social apps cannot print (Save as PDF does nothing there). */
const IN_APP_BROWSER = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|musical_ly|BytedanceWebview/i;

/**
 * How "Download PDF" makes the file: the browser's own print to PDF (real text, every page,
 * Arabic shaped by the browser) where it can print, else a picture of the page as before.
 */
export function invoicePdfMethod(userAgent: string): "print" | "image" {
  return IN_APP_BROWSER.test(userAgent) ? "image" : "print";
}
