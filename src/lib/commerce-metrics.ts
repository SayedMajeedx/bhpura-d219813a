import { countsAsSold } from "./data/orders/sold-orders";

export type CustomerMetricOrder = {
  customer_id: string | null;
  currency?: string | null;
  total: number | string | null;
  created_at: string;
  status?: string | null;
  payment_status?: string | null;
  payment_method?: string | null;
  fulfillment_status?: string | null;
  advance_paid?: number | string | null;
  paid_amount?: number | string | null;
};

export type CustomerCrmStats = {
  totalOrders: number;
  lifetimeSpend: number;
  totalPaid: number;
  pendingAmount: number;
  hasPendingOrCod: boolean;
  lastOrderDate: string | null;
  badge: "VIP" | "Churn Risk" | "New Buyer" | "One-time" | "Regular" | null;
};

const normalized = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
type CustomerOrderStatus = Pick<
  CustomerMetricOrder,
  "status" | "payment_status" | "fulfillment_status"
>;
export function isRecognizedPaidSale(order: CustomerOrderStatus) {
  return normalized(order.payment_status) === "paid" && isActiveCustomerOrder(order);
}

export function isActiveCustomerOrder(order: CustomerOrderStatus) {
  return (
    countsAsSold(order.status) &&
    !["cancelled", "canceled", "refunded", "returned", "voided", "failed"].includes(
      normalized(order.fulfillment_status),
    ) &&
    !["refunded", "failed", "voided"].includes(normalized(order.payment_status))
  );
}

/** Order values may only be added in the same currency (legacy missing currency uses store currency). */
export function customerOrderValue(
  order: Pick<CustomerMetricOrder, "currency" | "total">,
  currency: string,
) {
  if (order.currency && normalized(order.currency) !== normalized(currency)) return 0;
  const amount = Number(order.total ?? 0);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

export const DEFAULT_VIP_THRESHOLDS: Record<string, number> = {
  BHD: 250,
  KWD: 200,
  OMR: 250,
  SAR: 2500,
  AED: 2500,
  QAR: 2500,
  USD: 700,
  EUR: 650,
  GBP: 550,
};

export function getVipThreshold(currency?: string): number {
  if (!currency) return 250;
  const normalizedKey = currency.toUpperCase().trim();
  return DEFAULT_VIP_THRESHOLDS[normalizedKey] ?? 250;
}

export const CUSTOMER_INACTIVITY_DAYS = 60;

function classifyCustomer(
  totalOrders: number,
  lifetimeSpend: number,
  lastOrderDate: string | null | undefined,
  currency: string,
  nowMs: number,
): CustomerCrmStats["badge"] {
  if (totalOrders < 1) return null;
  const threshold = getVipThreshold(currency);
  if (lifetimeSpend >= threshold || (totalOrders >= 3 && lifetimeSpend >= threshold * 0.4))
    return "VIP";
  const last = Date.parse(lastOrderDate ?? "");
  const inactive = Number.isFinite(last) && nowMs - last > CUSTOMER_INACTIVITY_DAYS * 86_400_000;
  if (totalOrders > 1) return inactive ? "Churn Risk" : "Regular";
  return inactive ? "One-time" : "New Buyer";
}

export type CustomerSegmentType = "vip" | "repeat" | "new" | "one_time" | "churn" | "lead";

export interface CustomerSegmentBadgeDetails {
  segment: CustomerSegmentType;
  label: { ar: string; en: string };
  classes: string;
  iconName: "crown" | "repeat" | "user-plus" | "alert-triangle" | "user";
}

export function resolveCustomerSegmentBadge(params: {
  totalOrders: number;
  lifetimeSpend: number;
  lastOrderDate?: string | null;
  currency?: string;
  nowMs?: number;
}): CustomerSegmentBadgeDetails {
  const {
    totalOrders,
    lifetimeSpend,
    lastOrderDate,
    currency = "BHD",
    nowMs = Date.now(),
  } = params;
  const badge = classifyCustomer(totalOrders, lifetimeSpend, lastOrderDate, currency, nowMs);

  if (badge === "VIP") {
    return {
      segment: "vip",
      label: { ar: "عميل مميز (VIP)", en: "VIP Customer" },
      classes:
        "bg-amber-100 text-amber-900 border border-amber-300/80 font-bold dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800",
      iconName: "crown",
    };
  }

  // 2. Churn Risk: Has multiple orders but no activity in the last 60 days
  if (badge === "Churn Risk") {
    return {
      segment: "churn",
      label: { ar: "عميل راكد (+60 يوم)", en: "Churn Risk (+60d)" },
      classes:
        "bg-rose-100 text-rose-900 border border-rose-300/80 font-bold dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800",
      iconName: "alert-triangle",
    };
  }

  // 3. Repeat Buyer: Has MORE THAN ONE order (>= 2 orders) and is active
  if (badge === "Regular") {
    return {
      segment: "repeat",
      label: { ar: "عميل متكرر", en: "Repeat Buyer" },
      classes:
        "bg-emerald-100 text-emerald-900 border border-emerald-300/80 font-bold dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800",
      iconName: "repeat",
    };
  }

  // 4. New Customer: EXACTLY ONE order
  if (badge === "One-time") {
    return {
      segment: "one_time",
      label: { ar: "عميل اشترى مرة واحدة", en: "One-time Buyer" },
      classes: "bg-muted text-muted-foreground border border-border font-medium",
      iconName: "user",
    };
  }
  if (badge === "New Buyer") {
    return {
      segment: "new",
      label: { ar: "عميل جديد", en: "New Customer" },
      classes:
        "bg-blue-100 text-blue-900 border border-blue-300/80 font-bold dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800",
      iconName: "user-plus",
    };
  }

  // 5. Lead / Prospective: 0 orders
  return {
    segment: "lead",
    label: { ar: "بدون طلبات", en: "No Orders Yet" },
    classes: "bg-muted text-muted-foreground border border-border font-medium",
    iconName: "user",
  };
}

export function buildCustomerCrmStats(
  orders: CustomerMetricOrder[],
  nowMs = Date.now(),
  currency = "BHD",
) {
  const grouped = new Map<string, CustomerMetricOrder[]>();
  orders.filter(isActiveCustomerOrder).forEach((order) => {
    if (!order.customer_id) return;
    const created = Date.parse(order.created_at);
    if (!Number.isFinite(created) || created > nowMs) return;
    const previous = grouped.get(order.customer_id);
    if (previous) previous.push(order);
    else grouped.set(order.customer_id, [order]);
  });

  const result = new Map<string, CustomerCrmStats>();
  grouped.forEach((customerOrders, customerId) => {
    const totalOrders = customerOrders.length;
    // Total confirmed purchases (excluding cancelled/refunded)
    const lifetimeSpend = customerOrders.reduce(
      (sum, order) => sum + customerOrderValue(order, currency),
      0,
    );
    // Actually collected/settled amounts
    const totalPaid = customerOrders.reduce((sum, order) => {
      if (isRecognizedPaidSale(order)) {
        return sum + customerOrderValue(order, currency);
      }
      if (order.currency && normalized(order.currency) !== normalized(currency)) return sum;
      const partial = Number(order.advance_paid ?? order.paid_amount ?? 0);
      return (
        sum +
        (Number.isFinite(partial)
          ? Math.max(0, Math.min(partial, customerOrderValue(order, currency)))
          : 0)
      );
    }, 0);

    const pendingAmount = Math.max(0, Number((lifetimeSpend - totalPaid).toFixed(3)));
    const hasPendingOrCod =
      pendingAmount > 0 ||
      customerOrders.some((o) => {
        const method = normalized(o.payment_method);
        return (
          ["cod", "cash", "cash_on_delivery"].includes(method) ||
          normalized(o.payment_status) !== "paid"
        );
      });

    const latest = customerOrders.reduce<CustomerMetricOrder | null>(
      (current, order) =>
        !current || Date.parse(order.created_at) > Date.parse(current.created_at) ? order : current,
      null,
    );
    const lastOrderDate = latest?.created_at ?? null;
    const badge = classifyCustomer(totalOrders, lifetimeSpend, lastOrderDate, currency, nowMs);

    result.set(customerId, {
      totalOrders,
      lifetimeSpend,
      totalPaid,
      pendingAmount,
      hasPendingOrCod,
      lastOrderDate,
      badge,
    });
  });
  return result;
}
