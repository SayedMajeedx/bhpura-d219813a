import {
  CUSTOMER_INACTIVITY_DAYS,
  buildCustomerCrmStats,
  isActiveCustomerOrder,
  type CustomerCrmStats,
  type CustomerMetricOrder,
} from "@/lib/commerce-metrics";

const DAY_MS = 86_400_000;
export const CUSTOMER_REPURCHASE_DAYS = CUSTOMER_INACTIVITY_DAYS;
const COHORT_LOOKBACK_DAYS = 180;
export type CustomerOpportunity = "inactiveVip" | "inactiveRepeat" | "firstTime";

export function customerIntelligence(
  customerIds: readonly string[],
  stats: ReadonlyMap<string, CustomerCrmStats>,
  orders: readonly CustomerMetricOrder[],
  now = Date.now(),
) {
  const ids = new Set(customerIds);
  const opportunities: Record<CustomerOpportunity, string[]> = {
    inactiveVip: [],
    inactiveRepeat: [],
    firstTime: [],
  };
  const dates = new Map<string, number[]>();
  const uncertain = new Set<string>();
  for (const order of orders) {
    if (!order.customer_id || !ids.has(order.customer_id) || !isActiveCustomerOrder(order))
      continue;
    const date = Date.parse(order.created_at);
    if (!Number.isFinite(date) || date > now) {
      uncertain.add(order.customer_id);
      continue;
    }
    const recorded = dates.get(order.customer_id) ?? [];
    recorded.push(date);
    dates.set(order.customer_id, recorded);
  }
  let cohortBuyers = 0;
  let cohortRepeatBuyers = 0;
  let buyers = 0;
  let repeatBuyers = 0;
  for (const id of ids) {
    const history = dates.get(id);
    if (!history?.length || uncertain.has(id)) continue;
    history.sort((a, b) => a - b);
    const age = (now - history[0]) / DAY_MS;
    const quietDays = (now - history[history.length - 1]) / DAY_MS;
    buyers++;
    if (history.length >= 2) repeatBuyers++;
    if (age >= CUSTOMER_REPURCHASE_DAYS && age <= COHORT_LOOKBACK_DAYS) {
      cohortBuyers++;
      if (history.length > 1 && history[1] - history[0] <= CUSTOMER_REPURCHASE_DAYS * DAY_MS)
        cohortRepeatBuyers++;
    }
    if (quietDays > CUSTOMER_REPURCHASE_DAYS) {
      if (stats.get(id)?.badge === "VIP") opportunities.inactiveVip.push(id);
      else if (history.length >= 2) opportunities.inactiveRepeat.push(id);
    } else if (history.length === 1) opportunities.firstTime.push(id);
  }
  for (const key of ["inactiveVip", "inactiveRepeat"] as const) {
    opportunities[key].sort(
      (a, b) => (stats.get(b)?.lifetimeSpend ?? 0) - (stats.get(a)?.lifetimeSpend ?? 0),
    );
  }
  opportunities.firstTime.sort((a, b) => (dates.get(b)?.[0] ?? 0) - (dates.get(a)?.[0] ?? 0));
  return {
    opportunities,
    buyers,
    repeatBuyers,
    cohortBuyers,
    cohortRepeatBuyers,
    secondPurchaseRate: cohortBuyers
      ? Math.round((cohortRepeatBuyers / cohortBuyers) * 1000) / 10
      : null,
  };
}

export function customerProfileMetrics(
  orders: readonly Omit<CustomerMetricOrder, "customer_id">[],
  customerId: string,
  currency: string,
  now = Date.now(),
) {
  const activeOrders = orders.filter(isActiveCustomerOrder);
  const crm = buildCustomerCrmStats(
    orders.map((order) => ({ ...order, customer_id: customerId })),
    now,
    currency,
  ).get(customerId);
  const totalSpent = crm?.lifetimeSpend ?? 0;
  const currencyOrderCount = activeOrders.filter(
    (order) =>
      (!order.currency || order.currency.trim().toUpperCase() === currency.trim().toUpperCase()) &&
      Number.isFinite(Date.parse(order.created_at)) &&
      Date.parse(order.created_at) <= now,
  ).length;
  return {
    crm,
    totalSpent,
    totalPaid: crm?.totalPaid ?? 0,
    pendingCollection: crm?.pendingAmount ?? 0,
    aov: currencyOrderCount > 0 ? totalSpent / currencyOrderCount : 0,
    lastOrderDate: crm?.lastOrderDate ?? null,
    hasExcludedOrders: activeOrders.length > currencyOrderCount,
  };
}
