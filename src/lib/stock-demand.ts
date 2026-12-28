/** Store-order demand is observed over a fixed rolling window, not a forecast guarantee. */
export const STOCK_DEMAND_DAYS = 45;
export const STOCK_RISK_DAYS = 21;
const DAY_MS = 86_400_000;

/** Unknown/future creation dates cannot establish that a size has a full history. */
export function stockHistoryAge(createdAt: string | null | undefined, now: Date) {
  const age = (now.getTime() - Date.parse(createdAt ?? "")) / DAY_MS;
  return Number.isFinite(age) && age >= 0 ? age : null;
}

export function stockDemandRate(pieces: number, createdAt: string | null | undefined, now: Date) {
  const age = stockHistoryAge(createdAt, now);
  return (
    Math.max(0, Number.isFinite(pieces) ? pieces : 0) /
    Math.max(1, Math.min(STOCK_DEMAND_DAYS, Math.ceil(age ?? STOCK_DEMAND_DAYS)))
  );
}
