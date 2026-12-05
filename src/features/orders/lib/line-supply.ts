import { NOTE_KEYS, isMeasurementKey, madeToMeasure } from "@/lib/made-to-measure";

/**
 * Where a piece added to an order comes from at first: the store's own stock while it has some,
 * else a partner shop holding one; a made-to-order piece with none is made. Staff change it on the
 * line (`LineSupplyChoice`). It once sent every piece the store had none of to the partner shop,
 * a made-to-order one too, whose save then failed for want of stock.
 */
export function lineSupplyFor({
  mainStock,
  partnerStock,
  madeToOrder,
}: {
  mainStock: number;
  partnerStock: number;
  madeToOrder: boolean;
}): "main" | "incubator" | "custom" {
  if (mainStock > 0) return "main";
  if (partnerStock > 0) return "incubator";
  return madeToOrder ? "custom" : "main";
}

/**
 * Whether adding a piece must ask where it comes from: the store has none ready, and it could
 * equally be a partner shop's piece or made to order. A silent guess sent Sabeeka 53 to the
 * partner shop on a customer's tailored order (the review of 2026-12-05). With one way only, or
 * stock in the store, it takes `lineSupplyFor`'s answer and staff change it on the line.
 */
export function supplyNeedsChoice({
  mainStock,
  partnerStock,
  madeToOrder,
}: {
  mainStock: number;
  partnerStock: number;
  madeToOrder: boolean;
}): boolean {
  return mainStock <= 0 && partnerStock > 0 && madeToOrder;
}

type SupplyLine = {
  location?: "main" | "incubator" | "custom" | null;
  description: string;
  selected_variant?: { size?: string | null; color?: string | null; fabric?: string | null } | null;
  custom_field_values?: Array<{
    key: string;
    label_ar: string | null;
    label_en: string | null;
    value: string;
  }>;
};

/** What a made-to-measure piece carries that a ready piece does not. */
function tailoringOnly(key: string): boolean {
  return isMeasurementKey(key) || key.startsWith("fit_passport_") || NOTE_KEYS.has(key);
}

/**
 * Whether taking this line out of made to order removes something typed for it: its measurements
 * or its notes for the workshop. The line asks first then.
 */
export function leavingTailoringLosesWork(line: SupplyLine): boolean {
  return (line.custom_field_values ?? []).some(
    (field) => tailoringOnly(field.key) && String(field.value ?? "").trim() !== "",
  );
}

/**
 * A line moved from made to order to a ready piece (the store's stock or a partner shop's). A
 * piece made to measure lost its size when its measurements were typed (`madeToMeasurePatch`);
 * a ready piece is its catalogue size again, so it takes back the variant's options and text, and
 * its measurements, their bookkeeping and the notes for the workshop come off. It once kept the
 * measurements and stayed with no size: a ready piece invoiced and packed as "Full length 55".
 */
export function readyPiecePatch<L extends SupplyLine>(
  line: L,
  location: "main" | "incubator",
  variantLine: Pick<L, "description" | "selected_variant"> | null,
): Pick<Partial<L>, "custom_field_values" | "description" | "selected_variant"> & {
  location: "main" | "incubator";
} {
  if (line.location !== "custom") return { location };
  const sized = madeToMeasure(line);
  return {
    location,
    custom_field_values: (line.custom_field_values ?? []).filter(
      (field) => !tailoringOnly(field.key),
    ),
    ...(sized && variantLine
      ? { description: variantLine.description, selected_variant: variantLine.selected_variant }
      : {}),
  };
}
