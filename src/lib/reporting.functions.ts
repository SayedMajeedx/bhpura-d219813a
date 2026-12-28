import { supabase } from "@/integrations/supabase/client";
import { readAll } from "@/lib/data/read-all";
import { composeOverviewRows, type ComposedOverviewRow } from "@/lib/reporting-compose";

export type DateRange = {
  from: Date;
  to: Date;
};

export type ReportInterval = "day" | "week" | "month" | "year";

export async function fetchIncubatorReporting(
  range: DateRange,
  tz: string,
  brandSlug?: string,
  interval: ReportInterval = "day",
) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_incubator_sales", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_interval: interval,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  if (!data) throw new Error("Incomplete partner sales report");
  return data;
}

// Overview metrics
export async function fetchReportingOverview(
  range: DateRange,
  tz: string,
  includeHistorical: boolean = false,
  brandSlug?: string,
) {
  // The overview and its four companions are asked for at once: one round trip, not three in a
  // row (the overview, then returns, cost of goods and partner sales, then fees). With the
  // database in Tokyo each round is a third of a second or more, on the dashboard, Reports and
  // Expenses alike.
  const period = {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
  };
  const [overview, incubator, refunds, cogs, fees, services] = await Promise.all([
    supabase.rpc("rpc_reporting_overview", {
      ...period,
      p_tz: tz,
      p_include_historical: includeHistorical,
      p_brand_slug: brandSlug || undefined,
    }),
    fetchIncubatorReporting(range, tz, brandSlug),
    supabase.rpc("rpc_reporting_processed_returns", {
      ...period,
      p_tz: tz,
      p_brand_slug: brandSlug || undefined,
    }),
    supabase.rpc("rpc_reporting_order_cogs", {
      ...period,
      p_include_historical: includeHistorical,
      p_brand_slug: brandSlug || undefined,
    }),
    supabase.rpc("rpc_reporting_processing_fees", {
      ...period,
      p_include_historical: includeHistorical,
      p_brand_slug: brandSlug || undefined,
    }),
    supabase.rpc("rpc_reporting_gift_card_services", {
      ...period,
      p_brand_slug: brandSlug || undefined,
    }),
  ]);
  // Financial figures must not silently substitute zero for a failed required read.
  for (const result of [overview, refunds, cogs, fees, services]) {
    if (result.error) throw result.error;
    if (!Array.isArray(result.data)) throw new Error("Incomplete financial report");
  }
  if (!Array.isArray(incubator.summary)) throw new Error("Incomplete partner sales report");
  return composeOverviewRows({
    overview: overview.data,
    returns: refunds.data,
    cogs: cogs.data,
    fees: fees.data,
    incubatorSummary: incubator.summary,
    services: services.data,
  });
}

/**
 * The overview's figures for several periods in one request (`rpc_reporting_periods`, at most
 * 36), each put together by the overview's own rule: the monthly statement.
 */
export async function fetchReportingPeriods(
  ranges: DateRange[],
  tz: string,
  includeHistorical: boolean = false,
  brandSlug?: string,
): Promise<ComposedOverviewRow[][]> {
  const { data, error } = await supabase.rpc("rpc_reporting_periods", {
    p_periods: ranges.map((r) => ({ from: r.from.toISOString(), to: r.to.toISOString() })),
    p_tz: tz,
    p_include_historical: includeHistorical,
    p_brand_slug: brandSlug || undefined,
  });
  if (error) throw error;
  if (!Array.isArray(data) || data.length !== ranges.length)
    throw new Error("Incomplete financial periods");
  const periods = data as Array<Record<string, unknown>>;
  for (const [index, period] of periods.entries()) {
    if (
      !period ||
      Date.parse(String(period.from)) !== ranges[index].from.getTime() ||
      Date.parse(String(period.to)) !== ranges[index].to.getTime() ||
      !["overview", "returns", "cogs", "fees", "incubator_summary", "services"].every((key) =>
        Array.isArray(period[key]),
      )
    )
      throw new Error("Incomplete financial period");
  }
  return periods.map((period) =>
    composeOverviewRows({
      overview: period.overview,
      returns: period.returns,
      cogs: period.cogs,
      fees: period.fees,
      incubatorSummary: period.incubator_summary,
      services: period.services,
    }),
  );
}

/**
 * Gift cards for several periods (`rpc_reporting_gift_cards`, at most 36): sold, given, spent,
 * written off and held at each period's end, from the cards' own ledger, and what active cards
 * hold now. Read by `readGiftCardReport`.
 */
export async function fetchReportingGiftCards(
  ranges: DateRange[],
  brandSlug?: string,
): Promise<unknown> {
  const { data, error } = await supabase.rpc("rpc_reporting_gift_cards", {
    p_periods: ranges.map((r) => ({ from: r.from.toISOString(), to: r.to.toISOString() })),
    p_brand_slug: brandSlug || undefined,
  });
  if (error) throw error;
  return data ?? null;
}

/**
 * Margin by product for a period (`rpc_reporting_margins`): units, gross sales, discounts,
 * returns and cost of goods per product and currency, adding up to the statement's figures.
 */
export async function fetchReportingMargins(
  range: DateRange,
  includeHistorical: boolean = false,
  brandSlug?: string,
): Promise<unknown> {
  const { data, error } = await supabase.rpc("rpc_reporting_margins", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_include_historical: includeHistorical,
    p_brand_slug: brandSlug || undefined,
  });
  if (error) throw error;
  return data ?? [];
}

/**
 * What customers and partner shops owe the store today (`rpc_reporting_receivables`): each open
 * order with when it was handed over, and each partner's due and overdue. `today` is the
 * reader's own calendar day (`YYYY-MM-DD`).
 */
export async function fetchReportingReceivables(
  today: string,
  tz: string,
  brandSlug?: string,
): Promise<unknown> {
  const { data, error } = await supabase.rpc("rpc_reporting_receivables", {
    p_today: today,
    p_tz: tz,
    p_brand_slug: brandSlug || undefined,
  });
  if (error) throw error;
  return data ?? {};
}

/**
 * The month's detail for the accountant's month pack (`rpc_reporting_month_pack`): sales,
 * partner shops' sales and payments, returns, expenses, supplier payments and what is owed to
 * suppliers, and stock at cost today.
 */
export async function fetchReportingMonthPack(
  range: DateRange,
  tz: string,
  brandSlug?: string,
): Promise<unknown> {
  const { data, error } = await supabase.rpc("rpc_reporting_month_pack", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_brand_slug: brandSlug || undefined,
  });
  if (error) throw error;
  return data ?? {};
}

// Sales metrics
export async function fetchReportingSales(
  range: DateRange,
  interval: ReportInterval,
  tz: string,
  includeHistorical: boolean = false,
  brandSlug?: string,
) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_sales", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_interval: interval,
    p_tz: tz,
    p_include_historical: includeHistorical,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  const incubator = await fetchIncubatorReporting(range, tz, brandSlug, interval);
  const result = data || { timeseries: [], payment: [], fulfillment: [] };
  const series = [...(result.timeseries || [])];
  for (const row of incubator.timeseries || []) {
    const existing = series.find(
      (item: any) =>
        item.currency === row.currency &&
        new Date(item.time_bucket).getTime() === new Date(row.time_bucket).getTime(),
    );
    if (existing) {
      existing.pov = Number(existing.pov || 0) + Number(row.gross_amount || 0);
      existing.net_merch = Number(existing.net_merch || 0) + Number(row.gross_amount || 0);
      existing.paid_order_count =
        Number(existing.paid_order_count || 0) + Number(row.sale_count || 0);
      existing.collected = Number(existing.collected || 0) + Number(row.paid_amount || 0);
      // The partner shops' part of the bucket, so a chart can draw it apart from the store's.
      existing.partner = Number(existing.partner || 0) + Number(row.gross_amount || 0);
    } else {
      series.push({
        time_bucket: row.time_bucket,
        currency: row.currency,
        pov: row.gross_amount,
        net_merch: row.gross_amount,
        paid_order_count: row.sale_count,
        collected: row.paid_amount,
        partner: row.gross_amount,
      });
    }
  }
  const summary = incubator.summary || [];
  return {
    ...result,
    timeseries: series,
    payment: [
      ...(result.payment || []),
      ...summary.map((row: any) => ({
        payment_method: "incubator_receivable",
        currency: row.currency,
        order_count: row.sale_count,
        pov: row.gross_amount,
      })),
    ],
    fulfillment: [
      ...(result.fulfillment || []),
      ...summary.map((row: any) => ({
        fulfillment_method: "incubator",
        currency: row.currency,
        order_count: row.sale_count,
        pov: row.gross_amount,
      })),
    ],
  };
}

// Products & Inventory metrics
export async function fetchReportingProducts(
  range: DateRange,
  tz: string,
  includeHistorical: boolean = false,
  limit: number = 50,
  offset: number = 0,
  sortBy: string = "units_sold_desc",
  brandSlug?: string,
) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_products_inventory", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_include_historical: includeHistorical,
    p_limit: limit,
    p_offset: offset,
    p_sort_by: sortBy,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  const incubator = await fetchIncubatorReporting(range, tz, brandSlug);
  const rows = [...(data || [])];
  for (const sale of incubator.products || []) {
    const existing = rows.find(
      (row: any) => row.variant_id === sale.variant_id && row.currency === sale.currency,
    );
    if (existing) {
      existing.units_sold = Number(existing.units_sold || 0) + Number(sale.units_sold || 0);
      existing.net_merch_sales =
        Number(existing.net_merch_sales || 0) + Number(sale.net_merch_sales || 0);
      existing.known_cogs = Number(existing.known_cogs || 0) + Number(sale.known_cogs || 0);
    } else {
      // A size sold only through partners: its stock is read by the screen's availability rule.
      rows.push({ ...sale, is_missing_cost: false });
    }
  }
  return rows.sort((a: any, b: any) =>
    sortBy === "net_merch_desc"
      ? Number(b.net_merch_sales || 0) - Number(a.net_merch_sales || 0)
      : Number(b.units_sold || 0) - Number(a.units_sold || 0),
  );
}

/**
 * Every size sold in the period (`rpc_reporting_products_inventory`, which answers at most 200
 * rows at a time), read page by page to its end: the export's products. Store orders only; the
 * partner shops' are `fetchIncubatorReporting`'s products.
 */
export async function fetchReportingProductsAll(range: DateRange, tz: string, brandSlug?: string) {
  const page = 200;
  const rows: Array<Record<string, unknown>> = [];
  for (let offset = 0; offset < page * 100; offset += page) {
    const { data, error } = await (supabase as any).rpc("rpc_reporting_products_inventory", {
      p_start_date: range.from.toISOString(),
      p_end_date: range.to.toISOString(),
      p_tz: tz,
      p_include_historical: false,
      p_limit: page,
      p_offset: offset,
      p_sort_by: "net_merch_desc",
      p_brand_slug: brandSlug || null,
    });
    if (error) throw error;
    const got = Array.isArray(data) ? data : [];
    rows.push(...got);
    if (got.length < page) break;
  }
  return rows;
}

// Customers metrics
export async function fetchReportingCustomers(
  range: DateRange,
  tz: string,
  includeHistorical: boolean = false,
  limit: number = 50,
  offset: number = 0,
  brandSlug?: string,
) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_customers", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_include_historical: includeHistorical,
    p_limit: limit,
    p_offset: offset,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  return data;
}

// Expenses metrics
export async function fetchReportingExpenses(range: DateRange, tz: string, brandSlug?: string) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_expenses", {
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  return data;
}

// Export function
export async function exportReportData(
  reportType: "sales" | "products" | "customers",
  range: DateRange,
  tz: string,
  brandSlug?: string,
) {
  const { data, error } = await (supabase as any).rpc("rpc_reporting_export", {
    p_report_type: reportType,
    p_start_date: range.from.toISOString(),
    p_end_date: range.to.toISOString(),
    p_tz: tz,
    p_brand_slug: brandSlug || null,
  });
  if (error) throw error;
  return data;
}

// Catalog Inquiries Reporting
export type CatalogInquirySummary = {
  totalInquiries: number;
  totalViews: number;
  totalClicks: number;
  inquiryRate: number;
  productInquiries: Array<{
    productId: string;
    productName: string;
    inquiries: number;
    views: number;
    clicks: number;
  }>;
};

export async function fetchCatalogInquiriesReporting(
  brandId: string,
  startDate?: string,
  endDate?: string,
): Promise<CatalogInquirySummary> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 29);
  const start = startDate || thirtyDaysAgo.toISOString().slice(0, 10);

  // One row per product per day: thirty days of forty products is already past the API's limit.
  const data = await readAll<unknown>((from, to) => {
    let query = (supabase as any)
      .from("product_engagement_daily")
      .select("product_id, inquiry_count, view_count, click_count, event_date, products(name)", {
        count: "exact",
      })
      .eq("brand_id", brandId)
      .gte("event_date", start);
    if (endDate) query = query.lte("event_date", endDate);
    return query.order("event_date").order("product_id").range(from, to);
  });

  const rows = data as Array<{
    product_id: string;
    inquiry_count: number | null;
    view_count: number | null;
    click_count: number | null;
    products?: { name: string } | null;
  }>;

  let totalInquiries = 0;
  let totalViews = 0;
  let totalClicks = 0;
  const productMap = new Map<
    string,
    {
      productId: string;
      productName: string;
      inquiries: number;
      views: number;
      clicks: number;
    }
  >();

  for (const row of rows) {
    const inq = Number(row.inquiry_count || 0);
    // An inquiry implies a product view; ensure views are never less than inquiries
    const views = Math.max(Number(row.view_count || 0), inq);
    const clicks = Number(row.click_count || 0);

    totalInquiries += inq;
    totalViews += views;
    totalClicks += clicks;

    const existing = productMap.get(row.product_id) || {
      productId: row.product_id,
      productName: row.products?.name || "",
      inquiries: 0,
      views: 0,
      clicks: 0,
    };
    existing.inquiries += inq;
    existing.views += views;
    existing.clicks += clicks;
    if (!existing.productName && row.products?.name) {
      existing.productName = row.products.name;
    }
    productMap.set(row.product_id, existing);
  }

  const productInquiries = Array.from(productMap.values()).sort(
    (a, b) => b.inquiries - a.inquiries || b.views - a.views,
  );

  const effectiveViews = Math.max(totalViews, totalInquiries);
  const inquiryRate =
    effectiveViews > 0 ? Math.min(100, (totalInquiries / effectiveViews) * 100) : 0;

  return {
    totalInquiries,
    totalViews,
    totalClicks,
    inquiryRate,
    productInquiries,
  };
}
