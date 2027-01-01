/**
 * How an order's journey reads to its shopper. A piece being made spends a week at the workshop,
 * so its order has steps of its own: it once sat on "confirmed" for all of them, with nothing to
 * say the piece was being worked on.
 */

export type TrackStep = { key: string; labelAr: string; labelEn: string };

export const READY_ORDER_STEPS: readonly TrackStep[] = [
  { key: "placed", labelAr: "تم الاستلام", labelEn: "Placed" },
  { key: "confirmed", labelAr: "تأكيد الطلب", labelEn: "Confirmed" },
  { key: "shipped", labelAr: "قيد الشحن", labelEn: "Shipped" },
  { key: "delivered", labelAr: "تم التوصيل", labelEn: "Delivered" },
];

export const TAILORED_ORDER_STEPS: readonly TrackStep[] = [
  { key: "confirmed", labelAr: "تأكيد الطلب", labelEn: "Confirmed" },
  { key: "making", labelAr: "قيد التجهيز", labelEn: "Being made" },
  { key: "ready", labelAr: "جاهزة", labelEn: "Ready" },
  { key: "shipped", labelAr: "في الطريق", labelEn: "On the way" },
  { key: "delivered", labelAr: "وصلت", labelEn: "Delivered" },
];

const ON_THE_WAY = new Set(["SHIPPED", "OUT_FOR_DELIVERY"]);
const DONE = new Set(["COMPLETED", "DELIVERED", "PICKED_UP"]);
const STOPPED = new Set(["cancelled", "canceled", "refunded", "voided", "failed", "returned"]);

/** A stopped order is not progressing, even if an old fulfillment stage is still recorded. */
export function trackingNotice(status: string, fulfillmentStatus: string | null | undefined) {
  const state = status.toLowerCase();
  const stage = String(fulfillmentStatus ?? "").toUpperCase();
  if (state === "refunded") return "refunded";
  if (state === "returned" || stage === "RETURNED") return "returned";
  if (
    state === "cancelled" ||
    state === "canceled" ||
    stage === "CANCELLED" ||
    stage === "CANCELED"
  )
    return "cancelled";
  if (STOPPED.has(state)) return "inactive";
  if (stage === "DELIVERY_FAILED") return "delivery_failed";
  if (state === "draft") return "draft";
  return null;
}
/** Back from the workshop. A paid order waits as NEEDS_PACKING before it goes, so that is not one. */
const MADE = new Set([
  "RECEIVED_FROM_TAILOR",
  "PACKING",
  "READY_FOR_PICKUP",
  "READY_FOR_DELIVERY",
  "ASSIGNED",
]);
const PREPARING = new Set([
  "SENT_TO_TAILOR",
  "RECEIVED_FROM_TAILOR",
  "PACKING",
  "NEEDS_PACKING",
  "READY_FOR_PICKUP",
  "READY_FOR_DELIVERY",
  "ASSIGNED",
]);

/** The step an order is at, or -1 when it was cancelled or refunded. */
export function activeTrackStep({
  status,
  paymentStatus,
  fulfillmentStatus,
  tailored,
}: {
  status: string;
  paymentStatus: string | null;
  fulfillmentStatus: string | null;
  tailored: boolean;
}): number {
  const state = status.toLowerCase();
  const stage = String(fulfillmentStatus || "ON_HOLD").toUpperCase();
  const notice = trackingNotice(status, fulfillmentStatus);
  if (notice && notice !== "delivery_failed") return -1;
  const steps = tailored ? TAILORED_ORDER_STEPS : READY_ORDER_STEPS;
  if (orderHandedOver(status, fulfillmentStatus)) return steps.length - 1;
  if (ON_THE_WAY.has(stage) || (!fulfillmentStatus && state === "shipped")) return steps.length - 2;
  if (tailored) {
    if (MADE.has(stage)) return 2;
    return stage === "SENT_TO_TAILOR" ? 1 : 0;
  }
  const paid = String(paymentStatus || "unpaid").toLowerCase() === "paid";
  return PREPARING.has(stage) || state === "confirmed" || paid ? 1 : 0;
}

/** Stages before a piece goes to the workshop: until then a measurement can still be put right. */
const BEFORE_THE_WORKSHOP = new Set(["ON_HOLD", "NEEDS_PACKING", ""]);

export function measurementsStillOpen(
  status: string,
  fulfillmentStatus: string | null | undefined,
): boolean {
  if (
    [
      "draft",
      "cancelled",
      "canceled",
      "refunded",
      "voided",
      "failed",
      "returned",
      "shipped",
    ].includes(status.toLowerCase()) ||
    orderHandedOver(status, fulfillmentStatus)
  )
    return false;
  return BEFORE_THE_WORKSHOP.has(String(fulfillmentStatus ?? "").toUpperCase());
}

/** Whether the order reached the shopper, when an alteration can be asked for. */
export function orderHandedOver(status: string, fulfillmentStatus: string | null | undefined) {
  const state = status.toLowerCase();
  if (trackingNotice(status, fulfillmentStatus)) return false;
  return (
    ["completed", "delivered", "picked_up"].includes(state) ||
    DONE.has(String(fulfillmentStatus).toUpperCase())
  );
}

/** A tailored order's public stage detail. No workshop activity or timestamp is inferred. */
export function atelierJourney({
  status,
  paymentStatus,
  fulfillmentStatus,
  fulfillmentMethod,
  makingLabel,
  lang,
}: {
  status: string;
  paymentStatus: string | null;
  fulfillmentStatus: string | null;
  fulfillmentMethod?: string | null;
  makingLabel?: string | null;
  lang: "ar" | "en";
}) {
  const stage = String(fulfillmentStatus ?? "").toUpperCase();
  const pickup = fulfillmentMethod === "pickup";
  const ar = lang === "ar";
  if (trackingNotice(status, fulfillmentStatus)) return null;
  const index = activeTrackStep({ status, paymentStatus, fulfillmentStatus, tailored: true });
  const current = pickup && stage === "READY_FOR_PICKUP" ? 3 : index;
  const steps = [
    ar ? "استلام الطلب" : "Order received",
    makingLabel || (ar ? "قيد التجهيز" : "Being made"),
    ar ? "التجهيز النهائي" : "Final preparation",
    pickup ? (ar ? "جاهز للاستلام" : "Ready to collect") : ar ? "التوصيل" : "Delivery",
    pickup ? (ar ? "تم الاستلام" : "Collected") : ar ? "تم التسليم" : "Delivered",
  ];
  let title = steps[current] ?? steps[0];
  let description = ar
    ? "تم تسجيل الطلب. ستظهر المرحلة التالية عند تحديث المتجر للحالة."
    : "Your order is recorded. The next stage will appear when the store updates its status.";
  if (current === 4) {
    description = pickup
      ? ar
        ? "تم تسجيل استلام الطلب من المتجر."
        : "The store has marked your order as collected."
      : ar
        ? "تم تسجيل تسليم الطلب."
        : "The store has marked your order as delivered.";
  } else if (stage === "SENT_TO_TAILOR") {
    description = ar
      ? "الطلب لدى الورشة. سيتم تحديث الحالة عند عودته منها."
      : "Your order is at the workshop. Its status will be updated when it returns.";
  } else if (stage === "RECEIVED_FROM_TAILOR") {
    title = ar ? "عاد الطلب من الورشة" : "Returned from the workshop";
    description = ar
      ? "تم تسجيل عودة الطلب من الورشة، ولم يتم تسليمه بعد."
      : "The order has returned from the workshop and has not been handed over yet.";
  } else if (stage === "PACKING") {
    title = ar ? "قيد التغليف" : "Being packed";
    description = ar
      ? "الطلب في مرحلة التغليف حسب تحديث المتجر."
      : "The store has marked the order as being packed.";
  } else if (stage === "ASSIGNED") {
    title = ar ? "تم تعيين مندوب" : "Courier assigned";
    description = ar
      ? "تم تعيين مندوب للطلب، ولا يعني ذلك أنه خرج للتوصيل."
      : "A courier has been assigned. This does not mean the order has been dispatched.";
  } else if (stage === "READY_FOR_DELIVERY") {
    title = ar ? "جاهز للتوصيل" : "Ready for delivery";
    description = ar
      ? "الطلب جاهز للتوصيل ولم يتم تسجيل خروجه بعد."
      : "Your order is ready for delivery but has not been marked as dispatched.";
  } else if (stage === "READY_FOR_PICKUP" && pickup) {
    description = ar
      ? "يمكن استلام الطلب وفق ترتيبات الاستلام مع المتجر."
      : "Your order is ready to collect according to the store's pickup arrangements.";
  } else if (current === 3) {
    title = ar ? "في الطريق" : "On the way";
    description = ar
      ? "تم تسجيل خروج الطلب للتوصيل."
      : "The store has marked the order as dispatched.";
  } else if (stage === "NEEDS_PACKING") {
    title = ar ? "بانتظار التجهيز" : "Awaiting preparation";
    description = ar
      ? "الطلب بانتظار التجهيز ولم يتم تسجيل دخوله الورشة بعد."
      : "Your order is awaiting preparation. It has not been marked as at the workshop yet.";
  }
  // Courier assignment can precede tailoring; no manufacturing progress is proven by it.
  return {
    steps,
    current: stage === "ASSIGNED" && current !== 4 ? null : current,
    title,
    description,
  };
}

/** A WhatsApp chat with the store, a message already written. */
export function storeChatLink(chat: string | null, message: string): string | null {
  return chat ? `${chat}?text=${encodeURIComponent(message)}` : null;
}

/** One contextual request, only when the store offers a chat and the order's stage allows it. */
export function atelierContact({
  status,
  fulfillmentStatus,
  fulfillmentMethod,
  tailored,
  chat,
  number,
  lang,
}: {
  status: string;
  fulfillmentStatus: string | null;
  fulfillmentMethod?: string | null;
  tailored: boolean;
  chat: string | null;
  number: string;
  lang: "ar" | "en";
}) {
  if (!tailored || !chat || !["delivery", "pickup"].includes(fulfillmentMethod || "delivery"))
    return null;
  const ar = lang === "ar";
  if (measurementsStillOpen(status, fulfillmentStatus))
    return {
      url: storeChatLink(
        chat,
        ar
          ? `أرغب في تعديل قياسات الطلب ${number}`
          : `I would like to change the measurements on order ${number}`,
      )!,
      label: ar ? "تعديل القياسات" : "Change measurements",
    };
  if (orderHandedOver(status, fulfillmentStatus))
    return {
      url: storeChatLink(
        chat,
        ar
          ? `أرغب في طلب تعديل على الطلب ${number}`
          : `I would like an alteration on order ${number}`,
      )!,
      label: ar ? "طلب تعديل" : "Ask for an alteration",
    };
  return null;
}
