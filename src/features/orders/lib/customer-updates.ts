import { orderNumberText, orderNumberLabel, type OrderNumberFormat } from "@/lib/order-number";
import { orderClosed } from "@/lib/order-stage-rules";
import { parcelTrackingUrl, type Parcel } from "./parcels";

/**
 * What a customer is told at each stage of their order, written for WhatsApp in the order's own
 * language, with the link that shows where the order is. Pure: a person opens the chat and sends
 * it, nothing is sent by itself. Arabic is written with no verb or pronoun that agrees with the
 * reader, as in the store's other messages.
 */

export type UpdateKind =
  | "received"
  | "preparing"
  | "making"
  | "made"
  | "ready_for_pickup"
  | "on_the_way"
  | "not_delivered"
  | "delivered"
  | "cancelled";

type Lang = "ar" | "en";

export type UpdateOrder = {
  status?: string | null;
  fulfillment_status?: string | null;
  fulfillment_method?: string | null;
  payment_status?: string | null;
};

const STAGE_KIND: Record<string, UpdateKind> = {
  ON_HOLD: "received",
  NEEDS_PACKING: "preparing",
  PACKING: "preparing",
  ASSIGNED: "preparing",
  SENT_TO_TAILOR: "making",
  RECEIVED_FROM_TAILOR: "made",
  READY_FOR_PICKUP: "ready_for_pickup",
  READY_FOR_DELIVERY: "on_the_way",
  SHIPPED: "on_the_way",
  OUT_FOR_DELIVERY: "on_the_way",
  DELIVERY_FAILED: "not_delivered",
};

/** Which message an order's stage calls for; null when there is none (a draft, an appointment). */
export function updateKind(order: UpdateOrder): UpdateKind | null {
  const method = String(order.fulfillment_method || "delivery").toLowerCase();
  if (method === "appointment" || method === "digital") return null;
  const closed = orderClosed(order);
  if (closed) return closed === "cancelled" ? "cancelled" : "delivered";
  if (String(order.status ?? "").toLowerCase() === "draft") return null;
  return STAGE_KIND[String(order.fulfillment_status || "ON_HOLD").toUpperCase()] ?? null;
}

/** What the message is about, for the button and the order's activity. */
export const UPDATE_LABEL: Record<UpdateKind, Record<Lang, string>> = {
  received: { ar: "استلمنا الطلب", en: "Order received" },
  preparing: { ar: "الطلب قيد التجهيز", en: "Being prepared" },
  making: { ar: "بدأ العمل على القطعة", en: "Being made" },
  made: { ar: "القطعة جاهزة", en: "The piece is ready" },
  ready_for_pickup: { ar: "جاهز للاستلام", en: "Ready to collect" },
  on_the_way: { ar: "الطلب في الطريق", en: "On the way" },
  not_delivered: { ar: "تعذّر التوصيل", en: "Could not be delivered" },
  delivered: { ar: "تم التسليم", en: "Delivered" },
  cancelled: { ar: "أُلغي الطلب", en: "Cancelled" },
};

/** Stages the customer has nothing left to follow. */
const NOTHING_TO_FOLLOW: readonly UpdateKind[] = ["delivered", "cancelled"];

export function customerUpdateMessage({
  kind,
  lang,
  storeName,
  customerName,
  invoiceNumber,
  numberFormat,
  trackUrl,
  parcels = [],
  estimate,
  pickupPlace,
}: {
  kind: UpdateKind;
  lang: Lang;
  storeName: string;
  customerName?: string | null;
  invoiceNumber: number | string;
  numberFormat?: OrderNumberFormat | null;
  /** The order's tracking page (`trackOrderAddress`). */
  trackUrl?: string | null;
  parcels?: readonly Parcel[];
  /** The store's own sentence about how long a made-to-order piece takes, if it wrote one. */
  estimate?: string | null;
  /** Where a pickup waits, as the store names it. */
  pickupPlace?: string | null;
}): string {
  const ar = lang === "ar";
  const name = (customerName ?? "").trim();
  const number = ar
    ? `رقم ${orderNumberText(invoiceNumber, numberFormat)}`
    : orderNumberLabel(invoiceNumber, numberFormat);
  const place = (pickupPlace ?? "").trim();
  const body: Record<UpdateKind, string> = {
    received: ar
      ? `استلمنا الطلب ${number} من ${storeName}، وسنؤكده قريباً.`
      : `We have your order ${number} from ${storeName} and will confirm it soon.`,
    preparing: ar
      ? `الطلب ${number} من ${storeName} مؤكد وقيد التجهيز.`
      : `Your order ${number} from ${storeName} is confirmed and being prepared.`,
    making: ar
      ? `بدأنا العمل على الطلب ${number} من ${storeName}.`
      : `We have started making your order ${number} from ${storeName}.`,
    made: ar
      ? `القطعة جاهزة: الطلب ${number} من ${storeName} في مرحلة التجهيز الأخيرة.`
      : `Your piece is made: order ${number} from ${storeName} is in its last preparation.`,
    ready_for_pickup: ar
      ? `الطلب ${number} من ${storeName} جاهز للاستلام${place ? ` من ${place}` : ""}.`
      : `Your order ${number} from ${storeName} is ready to collect${place ? ` from ${place}` : ""}.`,
    on_the_way: ar
      ? `الطلب ${number} من ${storeName} في الطريق.`
      : `Your order ${number} from ${storeName} is on its way.`,
    not_delivered: ar
      ? `حاولنا توصيل الطلب ${number} من ${storeName} ولم نتمكن. ما الوقت المناسب لإعادة التوصيل؟`
      : `We tried to deliver your order ${number} from ${storeName} and could not. When would suit you for another try?`,
    delivered: ar
      ? `تم تسليم الطلب ${number}. نتمنى أن تنال القطعة الإعجاب.`
      : `Your order ${number} has been delivered. We hope you love it.`,
    cancelled: ar
      ? `أُلغي الطلب ${number} من ${storeName}. لأي استفسار نحن هنا.`
      : `Your order ${number} from ${storeName} has been cancelled. We are here for any question.`,
  };
  const hello = name ? (ar ? `مرحباً ${name}،` : `Hello ${name},`) : ar ? "مرحباً،" : "Hello,";
  const parcelLines =
    kind === "on_the_way"
      ? parcels.flatMap((parcel) => {
          if (!parcel.trackingNumber && !parcel.trackingUrl) return [];
          const label = [
            parcels.length > 1 ? (ar ? `الطرد ${parcel.number}` : `Parcel ${parcel.number}`) : null,
            parcel.carrier,
            parcel.trackingNumber,
          ]
            .filter(Boolean)
            .join(" · ");
          return [[label, parcelTrackingUrl(parcel)].filter(Boolean).join("\n")];
        })
      : [];
  const follow =
    trackUrl && !NOTHING_TO_FOLLOW.includes(kind)
      ? ar
        ? `لمتابعة الطلب: ${trackUrl}`
        : `Follow your order: ${trackUrl}`
      : "";
  return [
    hello,
    body[kind],
    kind === "making" ? (estimate ?? "").trim() : "",
    ...parcelLines,
    follow,
    ar ? "شكراً لك." : "Thank you.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The order's activity entry when a message is opened, and what it reads back. */
export const CUSTOMER_UPDATE_ACTION = "customer_update";

export type UpdateLog = {
  action: string;
  created_at: string;
  metadata?: unknown;
};

/** When the customer was last sent this message, or null: a stage is not told twice unknowingly. */
export function lastUpdateSent(logs: readonly UpdateLog[], kind: UpdateKind): string | null {
  return (
    logs
      .filter(
        (log) =>
          log.action === CUSTOMER_UPDATE_ACTION &&
          (log.metadata as { kind?: unknown } | null)?.kind === kind,
      )
      .map((log) => log.created_at)
      .sort()
      .at(-1) ?? null
  );
}
