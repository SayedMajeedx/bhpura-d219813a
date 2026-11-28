import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessageSquareQuote } from "lucide-react";
import { supplierOrderQueries } from "@/lib/data/supplier-orders";
import { formatMoney } from "@/lib/format";
import { overviewProfit, salesBySource, type ComposedOverviewRow } from "@/lib/reporting-compose";
import { plainAnswer } from "@/features/finance-reports/lib/plain-answer";
import { supplierDashboardLine } from "@/features/supplier-orders/lib/payments";
import { localToday } from "@/features/supplier-orders/lib/order-state";
import { cn } from "@/lib/utils";

type Lang = "ar" | "en";
type Row = Partial<ComposedOverviewRow> & Record<string, unknown>;

const num = (value: unknown) => Number(value ?? 0) || 0;

/**
 * The answer at the top of Reports, in sentences: what was sold, what was made after every cost,
 * what is still owed to the store, and what it owes its suppliers today. The lines under it are
 * the same figures, so the two never disagree. Links lead to the statement, the margins and the
 * file for an accountant.
 */
export function PlainAnswer({
  data,
  brandId,
  slug,
  lang,
  currency,
  stock,
}: {
  data: Row;
  brandId: string;
  slug: string;
  lang: Lang;
  currency: string;
  /** A store that keeps stock has supplier orders (a services store does not). */
  stock: boolean;
}) {
  const ar = lang === "ar";
  const suppliersQ = useQuery({ ...supplierOrderQueries.list(brandId), enabled: stock });
  const supplierLine =
    stock && suppliersQ.data ? supplierDashboardLine(suppliersQ.data, localToday()) : null;
  const lines = plainAnswer(
    {
      netSales: salesBySource(data).total,
      profit: overviewProfit(data).operatingProfit,
      costsMissing: num(data.missing_cost_item_count) > 0,
      owedToStore: num(data.owed_by_customers) + num(data.incubator_receivables),
      owedToSuppliers: stock ? (supplierLine?.owed ?? 0) : null,
    },
    lang,
    (value) => formatMoney(value, currency, lang),
  );

  const links = [
    { to: "/admin/b/$slug/reports/statement", label: ar ? "الكشف الشهري" : "Monthly statement" },
    { to: "/admin/b/$slug/reports/margins", label: ar ? "الأرباح لكل منتج" : "Profit by product" },
    {
      to: "/admin/b/$slug/reports/export",
      label: ar ? "ملف للمحاسب" : "A file for your accountant",
    },
  ] as const;

  return (
    <section
      aria-label={ar ? "الخلاصة" : "In short"}
      className="rounded-2xl border border-primary/20 bg-card p-4 shadow-xs sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MessageSquareQuote className="h-4.5 w-4.5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {ar ? "الخلاصة" : "In short"}
          </h2>
          {lines.map((line) => (
            <p
              key={line.id}
              className={cn(
                "break-words text-base font-medium text-foreground",
                line.tone === "loss" && "text-destructive",
              )}
            >
              {line.text}
            </p>
          ))}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 ps-12">
        {links.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            params={{ slug }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            {link.label}
            <ArrowRight className="h-3 w-3 rtl:rotate-180" aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
