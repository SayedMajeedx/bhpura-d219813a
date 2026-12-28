import type { operationalIntelligence } from "@/features/orders/lib/operational-intelligence";
import type { stockIntelligence } from "@/features/inventory/lib/stock-intelligence";
import type { customerIntelligence } from "@/features/customers/lib/customer-intelligence";
import type { ComposedOverviewRow } from "@/lib/reporting-compose";
import { overviewProfit } from "@/lib/reporting-compose";

export type PriorityKind =
  | "deliveryIssues"
  | "missed"
  | "returns"
  | "appointments"
  | "waiting"
  | "stockRisk"
  | "prepare"
  | "workshop"
  | "handover"
  | "costGaps"
  | "recordedLoss"
  | "slowStock"
  | "inactiveVip"
  | "inactiveRepeat"
  | "firstTime"
  | "lowStock";
export type PriorityAction = {
  kind: PriorityKind;
  count?: number;
  amount?: number;
  missingCostPieces?: number;
  urgent?: boolean;
};

/** Fixed, transparent order of work: customer commitments and exceptions, immediate stock/operations,
 * financial integrity, capital exposure and retention. No weights or speculative AI scores.
 * Every input is a completed authorized read; undefined means not assessed.
 */
export function priorityRecommendations({
  operations,
  stock,
  customers,
  finance,
  returns,
  appointments,
  lowStock,
}: {
  operations?: ReturnType<typeof operationalIntelligence>;
  stock?: ReturnType<typeof stockIntelligence>;
  customers?: ReturnType<typeof customerIntelligence>;
  finance?: ComposedOverviewRow;
  returns?: number;
  appointments?: number;
  lowStock?: number;
}): PriorityAction[] {
  const result: PriorityAction[] = [];
  const count = (kind: PriorityKind, n: number | undefined, urgent = false) => {
    if (n !== undefined && Number.isFinite(n) && n > 0) result.push({ kind, count: n, urgent });
  };
  count("deliveryIssues", operations?.groups.deliveryIssues.length, true);
  count("missed", operations?.groups.missed.length, true);
  count("returns", returns, true);
  count("appointments", appointments, true);
  count("waiting", operations?.groups.waiting.length, true);
  count("stockRisk", stock?.risk.length, true);
  // Do not repeat the ordinary preparation queue if an aging queue already requires attention.
  if (!operations?.groups.waiting.length) count("prepare", operations?.groups.preparation.length);
  count("workshop", operations?.groups.workshop.length);
  count("handover", operations?.groups.handover.length);
  count("costGaps", finance?.missing_cost_item_count);
  if (finance) {
    const profit = overviewProfit(finance).operatingProfit;
    if (Number.isFinite(profit) && profit < 0)
      result.push({ kind: "recordedLoss", amount: Math.abs(profit) });
  }
  if (!stock?.risk.length) count("lowStock", lowStock);
  if (stock && stock.slowPieces > 0) {
    result.push({
      kind: "slowStock",
      count: stock.slowPieces,
      ...(stock.slowPiecesWithoutCost !== null && stock.slowPiecesWithoutCost > 0
        ? { missingCostPieces: stock.slowPiecesWithoutCost }
        : {}),
      ...(stock.slowKnownCost !== null && stock.slowPiecesWithoutCost !== stock.slowPieces
        ? { amount: stock.slowKnownCost }
        : {}),
    });
  }
  count("inactiveVip", customers?.opportunities.inactiveVip.length);
  count("inactiveRepeat", customers?.opportunities.inactiveRepeat.length);
  count("firstTime", customers?.opportunities.firstTime.length);
  return result;
}
