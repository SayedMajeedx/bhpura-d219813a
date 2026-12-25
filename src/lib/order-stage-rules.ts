/**
 * Which stage an order may move to, by whom, and what its `status` becomes: the twin of the
 * database's `set_order_stage` (migration 20270104100000), which is the only way a person moves
 * an order's stage. The screens read it to offer only the moves the database takes; the database
 * decides. `tests/order-stage-function-migration.test.ts` runs the two against each other.
 */

export type StageProblem =
  | "NOT_AUTHORIZED"
  | "UNKNOWN_STAGE"
  | "STAGE_NOT_FOR_ORDER"
  | "COURIER_ONLY_FOR_DELIVERY"
  | "ORDER_HANDED_OVER"
  | "REOPEN_ON_HOLD"
  | "ORDER_CLOSED"
  | "REASON_REQUIRED"
  | "ORDER_UNPAID";

export type StageOrder = {
  fulfillment_method?: string | null;
  fulfillment_status?: string | null;
  status?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  advance_paid?: number | string | null;
  total?: number | string | null;
};

/** Who is moving the order: its store's order staff (an admin among them) or its courier. */
export type StageMover = { staff: boolean; admin: boolean; courier: boolean };

export type StageMoveOptions = {
  reason?: string | null;
  override?: boolean;
  /** A courier is assigned or taken off (deliveries only, staff only). */
  courierChange?: boolean;
  /**
   * What the order owes up front (its advance, or a booking's deposit, else its total), when
   * known. Unknown, an order paid in part is let through here and the database decides.
   */
  upfront?: number | null;
};

const STAGE_STATUS: Record<string, string> = {
  NEEDS_PACKING: "confirmed",
  ASSIGNED: "confirmed",
  PACKING: "packing",
  SENT_TO_TAILOR: "sent_to_tailor",
  RECEIVED_FROM_TAILOR: "received_from_tailor",
  READY_FOR_PICKUP: "ready_for_pickup",
  SHIPPED: "shipped",
  OUT_FOR_DELIVERY: "shipped",
  READY_FOR_DELIVERY: "shipped",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
};

const RELEASED = ["cancelled", "canceled", "refunded", "voided", "failed"];
const HANDED_OVER_STATUS = ["completed", "delivered", "picked_up", "returned"];
const HANDED_OVER_STAGE = ["COMPLETED", "DELIVERED", "PICKED_UP", "RETURNED"];
const PREPAID_METHODS = [
  "benefit",
  "benefitpay",
  "benefit_pay",
  "bank_transfer",
  "card",
  "tap",
  "creimax",
  "credit",
  "credit_card",
  "debit_card",
  "apple_pay",
  "google_pay",
];
/** Stages an order paid by card or transfer reaches only once what it owes up front is in. */
const PAID_FIRST = [
  "NEEDS_PACKING",
  "PACKING",
  "READY_FOR_PICKUP",
  "ASSIGNED",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "READY_FOR_DELIVERY",
];
/** A way of paying that is collected before the order is prepared (a transfer or a card). */
export function isPrepaidMethod(method: string | null | undefined): boolean {
  return PREPAID_METHODS.includes(lower(method));
}
const ANY_KIND = ["ON_HOLD", "NEEDS_PACKING", "COMPLETED", "CANCELLED"];
const KIND_STAGES: Record<string, string[]> = {
  delivery: [
    "PACKING",
    "SENT_TO_TAILOR",
    "RECEIVED_FROM_TAILOR",
    "ASSIGNED",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "READY_FOR_DELIVERY",
  ],
  pickup: ["PACKING", "SENT_TO_TAILOR", "RECEIVED_FROM_TAILOR", "READY_FOR_PICKUP"],
};

const lower = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

/** The stage in its stored spelling, or null when there is no such stage. */
export function stageKey(stage: string | null | undefined): string | null {
  let key = String(stage ?? "")
    .trim()
    .toUpperCase();
  if (key === "DELIVERED" || key === "PICKED_UP") key = "COMPLETED";
  if (key === "CANCELED") key = "CANCELLED";
  return key === "ON_HOLD" || key in STAGE_STATUS ? key : null;
}

/** What `status` becomes at a stage: the database's `order_stage_status`. */
export function stageStatus(
  stage: string,
  currentStatus: string | null | undefined,
  paymentStatus: string | null | undefined,
  advancePaid: number | string | null | undefined,
): string | null {
  const key = String(stage).toUpperCase();
  if (key !== "ON_HOLD") return STAGE_STATUS[key] ?? null;
  const current = lower(currentStatus);
  if (["draft", "pending", "pending_verification"].includes(current)) return current;
  const collected =
    ["paid", "partially_paid", "partial"].includes(lower(paymentStatus)) ||
    Number(advancePaid ?? 0) > 0;
  if ([...RELEASED, ""].includes(current) && !collected) return "pending";
  return "confirmed";
}

/** Whether the order is closed: handed over, cancelled, or still open (null). */
export function orderClosed(order: StageOrder): "handed_over" | "cancelled" | null {
  const stage = String(order.fulfillment_status || "ON_HOLD")
    .trim()
    .toUpperCase();
  const status = lower(order.status);
  if (stage === "CANCELLED" || RELEASED.includes(status)) return "cancelled";
  if (HANDED_OVER_STAGE.includes(stage) || HANDED_OVER_STATUS.includes(status))
    return "handed_over";
  return null;
}

/** Why `who` may not move `order` to `target`, or null when the database will take it. */
export function stageMoveProblem(
  order: StageOrder,
  target: string,
  who: StageMover,
  options: StageMoveOptions = {},
): StageProblem | null {
  if (!who.staff && !who.courier) return "NOT_AUTHORIZED";
  const key = stageKey(target);
  if (!key) return "UNKNOWN_STAGE";
  const reason = (options.reason ?? "").trim();
  if (
    !who.staff &&
    (!["SHIPPED", "OUT_FOR_DELIVERY"].includes(key) ||
      options.courierChange ||
      options.override !== undefined ||
      reason)
  ) {
    return "NOT_AUTHORIZED";
  }

  const kind = lower(order.fulfillment_method) || "delivery";
  if (!ANY_KIND.includes(key) && !(KIND_STAGES[kind] ?? []).includes(key)) {
    return "STAGE_NOT_FOR_ORDER";
  }
  if (options.courierChange && kind !== "delivery") return "COURIER_ONLY_FOR_DELIVERY";

  const current = String(order.fulfillment_status || "ON_HOLD")
    .trim()
    .toUpperCase();
  const closed = orderClosed(order);
  if (closed) {
    const stays =
      (closed === "cancelled" && key === "CANCELLED") ||
      (closed === "handed_over" && key === "COMPLETED");
    if (!stays) {
      if (closed === "handed_over" && key === "CANCELLED") return "ORDER_HANDED_OVER";
      if (closed === "cancelled" && key !== "ON_HOLD") return "REOPEN_ON_HOLD";
      if (!who.admin) return "ORDER_CLOSED";
      if (reason.length < 3) return "REASON_REQUIRED";
    }
  }

  const payment = lower(order.payment_status);
  if (
    PAID_FIRST.includes(key) &&
    key !== current &&
    PREPAID_METHODS.includes(lower(order.payment_method)) &&
    payment !== "paid" &&
    !(options.override && who.admin)
  ) {
    if (payment !== "partially_paid" && payment !== "partial") return "ORDER_UNPAID";
    if (options.upfront != null && Number(order.advance_paid ?? 0) < options.upfront - 0.001) {
      return "ORDER_UNPAID";
    }
  }
  return null;
}

/** Whether a move reopens a closed order (it then needs an admin and a reason). */
export function reopensOrder(order: StageOrder, target: string): boolean {
  const closed = orderClosed(order);
  const key = stageKey(target);
  if (!closed || !key) return false;
  return !(
    (closed === "cancelled" && key === "CANCELLED") ||
    (closed === "handed_over" && key === "COMPLETED")
  );
}

const CODES: StageProblem[] = [
  "NOT_AUTHORIZED",
  "UNKNOWN_STAGE",
  "STAGE_NOT_FOR_ORDER",
  "COURIER_ONLY_FOR_DELIVERY",
  "ORDER_HANDED_OVER",
  "REOPEN_ON_HOLD",
  "ORDER_CLOSED",
  "REASON_REQUIRED",
  "ORDER_UNPAID",
];

/** The database's refusal named in an error, if it is one of set_order_stage's. */
export function stageProblemOf(error: unknown): StageProblem | "STAGE_THROUGH_FUNCTION" | null {
  const message =
    typeof error === "string"
      ? error
      : String((error as { message?: unknown } | null)?.message ?? "");
  if (message.includes("ORDER_STAGE_THROUGH_FUNCTION")) return "STAGE_THROUGH_FUNCTION";
  return CODES.find((code) => message.includes(code)) ?? null;
}

/**
 * The stage a status word sent to the store's public API means (`PATCH /api/v1/orders/:id/status`),
 * or null for a word it does not take. A stage's own name is taken too. The API once wrote the
 * word into `status` as it was, past every rule; it now moves the stage through `set_order_stage`.
 */
const API_STATUS_STAGE: Record<string, string> = {
  pending: "ON_HOLD",
  on_hold: "ON_HOLD",
  confirmed: "NEEDS_PACKING",
  processing: "NEEDS_PACKING",
  packing: "PACKING",
  ready_for_pickup: "READY_FOR_PICKUP",
  shipped: "SHIPPED",
  out_for_delivery: "OUT_FOR_DELIVERY",
  delivered: "COMPLETED",
  picked_up: "COMPLETED",
  completed: "COMPLETED",
  cancelled: "CANCELLED",
  canceled: "CANCELLED",
};

export function apiStatusStage(status: unknown): string | null {
  const word = String(status ?? "")
    .trim()
    .toLowerCase();
  if (!word) return null;
  return API_STATUS_STAGE[word] ?? stageKey(word);
}
