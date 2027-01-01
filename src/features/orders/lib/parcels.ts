import { orderClosed, type StageOrder } from "@/lib/order-stage-rules";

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

/** Recorded dispatch, not delivery: an inconsistent allocation must never look complete. */
export function parcelProgress(
  lines: readonly OrderedLine[],
  parcels: readonly Pick<Parcel, "lines">[],
): { total: number; sent: number; remaining: number } | null {
  const ordered = new Map<string, number>();
  for (const line of lines) {
    if (
      !line.id ||
      ordered.has(line.id) ||
      !Number.isSafeInteger(line.quantity) ||
      line.quantity < 1
    )
      return null;
    ordered.set(line.id, line.quantity);
  }
  const total = [...ordered.values()].reduce((sum, quantity) => sum + quantity, 0);
  let sent = 0;
  for (const parcel of parcels) {
    if (!parcel.lines.length) return null;
    for (const line of parcel.lines) {
      const remaining = ordered.get(line.orderItemId);
      if (
        remaining === undefined ||
        !Number.isSafeInteger(line.quantity) ||
        line.quantity < 1 ||
        line.quantity > remaining
      )
        return null;
      ordered.set(line.orderItemId, remaining - line.quantity);
      sent += line.quantity;
    }
  }
  return { total, sent, remaining: total - sent };
}

/** A delivery can record actual parcels even after the stage is shipped, while still open. */
export function canRecordParcel(order: StageOrder): boolean {
  return (
    !orderClosed(order) &&
    String(order.fulfillment_status ?? "")
      .trim()
      .toUpperCase() !== "CANCELED" &&
    String(order.status ?? "")
      .trim()
      .toLowerCase() !== "draft" &&
    String(order.fulfillment_method || "delivery")
      .trim()
      .toLowerCase() === "delivery"
  );
}

/** No silent removal once the order is on its way; corrections must not erase history. */
export function beforeParcelDispatch(order: StageOrder): boolean {
  return (
    canRecordParcel(order) &&
    String(order.status ?? "")
      .trim()
      .toLowerCase() !== "shipped" &&
    !["SHIPPED", "OUT_FOR_DELIVERY", "READY_FOR_DELIVERY", "DELIVERY_FAILED"].includes(
      String(order.fulfillment_status ?? "")
        .trim()
        .toUpperCase(),
    )
  );
}

export type ParcelForm = {
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  /** How many of each line go in it, by the line's id. */
  picks: Record<string, number>;
};

export function parcelFormProblem(
  form: ParcelForm,
  lang: Lang,
  left?: ReadonlyArray<{ line: OrderedLine; left: number }>,
): string | null {
  const ar = lang === "ar";
  if (Object.values(form.picks).some((n) => !Number.isSafeInteger(n) || n < 0))
    return ar ? "الكمية غير صالحة." : "Invalid parcel quantity.";
  if (!Object.values(form.picks).some((n) => n > 0))
    return ar ? "اختر ما في الطرد." : "Choose what is in the parcel.";
  if (left) {
    const limits = new Map(left.map((entry) => [entry.line.id, entry.left]));
    if (Object.entries(form.picks).some(([id, quantity]) => quantity > (limits.get(id) ?? 0)))
      return ar
        ? "تغيرت الكميات المتبقية. أعد اختيار الكميات."
        : "Remaining quantities changed. Select the quantities again.";
  }
  return parcelLinkProblem(form.trackingUrl, lang);
}

export function parcelLinkProblem(link: string, lang: Lang): string | null {
  const url = link.trim();
  if (!url || /^https:\/\/\S+$/.test(url)) return null;
  return lang === "ar" ? "رابط التتبّع يبدأ بـ https://" : "A tracking link starts with https://";
}

/** What a customer was told of: these parcels, each with the number it can be followed by. */
export function parcelsTold(
  parcels: ReadonlyArray<Pick<Parcel, "id" | "trackingNumber">>,
): string | undefined {
  if (!parcels.length) return undefined;
  return parcels
    .map((parcel) => [parcel.id, parcel.trackingNumber].filter(Boolean).join(":"))
    .sort()
    .join(",");
}

/** Whether a parcel takes everything still to send, so the order is on its way. */
export function takesTheRest(
  picks: Record<string, number>,
  left: ReadonlyArray<{ line: OrderedLine; left: number }>,
): boolean {
  return left.length > 0 && left.every((l) => (picks[l.line.id ?? ""] ?? 0) === l.left);
}
