import { missingFitFields, type FitProfileDefinition } from "@/lib/addons/addon-presets";

type Field = { key?: string | null; value?: string | null };
type ReadinessLine = {
  id?: string;
  description?: string | null;
  location?: string | null;
  custom_field_values?: readonly Field[] | null;
};

export type MeasurementGap = { key: string; label_ar: string; label_en: string };

const PREFIX = "fit_passport_";
const lengthOf = (value: string) => {
  const n = Number.parseFloat(String(value ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/**
 * The store's required measurements a piece made to measure still lacks, in its profile's order.
 * A piece is made to measure once a measurement of a profile is typed on it (`fit_passport_<profile>_
 * <field>`), and then the profile's required fields must all be there: order PL1115 was saved and
 * offered to the workshop with one of the abaya's three. A made-to-order piece in a stock size,
 * with no measurement, needs none; a ready piece never does.
 */
export function measurementGaps(
  line: ReadinessLine,
  profiles: readonly FitProfileDefinition[],
): MeasurementGap[] {
  if (line.location !== "custom") return [];
  const fields = (line.custom_field_values ?? []).flatMap((f) =>
    f.key && lengthOf(f.value ?? "") > 0 ? [{ key: f.key, value: lengthOf(f.value ?? "") }] : [],
  );
  // The longest profile key that a typed measurement is under ("abaya_kids" before "abaya").
  const profile = [...profiles]
    .sort((a, b) => b.key.length - a.key.length)
    .find((p) => fields.some((f) => f.key.startsWith(`${PREFIX}${p.key}_`)));
  if (!profile) return [];
  const prefix = `${PREFIX}${profile.key}_`;
  const values = Object.fromEntries(
    fields
      .filter((f) => f.key.startsWith(prefix))
      .map((f) => [f.key.slice(prefix.length), f.value]),
  );
  const missing = new Set(missingFitFields([...profiles], profile.key, values));
  return profile.fields
    .filter((f) => missing.has(f.key))
    .map((f) => ({ key: f.key, label_ar: f.label_ar, label_en: f.label_en }));
}

/** A piece's name as staff read it on the order: its description's first line. */
export function pieceName(line: ReadinessLine, lang: "ar" | "en"): string {
  const first = String(line.description ?? "")
    .split("\n")[0]
    ?.trim();
  return first || (lang === "ar" ? "قطعة" : "A piece");
}

/** The missing measurements as one phrase: "Chest width, Sleeve length". */
export function gapWords(gaps: readonly MeasurementGap[], lang: "ar" | "en"): string {
  return gaps
    .map((g) => (lang === "ar" ? g.label_ar : g.label_en))
    .join(lang === "ar" ? "، " : ", ");
}

export type WorkshopReadiness = {
  /** Pieces that cannot be made yet: each with the measurements it lacks. Sending waits. */
  blockers: Array<{ lineId: string | null; name: string; gaps: MeasurementGap[] }>;
  /** What staff should know before sending, and may send past. */
  warnings: Array<"no_customer" | "unconfirmed" | "unpaid">;
};

/**
 * What stands between an order and the workshop (phase 2 of the made-to-order review of
 * 2026-12-05): a piece made to measure without its required measurements stops the send; an
 * order with no customer, or nothing paid, is said first and may still go (a store that makes
 * before payment decides that itself). "Send to workshop" was offered at once on an unpaid draft
 * with no customer and one measurement of three.
 */
export function workshopReadiness(
  lines: readonly ReadinessLine[],
  profiles: readonly FitProfileDefinition[],
  order: {
    hasCustomer: boolean;
    paid: boolean;
    /** Whether the customer confirmed the measurements; unknown (left out) says nothing. */
    confirmed?: boolean;
  } | null,
  lang: "ar" | "en",
): WorkshopReadiness {
  const blockers = lines.flatMap((line) => {
    const gaps = measurementGaps(line, profiles);
    return gaps.length ? [{ lineId: line.id ?? null, name: pieceName(line, lang), gaps }] : [];
  });
  const warnings: WorkshopReadiness["warnings"] = [];
  if (order && !order.hasCustomer) warnings.push("no_customer");
  if (order?.confirmed === false) warnings.push("unconfirmed");
  if (order && !order.paid) warnings.push("unpaid");
  return { blockers, warnings };
}

/** Whether an order names who it is for: a customer record, or the name or number it was placed with. */
export function orderHasCustomer(order: {
  customer_id?: string | null;
  customer_name_snapshot?: string | null;
  customer_phone_snapshot?: string | null;
}): boolean {
  return Boolean(
    order.customer_id ||
    order.customer_name_snapshot?.trim() ||
    order.customer_phone_snapshot?.trim(),
  );
}

/** Whether an order has had money recorded against it: an advance, a part or all of it. */
export function orderHasPayment(order: {
  payment_status?: string | null;
  advance_paid?: number | string | null;
}): boolean {
  return order.payment_status === "paid" || Number(order.advance_paid ?? 0) > 0;
}
