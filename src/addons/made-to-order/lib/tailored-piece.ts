import {
  convertLength,
  normalizeFitProfiles,
  type FitMeasurements,
  type FitProfileDefinition,
  type FitUnit,
} from "@/addons/fit-passport/lib/fit-passport";
import { estimateDays, expectedDay, tailoredEstimate } from "@/lib/delivery-estimate";

export type LineField = {
  key: string;
  label_ar: string | null;
  label_en: string | null;
  value: string;
};

export type OptionField = {
  key: string;
  label_ar: string;
  label_en: string;
  options: string[];
};

/**
 * A product's own choices a tailored piece may be given (a closure, a lining): its fields of
 * the kind `select` with options. Its measurement fields (`passport_*`) are left out: the
 * measurement grid asks them in the store's profile.
 */
export function optionFields(customFields: unknown): OptionField[] {
  return (Array.isArray(customFields) ? customFields : []).flatMap((raw): OptionField[] => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const key = typeof f.key === "string" ? f.key : "";
    const options = Array.isArray(f.options)
      ? f.options.filter((o): o is string => typeof o === "string" && o.trim() !== "")
      : [];
    if (!key || f.type !== "select" || options.length === 0 || key.includes("passport")) return [];
    const en = typeof f.label_en === "string" ? f.label_en : "";
    const ar = typeof f.label_ar === "string" ? f.label_ar : en;
    return [{ key, label_ar: ar || key, label_en: en || ar || key, options }];
  });
}

/** The line's answers with one set (or, when empty, taken out). */
export function withAnswer(
  fields: readonly LineField[],
  field: { key: string; label_ar: string; label_en: string },
  value: string,
): LineField[] {
  const others = fields.filter((f) => f.key !== field.key);
  return value.trim()
    ? [...others, { key: field.key, label_ar: field.label_ar, label_en: field.label_en, value }]
    : others;
}

/**
 * A line's text with its colour changed: the old colour's mention is replaced, else a line
 * naming the new one is added. The invoice and the packing slip print the text, so a piece cut
 * in another colour must not still read "Colour: Black".
 */
export function withColourText(
  description: string,
  from: string | null | undefined,
  to: string,
  lang: "ar" | "en",
): string {
  const old = (from ?? "").trim();
  const lines = description.split("\n");
  let at = -1;
  if (old) lines.forEach((line, i) => line.includes(old) && (at = i));
  if (at >= 0) {
    if (!to.trim()) return lines.filter((_, i) => i !== at).join("\n");
    lines[at] = lines[at].replace(old, to.trim());
    return lines.join("\n");
  }
  if (!to.trim()) return description;
  return [...lines, `${lang === "ar" ? "اللون" : "Colour"}: ${to.trim()}`].join("\n");
}

/** The version of the customer's saved measurements applied to the line, or null. */
export function appliedPassportVersion(fields: readonly LineField[]): string | null {
  return fields.find((f) => f.key === "fit_passport_version")?.value ?? null;
}

const lengthOf = (value: string) => {
  const n = Number.parseFloat(String(value).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The measurements typed on a line for one profile, by field, and the unit they are in. */
export function lineMeasurements(
  fields: readonly LineField[],
  profileKey: string,
): { values: Record<string, number>; unit: FitUnit } {
  const prefix = `fit_passport_${profileKey}_`;
  const values: Record<string, number> = {};
  for (const f of fields) {
    if (!f.key.startsWith(prefix)) continue;
    const n = lengthOf(f.value);
    if (n !== null) values[f.key.slice(prefix.length)] = n;
  }
  const unit: FitUnit =
    fields.find((f) => f.key === "fit_passport_unit")?.value === "cm" ? "cm" : "in";
  return { values, unit };
}

/**
 * The customer's saved measurements after keeping this line's: the line's values in the saved
 * measurements' unit (a new record takes the line's), the profile's other fields and the other
 * profiles as they were.
 */
export function passportAfterSave(
  saved: { measurements: unknown; preferred_length_unit?: FitUnit | null } | null,
  profiles: FitProfileDefinition[],
  profileKey: string,
  line: { values: Record<string, number>; unit: FitUnit },
): { measurements: Record<string, FitMeasurements>; unit: FitUnit } {
  const unit: FitUnit = saved?.preferred_length_unit ?? line.unit;
  const measurements = normalizeFitProfiles(profiles, saved?.measurements ?? {});
  const converted = Object.fromEntries(
    Object.entries(line.values).map(([key, n]) => [key, convertLength(n, line.unit, unit)]),
  );
  return {
    measurements: {
      ...measurements,
      [profileKey]: { ...(measurements[profileKey] ?? {}), ...converted },
    },
    unit,
  };
}

/**
 * When a piece started today should be ready, from the made-to-order time the store wrote:
 * its words, and the day they come to when they name a number of days. Nothing when the store
 * wrote none (a day is never made up).
 */
export function tailoredReadyDay(
  settings: Parameters<typeof tailoredEstimate>[0] | null | undefined,
  lang: "ar" | "en",
  now: Date,
): { text: string; day: string | null } | null {
  const text = settings ? tailoredEstimate(settings, lang) : null;
  if (!text) return null;
  const days = estimateDays(text);
  return { text, day: days ? expectedDay(now.toISOString(), days, lang) : null };
}
