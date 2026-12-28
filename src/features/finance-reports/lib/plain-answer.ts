/**
 * Reports' one plain answer (the ease-of-use review of 2026-11-28): an owner who asks "did I make
 * money?" chose between Overview, Statement and Full report, and read a page of figures. The
 * overview now opens on four sentences, from the overview's own figures (`salesBySource`,
 * `overviewProfit`) so they never disagree with the lines under them: what was sold, what was
 * made after recorded costs, what customers and partner shops still owe, and what the store owes its
 * suppliers today.
 */

type Lang = "ar" | "en";

export type PlainAnswerFacts = {
  /** Net sales of the period (after discounts and returns, before VAT and delivery). */
  netSales: number;
  /** Operating profit: net sales less cost of goods, running costs, fees and commissions. */
  profit: number;
  /** Some sold pieces have no cost: the profit reads higher than it is. */
  costsMissing: boolean;
  /** Still owed by customers and partner shops on the period's sales. */
  owedToStore: number;
  /** Owed to suppliers today, or null where the store keeps no supplier orders. */
  owedToSuppliers: number | null;
};

export type PlainLine = { id: "sold" | "made" | "owed" | "owe"; text: string; tone?: "loss" };

export function plainAnswer(
  facts: PlainAnswerFacts,
  lang: Lang,
  money: (value: number) => string,
): PlainLine[] {
  const ar = lang === "ar";
  const lines: PlainLine[] = [];

  lines.push({
    id: "sold",
    text:
      facts.netSales > 0
        ? ar
          ? `بعت بـ ${money(facts.netSales)} صافي في هذه الفترة.`
          : `You sold ${money(facts.netSales)} net in this period.`
        : facts.netSales < 0
          ? ar
            ? `صافي المبيعات سالب بمقدار ${money(-facts.netSales)} بعد المرتجعات.`
            : `Net sales were negative by ${money(-facts.netSales)} after returns.`
          : ar
            ? "لم تبع شيئاً في هذه الفترة."
            : "You sold nothing in this period.",
  });

  if (facts.netSales > 0 || facts.profit !== 0) {
    const missing = facts.costsMissing
      ? ar
        ? " بعض القطع بلا تكلفة، فالربح الحقيقي أقل."
        : " Some pieces have no recorded cost, so profit may be overstated."
      : "";
    lines.push(
      facts.profit >= 0
        ? {
            id: "made",
            text: ar
              ? `ربحت ${money(facts.profit)} بعد التكاليف المسجلة.${missing}`
              : `You made ${money(facts.profit)} after recorded costs.${missing}`,
          }
        : {
            id: "made",
            tone: "loss",
            text: ar
              ? `خسرت ${money(-facts.profit)} بعد التكاليف المسجلة.${missing}`
              : `You lost ${money(-facts.profit)} after recorded costs.${missing}`,
          },
    );
  }

  if (facts.owedToStore > 0) {
    lines.push({
      id: "owed",
      text: ar
        ? `باقي لك ${money(facts.owedToStore)} على العملاء والمحلات الشريكة.`
        : `Customers and partner shops still owe you ${money(facts.owedToStore)}.`,
    });
  }

  if (facts.owedToSuppliers !== null && facts.owedToSuppliers > 0) {
    lines.push({
      id: "owe",
      text: ar
        ? `عليك اليوم ${money(facts.owedToSuppliers)} للموردين.`
        : `Today you owe suppliers ${money(facts.owedToSuppliers)}.`,
    });
  }

  return lines;
}
