import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { countOf } from "@/lib/arabic-count";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { readSchedule } from "@/lib/delivery-schedule";
import { customersQueries } from "@/lib/data/customers";
import { ordersQueries } from "@/lib/data/orders";
import { buildCustomerCrmStats } from "@/lib/commerce-metrics";
import { stockIntelligence } from "@/features/inventory/lib/stock-intelligence";
import { operationalIntelligence } from "@/features/orders/lib/operational-intelligence";
import { customerIntelligence } from "@/features/customers/lib/customer-intelligence";
import { revenueOrders } from "../lib/dashboard-metrics";
import { priorityRecommendations, type PriorityKind } from "../lib/priority-recommendations";
import type { DashboardData } from "../hooks/use-dashboard-data";
import type { DashboardPeriod } from "../lib/dashboard-period";

type Query = { isSuccess: boolean; isError: boolean; isPaused?: boolean; data?: unknown };
type State = "ready" | "loading" | "failed";
/** As `combinedLoadState`: a refresh that failed never takes away what was already read. */
const status = (...queries: Query[]): State => {
  const waiting = queries.filter((q) => !q.isSuccess && q.data === undefined);
  if (!waiting.length) return "ready";
  return waiting.some((q) => q.isError || q.isPaused) ? "failed" : "loading";
};

export function DashboardPriorities({
  data,
  brandId,
  slug,
  lang,
  days,
  canViewFinancials,
  mayOrders,
  mayInventory,
  mayCustomers,
  productionStages,
  lowStock,
  appointments,
  isCatalog,
}: {
  data: Pick<
    DashboardData,
    | "businessSettings"
    | "ordersQ"
    | "productsQ"
    | "variantsQ"
    | "pendingReturnsQ"
    | "reportingOverviewQ"
    | "accountingRow"
    | "currency"
  >;
  brandId: string;
  slug: string;
  lang: "ar" | "en";
  days: DashboardPeriod;
  canViewFinancials: boolean;
  mayOrders: boolean;
  mayInventory: boolean;
  mayCustomers: boolean;
  productionStages: boolean;
  lowStock: number;
  appointments: number;
  isCatalog: boolean;
}) {
  const ar = lang === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [loadCustomers, setLoadCustomers] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // No all-history read on dashboard visits. Load the same CRM inputs on explicit request.
  const customerList = useQuery({
    ...customersQueries.audience(brandId),
    enabled: mayCustomers && loadCustomers && Boolean(brandId),
  });
  const customerOrders = useQuery({
    ...ordersQueries.customerMetrics(brandId),
    enabled: mayCustomers && loadCustomers && Boolean(brandId),
  });
  const {
    businessSettings,
    ordersQ,
    productsQ,
    variantsQ,
    pendingReturnsQ,
    reportingOverviewQ,
    accountingRow,
    currency,
  } = data;
  const opState = mayOrders ? status(ordersQ) : null;
  const scheduleState = mayOrders || mayInventory ? status(businessSettings) : null;
  const returnState = mayOrders ? status(pendingReturnsQ) : null;
  const stockState = mayInventory ? status(ordersQ, productsQ, variantsQ) : null;
  const financeState =
    canViewFinancials && !isCatalog ? status(reportingOverviewQ, businessSettings) : null;
  const customerState =
    mayCustomers && loadCustomers ? status(customerList, customerOrders, businessSettings) : null;
  const timezone = businessSettings.isSuccess
    ? readSchedule(businessSettings.data?.delivery_schedule).timezone
    : null;
  const operations = useMemo(
    () =>
      opState === "ready"
        ? operationalIntelligence(ordersQ.data ?? [], { productionStages, timezone })
        : undefined,
    [opState, ordersQ.data, productionStages, timezone],
  );
  const stock = useMemo(
    () =>
      stockState === "ready"
        ? stockIntelligence({
            products: productsQ.data ?? [],
            variants: variantsQ.data ?? [],
            orders: revenueOrders(ordersQ.data ?? []),
            canViewCosts: canViewFinancials && businessSettings.isSuccess,
          })
        : undefined,
    [
      stockState,
      productsQ.data,
      variantsQ.data,
      ordersQ.data,
      canViewFinancials,
      businessSettings.isSuccess,
    ],
  );
  const customers = useMemo(() => {
    if (customerState !== "ready") return undefined;
    const orders = customerOrders.data ?? [];
    const now = Date.now();
    const stats = buildCustomerCrmStats(orders, now, currency);
    return customerIntelligence(
      (customerList.data ?? []).map((c) => c.id),
      stats,
      orders,
      now,
    );
  }, [customerState, customerOrders.data, customerList.data, currency]);
  const actions = priorityRecommendations({
    operations,
    stock,
    customers,
    finance: financeState === "ready" ? accountingRow : undefined,
    returns: returnState === "ready" ? pendingReturnsQ.data : undefined,
    appointments: opState === "ready" ? appointments : undefined,
    lowStock: stockState === "ready" && businessSettings.isSuccess ? lowStock : undefined,
  });
  const sources = [
    [t("orders", "الطلبات"), opState],
    [t("store settings", "إعدادات المتجر"), scheduleState],
    [t("returns", "المرتجعات"), returnState],
    [t("inventory", "المخزون"), stockState],
    [t("finances", "المالية"), financeState],
    [t("customers", "العملاء"), customerState],
  ] as const;
  const failed = sources.filter((s) => s[1] === "failed").map((s) => s[0]);
  const loading = sources.filter((s) => s[1] === "loading").map((s) => s[0]);
  const number = (n: number) => n.toLocaleString(ar ? "ar-u-nu-latn" : "en");
  const words: Record<PriorityKind, [string, string]> = {
    deliveryIssues: [
      t("Resolve delivery failures", "راجع مشكلات التوصيل"),
      t(
        "Recorded failed deliveries still need a decision.",
        "محاولات توصيل متعثرة مسجلة تحتاج قرارًا.",
      ),
    ],
    missed: [
      t("Review missed requested windows", "راجع المواعيد المطلوبة الفائتة"),
      t(
        "Delivery or pickup orders past the customer’s requested time.",
        "طلبات توصيل أو استلام تجاوزت الموعد المطلوب.",
      ),
    ],
    returns: [
      t("Inspect pending returns", "راجع المرتجعات المعلقة"),
      t("Return requests waiting for review.", "طلبات إرجاع تنتظر المراجعة."),
    ],
    appointments: [
      t("Complete due appointments", "راجع المواعيد المستحقة"),
      t("Appointments whose time has come.", "مواعيد حان وقتها."),
    ],
    waiting: [
      t("Review aging orders", "راجع الطلبات المتأخرة"),
      t(
        "Work waiting at least two days; not a promised deadline.",
        "مهام تنتظر يومين على الأقل؛ ليست موعد تسليم مضمونًا.",
      ),
    ],
    stockRisk: [
      t("Check replenishment", "راجع إعادة التزويد"),
      t(
        "Options with 21 days or less of store-shelf coverage at recorded demand.",
        "خيارات بمخزون المتجر يكفي 21 يومًا أو أقل حسب الطلب المسجل.",
      ),
    ],
    prepare: [
      t("Prepare open orders", "جهز الطلبات المفتوحة"),
      t("Orders ready for preparation.", "طلبات جاهزة للتجهيز."),
    ],
    workshop: [
      t("Review workshop workload", "راجع عبء الورشة"),
      t(
        "Confirmed orders awaiting or currently with the workshop.",
        "طلبات مؤكدة تنتظر الورشة أو موجودة لديها.",
      ),
    ],
    handover: [
      t("Review handover queue", "راجع مهام التسليم"),
      t(
        "Orders assigned, on the way, or ready for pickup.",
        "طلبات مسندة أو في الطريق أو جاهزة للاستلام.",
      ),
    ],
    costGaps: [
      t("Correct missing product costs", "استكمل التكاليف الناقصة"),
      t(
        "Sold items missing recorded costs can overstate profit for the selected period.",
        "التكاليف غير المسجلة قد ترفع الربح الظاهر للفترة المحددة.",
      ),
    ],
    recordedLoss: [
      t("Review recorded operating loss", "راجع الخسارة التشغيلية المسجلة"),
      t(
        "Recorded costs exceed net sales for the selected period.",
        "التكاليف المسجلة تتجاوز صافي المبيعات للفترة المحددة.",
      ),
    ],
    slowStock: [
      t("Review slow-moving stock", "راجع المخزون بطيء الحركة"),
      t(
        "Pieces with no recent store sales or at least 90 days of estimated coverage.",
        "قطع دون مبيعات متجر حديثة أو بتغطية تقديرية 90 يومًا على الأقل.",
      ),
    ],
    inactiveVip: [
      t("Review inactive VIP customers", "راجع كبار العملاء غير النشطين"),
      t("No confirmed order in more than 60 days.", "لا طلب مؤكد منذ أكثر من 60 يومًا."),
    ],
    inactiveRepeat: [
      t("Review inactive repeat buyers", "راجع العملاء المتكررين غير النشطين"),
      t(
        "Returning customers without a confirmed order in 60+ days.",
        "عملاء متكررون دون طلب مؤكد لأكثر من 60 يومًا.",
      ),
    ],
    firstTime: [
      t("Review recent first-time buyers", "راجع العملاء الجدد"),
      t(
        "One recent confirmed order; review their experience.",
        "طلب مؤكد حديث واحد؛ راجع تجربتهم.",
      ),
    ],
    lowStock: [
      t("Review low-stock products", "راجع المنتجات منخفضة المخزون"),
      t(
        "Products below the store’s existing stock-health rule.",
        "منتجات دون مستوى صحة المخزون الحالي للمتجر.",
      ),
    ],
  };
  function destination(kind: PriorityKind, content: React.ReactNode) {
    const className =
      "flex min-h-12 items-center justify-between gap-2 px-3 py-2 hover:bg-muted/40";
    if (kind === "appointments")
      return (
        <Link
          to="/admin/b/$slug/orders"
          params={{ slug }}
          search={{ tab: "action_required" }}
          className={className}
        >
          {content}
        </Link>
      );
    if (
      kind === "deliveryIssues" ||
      kind === "missed" ||
      kind === "waiting" ||
      kind === "prepare" ||
      kind === "workshop" ||
      kind === "handover"
    )
      return (
        <Link
          to="/admin/b/$slug/orders"
          params={{ slug }}
          search={{ insight: kind === "prepare" ? "preparation" : kind }}
          className={className}
        >
          {content}
        </Link>
      );
    if (kind === "returns")
      return (
        <Link
          to="/admin/b/$slug/returns"
          params={{ slug }}
          search={{ status: "requested" }}
          className={className}
        >
          {content}
        </Link>
      );
    if (kind === "stockRisk" || kind === "slowStock")
      return (
        <Link
          to="/admin/b/$slug/inventory"
          params={{ slug }}
          search={{ insight: kind === "stockRisk" ? "risk" : "slow" }}
          className={className}
        >
          {content}
        </Link>
      );
    if (kind === "lowStock")
      return (
        <Link
          to="/admin/b/$slug/inventory"
          params={{ slug }}
          search={{ scope: "low", filter: "low" }}
          className={className}
        >
          {content}
        </Link>
      );
    if (kind === "inactiveVip" || kind === "inactiveRepeat" || kind === "firstTime")
      return (
        <Link
          to="/admin/b/$slug/customers"
          params={{ slug }}
          search={{ insight: kind }}
          className={className}
        >
          {content}
        </Link>
      );
    return (
      <Link to="/admin/b/$slug/reports" params={{ slug }} search={{ days }} className={className}>
        {content}
      </Link>
    );
  }
  if (!sources.some((s) => s[1] !== null) && !mayCustomers) return null;
  return (
    <section
      aria-label={t("Priorities", "الأولويات")}
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-3 py-2.5">
        <h2 className="text-sm font-semibold">{t("Priorities", "الأولويات")}</h2>
        <span className="text-xs text-muted-foreground">
          {t("Based on recorded data", "حسب البيانات المسجلة")}
        </span>
      </div>
      {actions.length > 0 ? (
        <ul className="divide-y divide-border-subtle">
          {actions.slice(0, showAll ? actions.length : 5).map((action) => (
            <li key={action.kind}>
              {destination(
                action.kind,
                <>
                  <div className="min-w-0">
                    <p
                      className={
                        action.urgent
                          ? "text-sm font-semibold text-foreground"
                          : "text-sm font-medium"
                      }
                    >
                      {words[action.kind][0]}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {words[action.kind][1]}{" "}
                      {canViewFinancials && action.missingCostPieces !== undefined && (
                        <span>
                          {t("Without a cost:", "دون تكلفة مسجلة:")}{" "}
                          {countOf(action.missingCostPieces, "piece", lang)}.
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <div className="text-end">
                      {action.count !== undefined && (
                        <p
                          className={
                            action.urgent
                              ? "text-sm font-bold tabular-nums text-destructive"
                              : "text-sm font-semibold tabular-nums"
                          }
                        >
                          {number(action.count)}
                        </p>
                      )}
                      {action.amount !== undefined && canViewFinancials && (
                        <p className="text-xs font-semibold tabular-nums">
                          {formatMoney(action.amount, currency, lang)}
                          {action.kind === "slowStock" && (
                            <span className="block font-normal text-muted-foreground">
                              {t("Known cost", "التكلفة المسجلة")}
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                    <ChevronRight
                      className="h-4 w-4 text-muted-foreground rtl:rotate-180"
                      aria-hidden="true"
                    />
                  </div>
                </>,
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3 py-3 text-sm text-muted-foreground">
          {failed.length || loading.length
            ? t("Some checks are still incomplete.", "بعض الفحوصات غير مكتملة.")
            : t(
                "No priority items found in completed checks.",
                "لا توجد أولويات في الفحوصات المكتملة.",
              )}
        </p>
      )}
      {actions.length > 5 && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full rounded-none"
          aria-expanded={showAll}
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? t("Show fewer", "عرض أقل")
            : t(`Show all ${actions.length} actions`, `عرض كل المهام (${actions.length})`)}
        </Button>
      )}
      {(failed.length > 0 || loading.length > 0 || mayCustomers) && (
        <div className="space-y-2 border-t border-border-subtle px-3 py-2">
          {failed.length > 0 && (
            <div
              role="alert"
              className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
            >
              {t("Unavailable:", "غير متاح:")} {failed.join(" · ")}{" "}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const reads = [
                    businessSettings,
                    ...(mayOrders || mayInventory ? [ordersQ] : []),
                    ...(mayOrders ? [pendingReturnsQ] : []),
                    ...(mayInventory ? [productsQ, variantsQ] : []),
                    ...(financeState ? [reportingOverviewQ] : []),
                    ...(customerState ? [customerList, customerOrders] : []),
                  ];
                  void Promise.allSettled(
                    reads.filter((q) => q.isError || q.isPaused).map((q) => q.refetch()),
                  );
                }}
              >
                {t("Retry", "إعادة المحاولة")}
              </Button>
            </div>
          )}
          {loading.length > 0 && (
            <p role="status" className="text-xs text-muted-foreground">
              {t("Checking:", "جارٍ التحقق:")} {loading.join(" · ")}
            </p>
          )}
          {mayCustomers && !loadCustomers && (
            <Button size="sm" variant="outline" onClick={() => setLoadCustomers(true)}>
              {t("Check customer retention", "تحقق من الاحتفاظ بالعملاء")}
            </Button>
          )}
          {customerState === "ready" && (
            <p className="text-xs text-muted-foreground">
              {t("60-day second-purchase rate:", "نسبة الشراء الثاني خلال 60 يومًا:")}{" "}
              {customers?.secondPurchaseRate == null ? "—" : `${customers.secondPurchaseRate}%`} ·{" "}
              {t("Mature cohorts from the last 180 days", "مجموعات مكتملة من آخر 180 يومًا")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
