import { getOrderWorkflow, type OrderWorkflowInput } from "@/lib/order-workflow";
import { orderReleased } from "@/lib/order-released";
import { countsAsSold } from "@/lib/data/orders/sold-orders";
import { localParts } from "@/lib/delivery-schedule";
import { orderWaiting } from "./order-card";

const DAY_MS = 86_400_000;
const DELIVERY_WINDOW_DAYS = 30;
const normalize = (value?: string | null) => (value ?? "").trim().toLowerCase();

export type OperationsOrder = OrderWorkflowInput & {
  id: string;
  invoice_number?: number | string | null;
  created_at?: string | null;
  updated_at?: string | null;
  stage_changed_at?: string | null;
  requested_date?: string | null;
  requested_slot?: string | null;
  delivered_at?: string | null;
  completed_at?: string | null;
  benefit_receipt_key?: string | null;
};

export type OperationsGroup =
  "workshop" | "preparation" | "handover" | "waiting" | "missed" | "deliveryIssues";
type WorkRow = {
  id: string;
  invoiceNumber: OperationsOrder["invoice_number"];
  stage: ReturnType<typeof getOrderWorkflow>["fulfillment"];
  waitingDays: number | null;
  requestedDate: string | null;
  requestedSlot: string | null;
  customPieces: number;
  late: boolean;
};

/** Compare with the customer's actual requested window on the store's clock, not a guessed SLA.
 * A date-only request is missed only the following day. Malformed dates/slots are not evaluated.
 */
export function missedRequestedWindow(
  order: Pick<OperationsOrder, "requested_date" | "requested_slot">,
  moment: Date,
  timezone: string,
): boolean | null {
  const requested = order.requested_date ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(requested)) return null;
  const date = new Date(requested + "T00:00:00Z");
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== requested ||
    !Number.isFinite(moment.getTime())
  )
    return null;
  const slot = order.requested_slot;
  const match = slot ? /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(slot) : null;
  if (slot && (!match || slot.slice(0, 5) >= slot.slice(6))) return null;
  const local = localParts(moment, timezone);
  return (
    local.date > requested ||
    (local.date === requested && Boolean(slot && local.time > slot.slice(6)))
  );
}

export function operationalIntelligence(
  orders: readonly OperationsOrder[],
  {
    now = new Date(),
    productionStages,
    timezone,
  }: {
    now?: Date;
    productionStages: boolean;
    /** Null while store settings are unavailable: requested-date metrics must not guess a clock. */
    timezone: string | null;
  },
) {
  const groups: Record<OperationsGroup, WorkRow[]> = {
    workshop: [],
    preparation: [],
    handover: [],
    waiting: [],
    missed: [],
    deliveryIssues: [],
  };
  const seen = new Set<string>();
  let deliveries = 0;
  let completedWithoutDeliveryTime = 0;
  let measuredLeadTime = 0;
  let leadTimeDays = 0;
  let scheduledDeliveries = 0;
  let onTimeDeliveries = 0;
  let workshopPieces = 0;
  for (const order of orders) {
    if (seen.has(order.id)) continue;
    seen.add(order.id);
    const status = normalize(order.status);
    const payment = normalize(order.payment_status);
    const fulfillment = normalize(order.fulfillment_status);
    const method = normalize(order.fulfillment_method);
    if (
      [
        "draft",
        "archived_historical",
        "cancelled",
        "canceled",
        "refunded",
        "voided",
        "returned",
      ].includes(status) ||
      ["refunded", "failed", "declined", "voided"].includes(payment) ||
      ["cancelled", "canceled", "returned", "refunded"].includes(fulfillment)
    )
      continue;
    const workflow = getOrderWorkflow(order, { productionStages, now });
    const placed = Date.parse(order.created_at ?? "");
    const delivered = Date.parse(order.delivered_at ?? "");
    const completed = Date.parse(order.completed_at ?? "");
    if (
      method === "delivery" &&
      workflow.fulfillment === "completed" &&
      !orderReleased(status, payment) &&
      (!Number.isFinite(delivered) ||
        delivered > now.getTime() ||
        (Number.isFinite(placed) && delivered < placed)) &&
      Number.isFinite(completed) &&
      completed >= now.getTime() - DELIVERY_WINDOW_DAYS * DAY_MS &&
      completed <= now.getTime()
    ) {
      completedWithoutDeliveryTime++;
    }
    if (
      method === "delivery" &&
      workflow.fulfillment === "completed" &&
      !orderReleased(status, payment) &&
      Number.isFinite(delivered) &&
      (!Number.isFinite(placed) || delivered >= placed) &&
      delivered >= now.getTime() - DELIVERY_WINDOW_DAYS * DAY_MS &&
      delivered <= now.getTime()
    ) {
      deliveries++;
      if (Number.isFinite(placed) && placed <= delivered) {
        leadTimeDays += (delivered - placed) / DAY_MS;
        measuredLeadTime++;
      }
      if (timezone) {
        const missed = missedRequestedWindow(order, new Date(delivered), timezone);
        if (missed !== null) {
          scheduledDeliveries++;
          if (!missed) onTimeDeliveries++;
        }
      }
    }
    // Explicit delivery failure is an exception, not an abandoned payment.
    const deliveryIssue =
      method === "delivery" &&
      fulfillment === "delivery_failed" &&
      workflow.fulfillment === "failed";
    if (workflow.terminal || (!deliveryIssue && orderReleased(status, payment))) continue;
    const receiptReview =
      workflow.nextAction === "validate_payment" && Boolean(order.benefit_receipt_key);
    if (
      !deliveryIssue &&
      !receiptReview &&
      (!countsAsSold(status) || workflow.awaitingPayment || workflow.nextAction === "none")
    )
      continue;
    if (
      method === "appointment" &&
      (!Number.isFinite(Date.parse(order.bookings?.[0]?.starts_at ?? "")) ||
        Date.parse(order.bookings?.[0]?.starts_at ?? "") > now.getTime())
    )
      continue;
    const waiting = orderWaiting(order, { now, productionStages });
    // Only explicit custom locations are counted as pieces, not inferred from product names.
    const customPieces = (order.order_items ?? []).reduce((sum, line) => {
      const qty = Number(line.quantity);
      return sum + (line.location === "custom" && Number.isInteger(qty) && qty > 0 ? qty : 0);
    }, 0);
    const row: WorkRow = {
      id: order.id,
      invoiceNumber: order.invoice_number,
      stage: workflow.fulfillment,
      waitingDays: waiting?.days ?? null,
      requestedDate: order.requested_date ?? null,
      requestedSlot: order.requested_slot ?? null,
      customPieces,
      late: waiting?.late ?? false,
    };
    if (deliveryIssue) groups.deliveryIssues.push(row);
    else if (receiptReview) {
      // Receipt reviews are not production workload.
    } else if (
      [
        "send_to_tailor",
        "receive_from_tailor",
        "send_to_workshop",
        "receive_from_workshop",
      ].includes(workflow.nextAction)
    ) {
      groups.workshop.push(row);
      workshopPieces += customPieces;
    } else if (["assigned", "out_for_delivery", "ready_for_pickup"].includes(workflow.fulfillment))
      groups.handover.push(row);
    else if (method !== "appointment" && method !== "digital") groups.preparation.push(row);
    if (waiting) groups.waiting.push(row);
    if (
      !receiptReview &&
      ["delivery", "pickup"].includes(method) &&
      timezone &&
      missedRequestedWindow(order, now, timezone) === true
    )
      groups.missed.push(row);
  }
  for (const rows of Object.values(groups))
    rows.sort(
      (a, b) =>
        (b.waitingDays ?? 0) - (a.waitingDays ?? 0) ||
        (a.requestedDate ?? "9999").localeCompare(b.requestedDate ?? "9999"),
    );
  return {
    groups,
    workshopPieces,
    deliveries,
    completedWithoutDeliveryTime,
    measuredLeadTime,
    averageLeadDays: measuredLeadTime ? leadTimeDays / measuredLeadTime : null,
    scheduledDeliveries,
    onTimeDeliveries,
    onTimeRate: scheduledDeliveries ? (100 * onTimeDeliveries) / scheduledDeliveries : null,
  };
}
