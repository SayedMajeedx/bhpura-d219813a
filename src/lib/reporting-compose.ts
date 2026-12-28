/**
 * The Reports figures for one period, put together from what the database's report functions
 * answer: the overview, processed returns, cost of goods, payment fees and partner shops' sales.
 * The overview (one period) and the monthly statement (many, from `rpc_reporting_periods`) both
 * go through it, so a month on the statement is exactly that month on the overview.
 *
 * And the one reading of profit: net sales after returns, less the cost of goods after returns,
 * is gross profit; less running costs, payment fees and partner commissions, operating profit.
 *
 * Services the store sells outside an order count in its sales too: printing and delivering a
 * gift card (`rpc_reporting_gift_card_services`, migration 20261126100000), net of its VAT, on the
 * day it was paid. They have no cost of goods; their VAT joins what was collected.
 */

type Row = Record<string, unknown>;

const num = (value: unknown) => Number(value ?? 0) || 0;
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);

export type OverviewPieces = {
  overview: unknown;
  returns: unknown;
  cogs: unknown;
  fees: unknown;
  incubatorSummary: unknown;
  /** Gift card printing and delivery, by currency (absent before migration 20261126100000). */
  services?: unknown;
};

/** A period's figures, one row per currency the store sold in. */
export type ComposedOverviewRow = Row & {
  currency: string;
  paid_order_value: number;
  gross_merch_sales: number;
  discounts: number;
  net_merch_sales: number;
  net_merchandise_after_returns: number;
  net_revenue: number;
  refunded_total: number;
  refunded_merchandise: number;
  paid_order_count: number;
  shipping_collected: number;
  vat_collected: number;
  collected: number;
  owed_by_customers: number;
  known_cogs: number;
  known_cogs_after_returns: number;
  returned_cogs_reversal: number;
  missing_cost_item_count: number;
  missing_cost_exposure: number;
  manual_expenses: number;
  processing_fees: number;
  incubator_commissions: number;
  incubator_sales: number;
  incubator_receivables: number;
  incubator_collected: number;
  /** Printing and delivering gift cards: net of VAT, its VAT, and how many. */
  service_sales: number;
  service_vat: number;
  service_count: number;
  /** The store's own orders alone: gross (before discounts) and net (after discounts and returns). */
  store_gross_sales: number;
  store_net_sales: number;
  /** Pieces sold at partner shops in the period (each sale is one line, any quantity). */
  incubator_sale_count: number;
  expenses: number;
};

export function composeOverviewRows(pieces: OverviewPieces): ComposedOverviewRow[] {
  const baseRows = rows(pieces.overview).map((row) => ({ ...row }));
  const incubatorRows = rows(pieces.incubatorSummary);
  const refundRows = rows(pieces.returns);
  const cogsRows = rows(pieces.cogs);
  const serviceRows = rows(pieces.services);
  const feeRows = rows(pieces.fees);
  for (const extra of [incubatorRows, refundRows, cogsRows, serviceRows, feeRows]) {
    for (const row of extra) {
      if (!baseRows.some((base) => base.currency === row.currency)) {
        baseRows.push({ currency: row.currency });
      }
    }
  }
  const byCurrency = (list: Row[]) => new Map(list.map((row) => [row.currency, row]));
  const incubatorByCurrency = byCurrency(incubatorRows);
  const refundsByCurrency = byCurrency(refundRows);
  const cogsByCurrency = byCurrency(cogsRows);
  const servicesByCurrency = byCurrency(serviceRows);
  const feesByCurrency = new Map(feeRows.map((row) => [row.currency, num(row.processing_fees)]));

  return baseRows.map((row) => {
    const consignment = incubatorByCurrency.get(row.currency) ?? {};
    const refunds = refundsByCurrency.get(row.currency) ?? {};
    const orderCogs = cogsByCurrency.get(row.currency) ?? {};
    const processingFees = feesByCurrency.get(row.currency) ?? 0;
    const services = servicesByCurrency.get(row.currency) ?? {};
    const serviceSales = num(services.service_sales);
    const serviceGross = num(services.service_gross);
    const serviceVat = num(services.service_vat);
    const manualExpenses = num(row.expenses);
    const incubatorCommissions = num(consignment.commission_amount);
    const paidOrderValue = num(row.paid_order_value) + num(consignment.gross_amount) + serviceGross;
    const netMerchandise = num(row.net_merch_sales) + num(consignment.gross_amount) + serviceSales;
    const storeCogs = num(orderCogs.known_cogs ?? row.known_cogs);
    return {
      ...row,
      currency: String(row.currency ?? ""),
      paid_order_value: paidOrderValue,
      gross_merch_sales: num(row.gross_merch_sales) + num(consignment.gross_amount) + serviceSales,
      discounts: num(row.discounts),
      net_merch_sales: netMerchandise,
      refunded_total: num(refunds.refunded_total),
      refunded_merchandise: num(refunds.refunded_merchandise),
      net_revenue: paidOrderValue - num(refunds.revenue_deduction),
      net_merchandise_after_returns: netMerchandise - num(refunds.merchandise_deduction),
      paid_order_count: num(row.paid_order_count) + num(consignment.sale_count),
      shipping_collected: num(row.shipping_collected),
      vat_collected: num(row.vat_collected) + serviceVat,
      // What was paid on the period's sales: by customers on store orders, by partners on theirs.
      // What partners still owe is incubator_receivables; owed_by_customers is store orders only.
      collected: num(row.collected) + num(consignment.collected) + serviceGross,
      owed_by_customers: num(row.owed_by_customers),
      product_cogs: num(orderCogs.product_cogs),
      packaging_cogs: num(orderCogs.packaging_cogs),
      incubator_cogs: num(consignment.cogs),
      missing_product_link_count: num(orderCogs.missing_product_link_count),
      zero_packaging_item_count: num(orderCogs.zero_packaging_item_count),
      missing_cost_item_count: num(row.missing_cost_item_count),
      missing_cost_exposure: num(row.missing_cost_exposure),
      known_cogs: storeCogs + num(consignment.cogs),
      // Prior-period sales may be restocked this period: the signed reversal is real.
      known_cogs_after_returns:
        storeCogs + num(consignment.cogs) - num(refunds.returned_cogs_reversal),
      returned_cogs_reversal: num(refunds.returned_cogs_reversal),
      manual_expenses: manualExpenses,
      processing_fees: processingFees,
      incubator_commissions: incubatorCommissions,
      incubator_sales: num(consignment.gross_amount),
      incubator_receivables: num(consignment.receivables),
      incubator_collected: num(consignment.collected),
      service_sales: serviceSales,
      service_vat: serviceVat,
      service_count: num(services.service_count),
      store_gross_sales: num(row.gross_merch_sales),
      store_net_sales: num(row.net_merch_sales) - num(refunds.merchandise_deduction),
      incubator_sale_count: num(consignment.sale_count),
      expenses: manualExpenses + processingFees + incubatorCommissions,
    };
  });
}

/** The one reading of profit, for the overview and the statement alike. */
export function overviewProfit(row: Partial<ComposedOverviewRow> | null | undefined) {
  const netSales = num(row?.net_merchandise_after_returns ?? row?.net_merch_sales);
  const costOfGoods = num(row?.known_cogs_after_returns ?? row?.known_cogs);
  const grossProfit = netSales - costOfGoods;
  const operatingCosts = num(row?.expenses);
  const operatingProfit = grossProfit - operatingCosts;
  return {
    netSales,
    costOfGoods,
    grossProfit,
    grossMargin: netSales > 0 ? (grossProfit / netSales) * 100 : 0,
    operatingCosts,
    operatingProfit,
    operatingMargin: netSales > 0 ? (operatingProfit / netSales) * 100 : 0,
  };
}

/** Where a period's net sales came from. The three parts add up to `total`, to the fils. */
export type SalesBySource = {
  /** The store's own orders, after discounts and returns. */
  store: number;
  /** Sold at partner shops (their full price: the commission is a running cost). */
  partners: number;
  /** Services sold outside an order (printing and delivering gift cards), net of VAT. */
  services: number;
  /** Net sales: before VAT and delivery, after discounts and returns. */
  total: number;
};

/**
 * Net sales split by where they were made: the one reading every report and every Excel file
 * uses, so "total sales with the partner shops" is the same figure everywhere.
 */
export function salesBySource(row: Partial<ComposedOverviewRow> | null | undefined): SalesBySource {
  const partners = num(row?.incubator_sales);
  const services = num(row?.service_sales);
  const total = overviewProfit(row).netSales;
  // An older row (before the split was kept) has no store figure: it is what the others leave.
  const store =
    row?.store_net_sales === undefined ? total - partners - services : num(row.store_net_sales);
  return { store, partners, services, total };
}

/** Store orders only (the existing charged-order count), excluding partner sales and separate gift services. */
export function storeOrderCount(row: Partial<ComposedOverviewRow> | null | undefined): number {
  return Math.max(0, num(row?.paid_order_count) - num(row?.incubator_sale_count));
}

/** Same net merchandise basis on dashboard, overview and monthly statement. */
export function averageStoreOrder(row: Partial<ComposedOverviewRow> | null | undefined): number {
  const count = storeOrderCount(row);
  return count > 0 ? salesBySource(row).store / count : 0;
}
