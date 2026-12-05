import { isRowId } from "@/lib/row-id";
import { lineFields, madeToMeasure } from "@/lib/made-to-measure";
import { orderNumberLabel, orderNumberText, type OrderNumberFormat } from "@/lib/order-number";

/**
 * The customer confirms a piece's measurements before it goes to the workshop (phase 4 of the
 * made-to-order review of 2026-12-05): a WhatsApp message a person sends lists what was taken
 * down, and staff record the customer's yes. Both are kept in the order's activity, with a print
 * of each piece's answers as they were, so a measurement changed afterwards reads as not
 * confirmed any more. A piece cut to a figure the customer never saw was found only at the
 * fitting.
 */

export const MEASUREMENTS_SENT = "measurements_sent";
export const MEASUREMENTS_CONFIRMED = "measurements_confirmed";

type Field = {
  key?: string | null;
  label_ar?: string | null;
  label_en?: string | null;
  value?: unknown;
};
export type ConfirmLine = {
  id?: string | null;
  location?: string | null;
  selected_variant?: {
    size?: string | null;
    color?: string | null;
    made_to_measure?: boolean | null;
  } | null;
  custom_field_values?: readonly Field[] | null;
};

/** The saved pieces made to the customer's measurements: what the customer is asked to check. */
export function piecesToConfirm<L extends ConfirmLine>(
  lines: readonly L[],
): Array<L & { id: string }> {
  return lines.filter(
    (line): line is L & { id: string } => isRowId(line.id) && madeToMeasure(line),
  );
}

/** What a piece is cut as, written down: its colour, its answers and its notes, in key order. */
export function pieceFingerprint(line: ConfirmLine): string {
  const answers = (line.custom_field_values ?? [])
    .filter((f) => String(f?.value ?? "").trim() !== "")
    .map((f) => `${f.key ?? ""}=${String(f.value).trim()}`)
    .sort();
  return [`color=${(line.selected_variant?.color ?? "").trim()}`, ...answers].join("\n");
}

/** The prints of the order's pieces, by line, as a confirmation keeps them. */
export function piecePrints(lines: readonly ConfirmLine[]): Record<string, string> {
  return Object.fromEntries(piecesToConfirm(lines).map((l) => [l.id, pieceFingerprint(l)]));
}

export type ConfirmState = "not_asked" | "waiting" | "confirmed" | "changed";

type LogRow = { action?: string | null; created_at?: string | null; metadata?: unknown };

/**
 * Where the customer's confirmation stands, from the order's activity (newest first): the latest
 * message sent or yes recorded, and whether every piece is still as it was then (a piece added
 * or changed since is "changed": the customer has not seen it).
 */
export function confirmationState(
  logs: readonly LogRow[],
  lines: readonly ConfirmLine[],
): { state: ConfirmState; at: string | null } {
  const latest = logs.find(
    (l) => l.action === MEASUREMENTS_SENT || l.action === MEASUREMENTS_CONFIRMED,
  );
  if (!latest) return { state: "not_asked", at: null };
  const kept = ((latest.metadata ?? {}) as { pieces?: Record<string, string> }).pieces ?? {};
  const now = piecePrints(lines);
  const same =
    Object.keys(now).length > 0 && Object.entries(now).every(([id, print]) => kept[id] === print);
  const at = latest.created_at ?? null;
  if (!same) return { state: "changed", at };
  return { state: latest.action === MEASUREMENTS_CONFIRMED ? "confirmed" : "waiting", at };
}

/** The stages before a piece goes to the workshop: while the customer can still change it. */
export function beforeWorkshop(fulfillment: string | null | undefined): boolean {
  const stage = (fulfillment ?? "").trim().toLowerCase();
  return [
    "",
    "draft",
    "confirmed",
    "pending",
    "on_hold",
    "needs_packing",
    "awaiting_tailor",
  ].includes(stage);
}

export type ConfirmPiece = {
  name: string;
  line: ConfirmLine;
};

const UNIT_WORDS = { in: { ar: "إنش", en: "in" }, cm: { ar: "سم", en: "cm" } } as const;

/** A measurement as the customer reads it: its number with the unit it was taken in. */
function measured(value: unknown, unit: string | null, lang: "ar" | "en"): string {
  const text = String(value ?? "").trim();
  const words = unit === "cm" || unit === "in" ? UNIT_WORDS[unit] : null;
  if (!words) return text;
  const bare = text.replace(/\s*(in|cm|inch|inches|إنش|سم)\s*$/i, "");
  return /^\d+(\.\d+)?$/.test(bare) ? `${bare} ${words[lang]}` : text;
}

/** One piece's part of the message: its name and colour, each answer on a line, its notes. */
export function pieceLines(piece: ConfirmPiece, lang: "ar" | "en"): string[] {
  const fields = piece.line.custom_field_values ?? [];
  const unit = String(fields.find((f) => f.key === "fit_passport_unit")?.value ?? "") || null;
  const { rows, notes } = lineFields(
    fields.filter((f) => !String(f.key ?? "").endsWith("_profile")),
  );
  // A line's text names the piece on its first line (the rest repeats its options).
  const name = piece.name.split(/\r?\n/)[0].trim() || piece.name;
  const colour = (piece.line.selected_variant?.color ?? "").trim();
  const head = colour && !name.includes(colour) ? `${name} · ${colour}` : name;
  return [
    `*${head}*`,
    ...rows.map((f) => {
      const label = (lang === "ar" ? f.label_ar : f.label_en) || f.label_en || f.label_ar || f.key;
      return `• ${label}: ${measured(f.value, unit, lang)}`;
    }),
    ...notes.map((n) => `${lang === "ar" ? "ملاحظات" : "Notes"}: ${n}`),
  ];
}

/**
 * The message asking the customer to check what was taken down. Written so that no verb agrees
 * with the reader (the store does not know who reads it), with no price.
 */
export function measurementConfirmMessage({
  lang,
  storeName,
  customerName,
  invoiceNumber,
  numberFormat,
  pieces,
}: {
  lang: "ar" | "en";
  storeName: string;
  customerName?: string | null;
  invoiceNumber: number | string;
  numberFormat?: OrderNumberFormat | null;
  pieces: readonly ConfirmPiece[];
}): string {
  const name = (customerName ?? "").trim().split(/\s+/)[0] ?? "";
  const isAr = lang === "ar";
  const hello = name ? (isAr ? `مرحباً ${name}،` : `Hello ${name},`) : isAr ? "مرحباً،" : "Hello,";
  const intro = isAr
    ? `قبل أن نبدأ تفصيل طلبك رقم ${orderNumberText(invoiceNumber, numberFormat)} من ${storeName}، هذه المقاسات التي سجّلناها:`
    : `Before we start making your order ${orderNumberLabel(invoiceNumber, numberFormat)} from ${storeName}, here are the measurements we took down:`;
  const ask = isAr
    ? "إذا كانت صحيحة يكفي الرد بكلمة «تمام»، وإن احتاج شيء إلى تعديل فاكتبه هنا قبل أن تبدأ الورشة."
    : 'If they are right, a reply of "OK" is enough. If anything needs changing, write it here before the workshop starts.';
  return [hello, intro, ...pieces.flatMap((p) => ["", ...pieceLines(p, lang)]), "", ask].join("\n");
}
