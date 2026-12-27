import { DashboardReadSection } from "./DashboardReadSection";
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  PackageSearch,
  ReceiptText,
  Scissors,
  type LucideIcon,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Card } from "@/components/ui/card";
import { useBrand } from "@/lib/brand-context";
import { useI18n } from "@/lib/i18n";
import { useProfile } from "@/lib/profile-context";
import { useAddons } from "@/components/addons/AddonsProvider";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useOrderNumber } from "@/hooks/use-order-number";
import { countOf } from "@/lib/arabic-count";
import { getOrderCustomerName } from "@/lib/order-customer-snapshot";
import { lowStockLevel } from "@/lib/inventory-health";
import { shouldShowPrices } from "@/lib/storefront-mode";
import { stockCountLabel } from "@/features/stock-counts/lib/stock-count";
import { ReviewRequestQueue } from "@/components/dashboard/ReviewRequestQueue";
import { BookingsGlanceCard } from "@/features/bookings/components/BookingsGlanceCard";
import { OutreachDashboardLine } from "@/features/outreach/components/OutreachDashboardLine";
import { OrderWaitingBadge } from "@/features/orders/components/OrderWaitingBadge";
import { AttentionList } from "@/features/dashboard/components/AttentionList";
import { StockAlertsCard } from "@/features/dashboard/components/StockAlertsCard";
import { useStaffHomeData } from "@/features/dashboard/hooks/use-staff-home-data";
import { attentionLines } from "@/features/dashboard/lib/dashboard-today";
import {
  appointmentsToCompleteCount,
  inventoryIntelFor,
  ordersToPrepareCount,
  revenueOrders,
} from "@/features/dashboard/lib/dashboard-metrics";
import {
  attentionCountsFor,
  ordersForWorkshop,
  productsNeedingAttention,
  transfersToCheck,
  waitingOrders,
  workSections,
} from "@/features/dashboard/lib/home-mode";

/**
 * "Today's work": the home of a member of staff who does not see the store's finances (part B of
 * `docs/offers-overview-and-staff-homes-plan.md`). The same address as the owner's dashboard, with
 * the person's own work first and nothing else: what needs them, the orders waiting on the team,
 * transfers to check, pieces for the workshop, stock, clients to message, review requests and
 * bookings, each only for one who may do it and only while it holds something. No money figure,
 * no period, no Reports read.
 */
export function StaffHome() {
  const brand = useBrand();
  const brandId = brand.id;
  const slug = brand.slug;
  const { lang: rawLang } = useI18n();
  const lang = rawLang === "ar" ? "ar" : "en";
  const isAr = lang === "ar";
  const locale = isAr ? "ar-BH-u-nu-latn" : "en-US";
  const { hasPermission } = useProfile();
  const { isInstalled } = useAddons();
  const productionStages = isInstalled("made-to-order");
  const { profile: storeProfile } = useAdminStoreProfile(brandId);
  const modules = storeProfile.modules;
  const orderNo = useOrderNumber();

  const permissions = useMemo(
    () =>
      ["manage_orders", "manage_inventory", "manage_customers", "manage_settings"].filter((p) =>
        hasPermission(p),
      ),
    [hasPermission],
  );
  const sections = new Set(workSections(permissions, modules));
  const mayOrders = sections.has("waiting");
  const mayStock = sections.has("stock");

  const data = useStaffHomeData({ brandId, orders: mayOrders, stock: mayStock });
  const orders = useMemo(() => data.ordersQ.data ?? [], [data.ordersQ.data]);
  const now = useMemo(() => new Date(), []);

  const lowStockUnits = lowStockLevel(data.businessSettings.data?.low_stock_threshold);
  const catalogLoading = data.productsQ.isLoading || data.variantsQ.isLoading;
  const inventoryIntel = useMemo(
    () =>
      inventoryIntelFor({
        productRows: data.productsQ.data ?? [],
        variantRows: data.variantsQ.data ?? [],
        validRevenueOrders: revenueOrders(orders),
        lang,
        now,
        lowStockUnits,
      }),
    [data.productsQ.data, data.variantsQ.data, orders, lang, now, lowStockUnits],
  );

  const attention = attentionLines(
    attentionCountsFor(
      {
        prepare: ordersToPrepareCount(orders, productionStages),
        appointments: modules.bookings ? appointmentsToCompleteCount(orders) : 0,
        returns: data.pendingReturnsQ.data ?? 0,
        low_stock: mayStock && !catalogLoading ? inventoryIntel.lowStockCount : 0,
      },
      permissions,
    ),
  );
  const waiting = mayOrders ? waitingOrders(orders, { now, productionStages }) : [];
  const transfers = mayOrders ? transfersToCheck(orders) : 0;
  const pieces = sections.has("pieces") ? ordersForWorkshop(orders) : 0;
  const needingAttention = useMemo(
    () =>
      mayStock
        ? productsNeedingAttention({
            products: data.productsQ.data ?? [],
            variants: data.variantsQ.data ?? [],
            salesHistory: data.salesHistoryQ.data ?? [],
            lowStockUnits,
            pricesMatter: shouldShowPrices(data.businessSettings.data),
          })
        : 0,
    [
      mayStock,
      data.productsQ.data,
      data.variantsQ.data,
      data.salesHistoryQ.data,
      lowStockUnits,
      data.businessSettings.data,
    ],
  );
  const counting = (data.stockCountsQ.data ?? []).find((count) => count.status === "counting");

  const loading = data.ordersQ.isLoading;
  const stockShown =
    mayStock &&
    (inventoryIntel.lowStockVariants.length > 0 ||
      inventoryIntel.availableWithoutImages.length > 0 ||
      needingAttention > 0 ||
      Boolean(counting));
  const nothing =
    !loading &&
    attention.length === 0 &&
    waiting.length === 0 &&
    transfers === 0 &&
    pieces === 0 &&
    !stockShown;
  const workQueries = [
    data.businessSettings,
    ...(mayOrders || mayStock ? [data.ordersQ] : []),
    ...(mayOrders ? [data.pendingReturnsQ] : []),
    ...(mayStock ? [data.productsQ, data.variantsQ, data.salesHistoryQ, data.stockCountsQ] : []),
  ];
  const brandName = (isAr ? brand.name_ar : brand.name_en) || brand.name_en || brand.slug;

  return (
    <div className="mx-auto max-w-[1100px] space-y-3.5 p-1 sm:p-2">
      <AdminPageHeader
        icon={ClipboardList}
        title={isAr ? "عمل اليوم" : "Today's work"}
        description={isAr ? "ما يحتاجك الآن" : "What needs you now"}
      />

      <DashboardReadSection
        queries={workQueries}
        isAr={isAr}
        title={isAr ? "تعذر تحميل مهام اليوم" : "Could not load today’s work"}
      >
        {nothing ? (
          <CalmLine isAr={isAr} slug={slug} sections={sections} />
        ) : (
          sections.has("attention") &&
          (attention.length > 0 || loading || (mayStock && catalogLoading)) && (
            // The orders waiting are their own card below: the list's own rows carry money.
            <AttentionList
              lines={attention}
              orders={[]}
              loading={loading || (mayStock && catalogLoading)}
              isAr={isAr}
              slug={slug}
              locale={locale}
            />
          )
        )}

        {waiting.length > 0 && (
          <Card
            role="region"
            aria-labelledby="staff-home-waiting"
            className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xs"
          >
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle px-4 py-2.5">
              <h2 id="staff-home-waiting" className="text-sm font-semibold">
                {isAr ? "طلبات تنتظر الفريق" : "Orders waiting on the team"}
              </h2>
              <Link
                to="/admin/b/$slug/orders"
                params={{ slug }}
                search={{ tab: "action_required" }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {isAr ? "كل الطلبات" : "All orders"}
              </Link>
            </div>
            <ul className="divide-y divide-border-subtle">
              {waiting.map(({ order }) => (
                <li key={order.id}>
                  <Link
                    to="/admin/b/$slug/orders/$id"
                    params={{ slug, id: order.id }}
                    className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 text-sm transition-colors duration-(--motion-quick) hover:bg-muted/40"
                  >
                    <span className="line-clamp-2 min-w-0 break-words font-medium text-foreground">
                      {orderNo(order.invoice_number)} ·{" "}
                      {getOrderCustomerName(order) || (isAr ? "عميل" : "Customer")}
                    </span>
                    <OrderWaitingBadge
                      order={order}
                      lang={lang}
                      productionStages={productionStages}
                      className="shrink-0 whitespace-nowrap"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}

        {transfers > 0 && (
          <Link
            to="/admin/b/$slug/orders"
            params={{ slug }}
            search={{ tab: "unpaid" }}
            className={WORK_LINE}
          >
            <WorkLineBody
              icon={ReceiptText}
              text={isAr ? "إيصالات تحويل بانتظار المراجعة" : "Transfer receipts to check"}
              count={countOf(transfers, "order", lang)}
              isAr={isAr}
            />
          </Link>
        )}

        {pieces > 0 && (
          <Link
            to="/admin/b/$slug/orders"
            params={{ slug }}
            search={{ tab: "to_prepare" }}
            className={WORK_LINE}
          >
            <WorkLineBody
              icon={Scissors}
              text={isAr ? "قطع جاهزة للإرسال إلى المشغل" : "Pieces to send to the workshop"}
              count={countOf(pieces, "order", lang)}
              isAr={isAr}
            />
          </Link>
        )}

        {mayStock && (
          <StockAlertsCard
            inventoryIntel={inventoryIntel}
            loading={catalogLoading || loading}
            isAr={isAr}
            slug={slug}
          />
        )}
        {mayStock && needingAttention > 0 && (
          <Link
            to="/admin/b/$slug/inventory"
            params={{ slug }}
            search={{ scope: "attention" }}
            className={WORK_LINE}
          >
            <WorkLineBody
              icon={PackageSearch}
              text={isAr ? "منتجات تحتاج متابعة" : "Products needing attention"}
              count={countOf(needingAttention, "product", lang)}
              isAr={isAr}
            />
          </Link>
        )}
        {mayStock && counting && (
          <Link to="/admin/b/$slug/stock-counts" params={{ slug }} className={WORK_LINE}>
            <WorkLineBody
              icon={ClipboardCheck}
              text={isAr ? "جرد المخزون جارٍ" : "A stock count is in progress"}
              count={stockCountLabel(counting.number)}
              isAr={isAr}
            />
          </Link>
        )}
      </DashboardReadSection>
      {sections.has("clients") && <OutreachDashboardLine slug={slug} isAr={isAr} />}
      {sections.has("reviews") && (
        <ReviewRequestQueue brandId={brandId} brandName={brandName} store={brand} isAr={isAr} />
      )}
      {sections.has("bookings") && <BookingsGlanceCard brandId={brandId} slug={slug} isAr={isAr} />}
    </div>
  );
}

const WORK_LINE =
  "flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-2.5 text-sm shadow-2xs transition-colors duration-(--motion-quick) hover:bg-muted/40";

/** One line of work, inside its link: what it is, how many, and a way to where it is done. */
function WorkLineBody({
  icon: Icon,
  text,
  count,
  isAr,
}: {
  icon: LucideIcon;
  text: string;
  count: string;
  isAr: boolean;
}) {
  const Chevron = isAr ? ChevronLeft : ChevronRight;
  return (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0 text-warning" aria-hidden />
        <span className="min-w-0 break-words font-medium text-foreground">{text}</span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
        {count && <span className="font-mono font-semibold text-foreground">{count}</span>}
        <Chevron className="h-4 w-4" aria-hidden />
      </span>
    </>
  );
}

/** Nothing needs the person: one calm line and the ways to their usual pages. */
function CalmLine({
  isAr,
  slug,
  sections,
}: {
  isAr: boolean;
  slug: string;
  sections: ReadonlySet<string>;
}) {
  const link = "rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-muted/50";
  return (
    <section
      aria-label={isAr ? "عمل اليوم" : "Today's work"}
      className="space-y-2 rounded-2xl border border-border bg-card px-4 py-3 shadow-2xs"
    >
      <p className="flex items-center gap-2.5 text-sm font-medium text-foreground">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden />
        {isAr ? "لا شيء يحتاجك الآن." : "Nothing needs you right now."}
      </p>
      <nav className="flex flex-wrap gap-1" aria-label={isAr ? "صفحاتك" : "Your pages"}>
        {sections.has("waiting") && (
          <Link to="/admin/b/$slug/orders" params={{ slug }} className={link}>
            {isAr ? "الطلبات" : "Orders"}
          </Link>
        )}
        {sections.has("stock") && (
          <Link to="/admin/b/$slug/inventory" params={{ slug }} className={link}>
            {isAr ? "المنتجات" : "Products"}
          </Link>
        )}
        {sections.has("clients") && (
          <Link to="/admin/b/$slug/customers" params={{ slug }} className={link}>
            {isAr ? "العملاء" : "Customers"}
          </Link>
        )}
      </nav>
    </section>
  );
}
