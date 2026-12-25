/**
 * What left the store and with whom (`order_parcels`, migration 20270110100000): a parcel has a
 * carrier, a tracking number and the pieces in it, so an order can go in more than one. Pure; the
 * database holds the same limits (`record_order_parcel`).
 */

export type ParcelLine = { orderItemId: string; quantity: number };
export type Parcel = {
  id: string;
  number: number;
  carrier: string | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  createdAt: string;
  lines: ParcelLine[];
};

type Lang = "ar" | "en";

/**
 * Carriers whose tracking page opens from a number alone. Any other is typed by name, with the
 * link the carrier gave when it has one.
 */
export const CARRIERS: ReadonlyArray<{ name: string; track: (number: string) => string }> = [
  {
    name: "Aramex",
    track: (n) => `https://www.aramex.com/track/results?ShipmentNumber=${encodeURIComponent(n)}`,
  },
  {
    name: "DHL",
    track: (n) =>
      `https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id=${encodeURIComponent(n)}`,
  },
  {
    name: "FedEx",
    track: (n) => `https://www.fedex.com/fedextrack/?trknbr=${encodeURIComponent(n)}`,
  },
  { name: "UPS", track: (n) => `https://www.ups.com/track?tracknum=${encodeURIComponent(n)}` },
];

const carrierOf = (name: string | null | undefined) =>
  CARRIERS.find(
    (c) =>
      c.name.toLowerCase() ===
      String(name ?? "")
        .trim()
        .toLowerCase(),
  );

/** Where a parcel is followed: the link staff gave, else the carrier's own page for its number. */
export function parcelTrackingUrl(
  parcel: Pick<Parcel, "carrier" | "trackingNumber" | "trackingUrl">,
): string | null {
  if (parcel.trackingUrl && /^https:\/\/\S+$/.test(parcel.trackingUrl)) return parcel.trackingUrl;
  const number = (parcel.trackingNumber ?? "").trim();
  return number ? (carrierOf(parcel.carrier)?.track(number) ?? null) : null;
}

/** "Parcel 1 · Aramex · AX123" */
export function parcelTitle(
  parcel: Pick<Parcel, "number" | "carrier" | "trackingNumber">,
  lang: Lang,
): string {
  return [
    lang === "ar" ? `الطرد ${parcel.number}` : `Parcel ${parcel.number}`,
    parcel.carrier,
    // A number reads left to right whatever the page.
    parcel.trackingNumber ? `\u2066${parcel.trackingNumber}\u2069` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

type OrderedLine = { id?: string | null; quantity: number; gift_line?: string | null };

/** How many of each line have not left yet, for the lines with any left. */
export function leftToSend<L extends OrderedLine>(
  lines: readonly L[],
  parcels: readonly Pick<Parcel, "lines">[],
): Array<{ line: L; left: number }> {
  const sent = new Map<string, number>();
  for (const parcel of parcels)
    for (const l of parcel.lines)
      sent.set(l.orderItemId, (sent.get(l.orderItemId) ?? 0) + l.quantity);
  return lines.flatMap((line) => {
    const left = line.id ? Number(line.quantity) - (sent.get(line.id) ?? 0) : 0;
    return left > 0 ? [{ line, left }] : [];
  });
}

export type ParcelForm = {
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  /** How many of each line go in it, by the line's id. */
  picks: Record<string, number>;
};

export function parcelFormProblem(form: ParcelForm, lang: Lang): string | null {
  const ar = lang === "ar";
  if (!Object.values(form.picks).some((n) => n > 0))
    return ar ? "اختر ما في الطرد." : "Choose what is in the parcel.";
  const url = form.trackingUrl.trim();
  if (url && !/^https:\/\/\S+$/.test(url))
    return ar ? "رابط التتبّع يبدأ بـ https://" : "A tracking link starts with https://";
  return null;
}

/** Whether a parcel takes everything still to send, so the order is on its way. */
export function takesTheRest(
  picks: Record<string, number>,
  left: ReadonlyArray<{ line: OrderedLine; left: number }>,
): boolean {
  return left.length > 0 && left.every((l) => (picks[l.line.id ?? ""] ?? 0) >= l.left);
}
