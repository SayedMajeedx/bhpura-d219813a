import { OperationsIntelligence } from "@/features/orders/components/OperationsIntelligence";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { readSchedule } from "@/lib/delivery-schedule";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { replaceUrlQuietly } from "@/lib/quiet-url";
import { useStoreCurrency } from "@/hooks/use-store-currency";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RoutePendingSkeleton } from "@/components/os/route-pending-skeleton";
import { Download } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/os-formatting";
import { OrdersCommandHeader } from "@/components/orders/OrdersCommandHeader";
import { OrdersScopeSwitcher } from "@/components/orders/OrdersScopeSwitcher";
import { OrdersToolbar } from "@/components/orders/OrdersToolbar";
import { OrdersWorkQueue } from "@/components/orders/OrdersWorkQueue";
import { OrderMobileCard } from "@/components/orders/OrderMobileCard";
import { useArrivals } from "@/lib/motion/use-arrived";
import { toast } from "sonner";
import { CourierWhatsAppModal } from "@/components/courier/CourierWhatsAppModal";
import { useT, useI18n } from "@/lib/i18n";
import { resolvePaymentStatus, PAYMENT_BADGE_CLASSES } from "@/lib/payment-status";
import { type PaymentMethodFilter } from "@/lib/payment-method";
import { useBrand } from "@/lib/brand-context";
import { useProfile } from "@/lib/profile-context";
import { useRealtimeInvalidate } from "@/hooks/use-realtime-invalidate";
import { useEffect, useMemo, useState, useDeferredValue } from "react";
import { getNavFilterContext, saveNavFilterContext } from "@/lib/os-productivity";
import { deleteOrderWithPrivateReceipt } from "@/lib/benefit-receipt.functions";
import { BulkDeleteOrdersDialog } from "@/features/orders/components/BulkDeleteOrdersDialog";
import { orderDeletable, orderKeptMessage } from "@/lib/order-deletion";
import { Sparkles } from "lucide-react";
import { getOrderCustomerContact } from "@/lib/order-customer-snapshot";
import { getOrderWorkflow } from "@/lib/order-workflow";
import { getFulfillmentBadgeDetails } from "@/lib/status-labels";
import { orderRequiresCourier } from "@/lib/order-fulfillment";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { useAddons } from "@/components/addons/AddonsProvider";
import { invalidateOrders, ordersKeys, ordersQueries, setOrderStage } from "@/lib/data/orders";

import { OrderQuickInspectSheet } from "@/features/orders/components/OrderQuickInspectSheet";
import { OrderImporterModal } from "@/features/orders/components/OrderImporterModal";
import { renderOrderQueueAction } from "@/features/orders/components/order-queue-action";
import { OrdersBoard } from "@/features/orders/components/OrdersBoard";
import {
  OrdersViewControls,
  type OrdersView,
} from "@/features/orders/components/OrdersViewControls";
import { useBrandCouriers } from "@/features/orders/hooks/use-brand-couriers";
import {
  filterQueueOrders,
  orderTabCounts,
  sortQueueOrders,
} from "@/features/orders/lib/order-queue";
import { orderQueueTabs } from "@/features/orders/lib/order-queue-tabs";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { isServicesProfile } from "@/lib/store-profile";
import { useCompleteDelivery } from "@/features/orders/hooks/use-complete-delivery";
import { OrderBatchActionsBar } from "@/features/orders/components/OrderBatchActionsBar";
import { OrderListPagination } from "@/features/orders/components/OrderListPagination";
import { OrderFulfillmentModal } from "@/features/orders/components/OrderFulfillmentModal";
import { CashCollectionModal } from "@/features/orders/components/CashCollectionModal";
import { copyInvoiceLink } from "@/features/orders/actions/order-links";
import { batchOutcome, batchStageMessage } from "@/features/orders/lib/batch-stage";
import { invalidateActivityLogs } from "@/lib/data/activity-logs";
import { useOrderNumberFormat } from "@/hooks/use-order-number";
import { AppConfirm } from "@/components/ui/app-confirm";
import { getFriendlyErrorMessage } from "@/lib/utils";
type OrdersSearch = {
  insight?: "waiting" | "missed" | "workshop" | "preparation" | "handover" | "deliveryIssues";
  tab?: string;
  queue?: string;
  fulfillment_status?: string;
  filter?: string;
  action?: string;
  /** The board instead of the list. */
  view?: string;
};

export const Route = createFileRoute("/_authenticated/admin/b/$slug/orders/")({
  validateSearch: (search: Record<string, unknown>): OrdersSearch => {
    const result: OrdersSearch = {};
    if (
      ["waiting", "missed", "workshop", "preparation", "handover", "deliveryIssues"].includes(
        String(search.insight),
      )
    )
      result.insight = search.insight as OrdersSearch["insight"];
    if (typeof search.tab === "string") result.tab = search.tab;
    if (typeof search.queue === "string") result.queue = search.queue;
    if (typeof search.fulfillment_status === "string")
      result.fulfillment_status = search.fulfillment_status;
    if (typeof search.filter === "string") result.filter = search.filter;
    if (typeof search.action === "string") result.action = search.action;
    if (search.view === "board") result.view = "board";
    return result;
  },
  component: OrdersList,
});

function OrdersList() {
  const t = useT();
  const { lang } = useI18n();
  const locale = lang === "ar" ? "ar-BH-u-nu-latn" : "en-BH";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { slug } = Route.useParams();
  const brand = useBrand();
  const { isCourier, isAdmin } = useProfile();
  const brandId = brand.id;
  const { profile: storeProfile } = useAdminStoreProfile(brandId);
  const { vocabulary } = useVocabulary();
  const { isInstalled } = useAddons();
  const hasMadeToOrder = isInstalled("made-to-order");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  // Feature 7: Context-preserving return navigation (restore saved search & filters)
  const savedContext = getNavFilterContext("orders");

  const [search, setSearch] = useState(savedContext?.search || "");
  const [paymentFilter, setPaymentFilter] = useState(savedContext?.paymentFilter || "all");
  const [fulfillmentStatusFilter, setFulfillmentStatusFilter] = useState(
    savedContext?.fulfillmentStatusFilter || "all",
  );
  const [fulfillmentMethodFilter, setFulfillmentMethodFilter] = useState(
    savedContext?.fulfillmentMethodFilter || "all",
  );
  const [gatewayFilter, setGatewayFilter] = useState<PaymentMethodFilter>(
    savedContext?.gatewayFilter || "all",
  );
  const [inspectOrder, setInspectOrder] = useState<any | null>(null);
  const [includeHistorical, setIncludeHistorical] = useState(false);
  const [isOrderImporterOpen, setIsOrderImporterOpen] = useState(false);

  // Route search parameter integration for direct tab selection from dashboard
  const routeSearch = Route.useSearch();
  const [view, setView] = useState<OrdersView>(routeSearch?.view === "board" ? "board" : "list");
  const currency = useStoreCurrency(brandId);
  const numberFormat = useOrderNumberFormat(brandId);

  useEffect(() => {
    if (routeSearch?.action === "new_manual" || routeSearch?.action === "new") {
      navigate({
        to: "/admin/b/$slug/orders/$id",
        params: { slug, id: "new" },
        replace: true,
      });
    }
  }, [routeSearch?.action, slug, navigate]);

  const initialTabFilter = useMemo<
    "all" | "unpaid" | "to_prepare" | "action_required" | "shipped" | "completed"
  >(() => {
    if (
      routeSearch?.tab === "to_prepare" ||
      routeSearch?.queue === "to_prepare" ||
      routeSearch?.fulfillment_status === "unfulfilled" ||
      routeSearch?.filter === "unfulfilled"
    ) {
      return "to_prepare";
    }
    if (routeSearch?.tab === "unpaid" || routeSearch?.filter === "unpaid") return "unpaid";
    if (routeSearch?.tab === "action_required") return "action_required";
    if (routeSearch?.tab === "shipped") return "shipped";
    if (routeSearch?.tab === "completed") return "completed";
    return (
      (savedContext?.tabFilter as
        "all" | "unpaid" | "to_prepare" | "action_required" | "shipped" | "completed") || "all"
    );
  }, [routeSearch, savedContext?.tabFilter]);

  // Quick Tab filter
  const [tabFilter, setTabFilter] = useState<
    "all" | "unpaid" | "to_prepare" | "action_required" | "shipped" | "completed"
  >(initialTabFilter);

  // Sync tab filter whenever route search params change
  useEffect(() => {
    if (
      routeSearch?.tab === "to_prepare" ||
      routeSearch?.queue === "to_prepare" ||
      routeSearch?.fulfillment_status === "unfulfilled" ||
      routeSearch?.filter === "unfulfilled"
    ) {
      setTabFilter("to_prepare");
    } else if (routeSearch?.tab === "unpaid" || routeSearch?.filter === "unpaid") {
      setTabFilter("unpaid");
    } else if (routeSearch?.tab === "action_required") {
      setTabFilter("action_required");
    } else if (routeSearch?.tab === "shipped") {
      setTabFilter("shipped");
    } else if (routeSearch?.tab === "completed") {
      setTabFilter("completed");
    }
  }, [routeSearch?.tab, routeSearch?.queue, routeSearch?.fulfillment_status, routeSearch?.filter]);

  // Save navigation filters when they change
  useEffect(() => {
    saveNavFilterContext("orders", {
      search,
      paymentFilter,
      fulfillmentStatusFilter,
      fulfillmentMethodFilter,
      gatewayFilter,
      tabFilter,
    });
  }, [
    search,
    paymentFilter,
    fulfillmentStatusFilter,
    fulfillmentMethodFilter,
    gatewayFilter,
    tabFilter,
  ]);

  // New Fulfill states
  const [isFulfillModalOpen, setIsFulfillModalOpen] = useState(false);
  const [waModalState, setWaModalState] = useState<{
    isOpen: boolean;
    order: any;
    courier: any;
  }>({
    isOpen: false,
    order: null,
    courier: null,
  });
  const [selectedFulfillOrder, setSelectedFulfillOrder] = useState<any | null>(null);
  const [selectedCourierId, setSelectedCourierId] = useState<string>("unassigned");
  const [fulfillNotes, setFulfillNotes] = useState<string>("");
  const [isFulfilling, setIsFulfilling] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (selectedFulfillOrder) {
      const items = selectedFulfillOrder.order_items ?? [];
      const initial: Record<string, boolean> = {};
      items.forEach((it: any) => {
        initial[it.id] = false;
      });
      setCheckedItems(initial);
      setSelectedCourierId(selectedFulfillOrder.assigned_to || "unassigned");
      setFulfillNotes("");
    }
  }, [selectedFulfillOrder]);

  // Cash Collection Modal State for Couriers
  const [cashModalOrder, setCashModalOrder] = useState<any | null>(null);
  const [cashCollectedInput, setCashCollectedAmount] = useState<string>("");
  const [cashModalNotes, setCashModalNotes] = useState<string>("");
  const [isSubmittingCash, setIsSubmittingCash] = useState<boolean>(false);

  const { handleCompleteDelivery } = useCompleteDelivery({
    brandId,
    isCourier,
    lang,
    qc,
    setCashCollectedAmount,
    setCashModalNotes,
    setCashModalOrder,
    setIsSubmittingCash,
    setUpdatingOrderId,
  });

  const del = async (id: string) => {
    try {
      await deleteOrderWithPrivateReceipt({ data: { orderId: id } });
      toast.success(lang === "ar" ? "تم حذف الطلب بنجاح" : "Order deleted successfully");
      invalidateOrders(qc, brandId);
    } catch (err: any) {
      toast.error(
        String(err?.message ?? "").includes("ORDER_NOT_DELETABLE")
          ? orderKeptMessage(lang === "ar" ? "ar" : "en")
          : getFriendlyErrorMessage(err, "Failed to delete order"),
      );
    } finally {
      setDeleteTarget(null);
    }
  };

  // Fetch Couriers Query
  const couriersQ = useBrandCouriers(brandId);

  const handleQuickAssignCourier = async (orderId: string, courierId: string) => {
    const targetOrder = orders.find((order) => order.id === orderId);
    if (!targetOrder || !orderRequiresCourier(targetOrder)) {
      toast.error(
        lang === "ar"
          ? "يمكن تعيين المندوب لطلبات التوصيل فقط"
          : "Couriers can only be assigned to delivery orders",
      );
      return;
    }
    try {
      await setOrderStage(orderId, "ASSIGNED", { courierId });
      toast.success(lang === "ar" ? "تم تعيين المندوب بنجاح!" : "Courier assigned successfully!");
      const courierObj = (couriersQ.data ?? []).find((c: any) => c.id === courierId);
      if (targetOrder && courierObj) {
        setWaModalState({ isOpen: true, order: targetOrder, courier: courierObj });
      }
      invalidateOrders(qc, brandId);
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          lang === "ar" ? "فشل تعيين المندوب" : "Failed to assign courier",
        ),
      );
    }
  };

  const [isBatchUpdating, setIsBatchUpdating] = useState(false);

  const handleBatchFulfillmentUpdate = async (newFulfillmentStatus: string) => {
    const orderIds = [...selectedOrderIds];
    if (orderIds.length === 0) return;
    setIsBatchUpdating(true);
    try {
      const outcome = batchOutcome(
        await Promise.allSettled(orderIds.map((id) => setOrderStage(id, newFulfillmentStatus))),
      );
      const message = batchStageMessage(outcome, lang === "ar" ? "ar" : "en", {
        ar: (orders) => `تم تحديث حالة ${orders} بنجاح`,
        en: (orders) => `Updated fulfillment status for ${orders}`,
      });
      toast[message.kind](message.text);
      setSelectedOrderIds(new Set());
      await invalidateOrders(qc, brandId);
    } catch (error: any) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          lang === "ar" ? "فشل تحديث الطلبات" : "Failed to update orders",
        ),
      );
    } finally {
      setIsBatchUpdating(false);
    }
  };

  const handleBatchAssignCourier = async (courierId: string) => {
    const orderIds = [...selectedOrderIds];
    if (orderIds.length === 0) return;
    setIsBatchUpdating(true);
    try {
      const outcome = batchOutcome(
        await Promise.allSettled(
          orderIds.map((id) => setOrderStage(id, "ASSIGNED", { courierId })),
        ),
      );
      const message = batchStageMessage(outcome, lang === "ar" ? "ar" : "en", {
        ar: (orders) => `تم تعيين المندوب لـ ${orders} بنجاح`,
        en: (orders) => `Courier assigned to ${orders}`,
      });
      toast[message.kind](message.text);
      setSelectedOrderIds(new Set());
      await invalidateOrders(qc, brandId);
    } catch (error: any) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          lang === "ar" ? "فشل تعيين المندوب" : "Failed to assign courier",
        ),
      );
    } finally {
      setIsBatchUpdating(false);
    }
  };

  const [sortField, _setSortField] = useState<
    "invoice_number" | "created_at" | "customer" | "status" | "total"
  >("created_at");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Reset page when sorting, search, filters or page size change
  useEffect(() => {
    if (page !== 1) setPage(1);
  }, [
    search,
    paymentFilter,
    fulfillmentStatusFilter,
    fulfillmentMethodFilter,
    sortField,
    sortDirection,
    pageSize,
    page,
  ]);

  useRealtimeInvalidate(
    [
      { table: "orders", brandId, queryKey: ordersKeys.all(brandId) },
      { table: "order_items", brandId, queryKey: ordersKeys.all(brandId) },
    ],
    `orders-list-${brandId}`,
  );

  const ordersQ = useQuery(ordersQueries.list(brandId, isCourier ? "assigned-courier" : "office"));
  const operationsSettings = useQuery({
    ...businessSettingsQueries.detail(brandId),
    enabled: !isCourier && Boolean(brandId),
  });

  const create = async () => {
    navigate({ to: "/admin/b/$slug/orders/$id", params: { slug, id: "new" } });
  };

  const orders = useMemo(() => ordersQ.data ?? [], [ordersQ.data]);
  // An order that comes in live slides into the list instead of jumping it (the whole list's
  // ids, so a page turned shows nothing as new).
  const orderIds = useMemo(() => ordersQ.data?.map((o) => o.id), [ordersQ.data]);
  const arrivedIds = useArrivals(orderIds);
  // Paid and handed-over orders stay on record: only the others of a selection are deleted.
  // Worked out after `orders` exists: read before it, ticking any order took the page down.
  const deletableSelected = new Set(
    [...selectedOrderIds].filter((id) => orderDeletable(orders.find((order) => order.id === id))),
  );
  const deferredSearch = useDeferredValue(search);
  const normalizedSearch = deferredSearch.trim().toLowerCase();

  // Premium Quick Tabs counts in real time
  const tabCounts = useMemo(
    () => orderTabCounts(orders, { includeHistorical, hasMadeToOrder }),
    [orders, includeHistorical, hasMadeToOrder],
  );

  // Combined search, standard drop-down filters, and our premium quick tab filter
  const filteredOrders = useMemo(
    () =>
      filterQueueOrders(orders, {
        search: normalizedSearch,
        paymentFilter,
        fulfillmentStatusFilter,
        fulfillmentMethodFilter,
        gatewayFilter,
        tabFilter,
        includeHistorical,
        hasMadeToOrder,
        numberFormat,
      }),
    [
      orders,
      numberFormat,
      normalizedSearch,
      paymentFilter,
      fulfillmentStatusFilter,
      fulfillmentMethodFilter,
      gatewayFilter,
      tabFilter,
      includeHistorical,
      hasMadeToOrder,
    ],
  );

  const sortedOrders = useMemo(
    () => sortQueueOrders(filteredOrders, sortField, sortDirection),
    [filteredOrders, sortField, sortDirection],
  );

  const paginatedOrders = useMemo(() => {
    const start = (page - 1) * pageSize;
    return sortedOrders.slice(start, start + pageSize);
  }, [sortedOrders, page, pageSize]);

  const allFilteredOrdersSelected =
    sortedOrders.length > 0 && sortedOrders.every((order) => selectedOrderIds.has(order.id));

  const totalPages = Math.ceil(sortedOrders.length / pageSize) || 1;

  const tabsList = orderQueueTabs(tabCounts, { services: isServicesProfile(storeProfile.modules) });

  const activeFilterCount = [
    paymentFilter !== "all",
    fulfillmentStatusFilter !== "all",
    fulfillmentMethodFilter !== "all",
    gatewayFilter !== "all",
    includeHistorical,
    Boolean(search.trim()),
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSearch("");
    setPaymentFilter("all");
    setFulfillmentStatusFilter("all");
    setFulfillmentMethodFilter("all");
    setGatewayFilter("all");
    setIncludeHistorical(false);
    setTabFilter("all");
    setPage(1);
  };

  const renderContextualButton = (o: Parameters<typeof renderOrderQueueAction>[1]) =>
    renderOrderQueueAction(
      {
        brandId,
        handleCompleteDelivery,
        hasMadeToOrder,
        isSubmittingCash,
        lang,
        qc,
        setCashCollectedAmount,
        setCashModalNotes,
        setCashModalOrder,
        setFulfillNotes,
        setIsFulfillModalOpen,
        setSelectedCourierId,
        setSelectedFulfillOrder,
        setUpdatingOrderId,
        slug,
        updatingOrderId,
        vocabulary,
      },
      o,
    );

  if (ordersQ.isLoading) {
    return <RoutePendingSkeleton />;
  }

  return (
    <div
      className="mx-auto max-w-[1500px] space-y-3.5 p-1 sm:p-2 animate-fade-in"
      dir={lang === "ar" ? "rtl" : "ltr"}
    >
      {/* 1. Integrated Application Command Header */}
      <OrdersCommandHeader
        lang={lang}
        filteredCount={filteredOrders.length}
        isServices={isServicesProfile(storeProfile.modules)}
        isCourier={isCourier}
        onCreateNew={create}
        renderImporter={
          <>
            <div
              onClick={() => setIsOrderImporterOpen(true)}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs font-semibold text-primary hover:bg-muted"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-primary" />
              <span>{lang === "ar" ? "استيراد طلبات سابقة" : "Import Past Orders"}</span>
            </div>
            <Link
              to="/admin/b/$slug/export"
              params={{ slug }}
              className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-xs font-semibold text-primary hover:bg-muted"
            >
              <Download className="h-4 w-4 shrink-0 text-primary" />
              <span>
                {lang === "ar"
                  ? "تصدير الطلبات (إكسل / كشف حساب)"
                  : "Export Orders (Excel / Ledger)"}
              </span>
            </Link>
          </>
        }
      />

      {!isCourier && (
        <OperationsIntelligence
          key={routeSearch.insight ?? "default"}
          initialGroup={routeSearch.insight}
          orders={orders}
          state={ordersQ.isError || !ordersQ.isSuccess ? "failed" : "ready"}
          productionStages={hasMadeToOrder}
          timezone={
            operationsSettings.isSuccess
              ? readSchedule(operationsSettings.data?.delivery_schedule).timezone
              : null
          }
          numberFormat={numberFormat}
          lang={lang}
          onOpen={(id) => navigate({ to: "/admin/b/$slug/orders/$id", params: { slug, id } })}
          onRetry={() => void ordersQ.refetch()}
        />
      )}

      {/* 2. Segmented Operational Scope Switcher */}
      <OrdersScopeSwitcher
        lang={lang}
        tabs={tabsList}
        activeTab={tabFilter}
        onTabChange={(tabId) => {
          setTabFilter(tabId as any);
          setPage(1);
        }}
      />

      {/* 3. Compact Command Toolbar */}
      <OrdersToolbar
        lang={lang}
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        paymentFilter={paymentFilter}
        onPaymentFilterChange={(val) => {
          setPaymentFilter(val);
          setPage(1);
        }}
        fulfillmentStatusFilter={fulfillmentStatusFilter}
        onFulfillmentStatusFilterChange={(val) => {
          setFulfillmentStatusFilter(val);
          setPage(1);
        }}
        fulfillmentMethodFilter={fulfillmentMethodFilter}
        onFulfillmentMethodFilterChange={(val) => {
          setFulfillmentMethodFilter(val);
          setPage(1);
        }}
        gatewayFilter={gatewayFilter}
        onGatewayFilterChange={(val) => {
          setGatewayFilter(val);
          setPage(1);
        }}
        includeHistorical={includeHistorical}
        onIncludeHistoricalChange={(val) => setIncludeHistorical(val)}
        sortOrder={sortDirection === "asc" ? "oldest" : "newest"}
        onSortOrderChange={(val) => setSortDirection(val === "oldest" ? "asc" : "desc")}
        activeFilterCount={activeFilterCount}
        onClearFilters={clearFilters}
        // The list or the board, and this browser's new-order sound, in the search's row.
        trailing={
          <OrdersViewControls
            view={view}
            isAr={lang === "ar"}
            onView={(next) => {
              setView(next);
              const url = new URL(window.location.href);
              if (next === "board") url.searchParams.set("view", "board");
              else url.searchParams.delete("view");
              replaceUrlQuietly(url.pathname + url.search);
            }}
          />
        }
      />

      {isAdmin && (
        <OrderBatchActionsBar
          allFilteredOrdersSelected={allFilteredOrdersSelected}
          couriersQ={couriersQ}
          handleBatchAssignCourier={handleBatchAssignCourier}
          handleBatchFulfillmentUpdate={handleBatchFulfillmentUpdate}
          isBatchUpdating={isBatchUpdating}
          lang={lang}
          selectedOrderIds={selectedOrderIds}
          setBulkDeleteOpen={setBulkDeleteOpen}
          setSelectedOrderIds={setSelectedOrderIds}
          sortedOrders={sortedOrders}
        />
      )}

      {view === "board" ? (
        <OrdersBoard
          orders={sortedOrders}
          slug={slug}
          lang={lang}
          currency={currency}
          madeToOrder={hasMadeToOrder}
          bookings={Boolean(storeProfile.modules.bookings)}
          renderAction={(o) => renderContextualButton(o)}
        />
      ) : (
        <>
          {/* 4. Mobile Purpose-Built Order Cards (375px) */}
          <div className="space-y-3 block sm:hidden">
            {paginatedOrders.map((o) => {
              const paymentBadge = resolvePaymentStatus(
                (o as any).payment_status,
                o.status,
                Number(o.total),
                Number((o as any).advance_paid ?? 0),
              );
              const fulfillmentDetails = getFulfillmentBadgeDetails(
                getOrderWorkflow(o, { productionStages: hasMadeToOrder }).fulfillment,
                lang,
                (o as any).fulfillment_method,
                vocabulary,
              );

              return (
                <OrderMobileCard
                  key={o.id}
                  lang={lang}
                  slug={slug}
                  order={o}
                  paymentBadge={
                    paymentBadge
                      ? {
                          label: t(`payStatus.${paymentBadge}`),
                          className: PAYMENT_BADGE_CLASSES[paymentBadge],
                        }
                      : null
                  }
                  fulfillmentBadge={fulfillmentDetails}
                  renderPrimaryAction={(ord: any) => renderContextualButton(ord)}
                  arrived={arrivedIds.has(o.id)}
                  selected={selectedOrderIds.has(o.id)}
                  onSelectedChange={(selected) =>
                    setSelectedOrderIds((current) => {
                      const next = new Set(current);
                      if (selected) next.add(o.id);
                      else next.delete(o.id);
                      return next;
                    })
                  }
                />
              );
            })}
          </div>

          {/* 5. High-Density Desktop Work Queue Table */}
          <div className="hidden sm:block">
            <OrdersWorkQueue
              lang={lang}
              slug={slug}
              orders={paginatedOrders}
              arrivedIds={arrivedIds}
              isLoading={ordersQ.isLoading}
              isError={ordersQ.isError}
              getPaymentBadge={(o) => {
                const pb = resolvePaymentStatus(
                  (o as any).payment_status,
                  o.status,
                  Number(o.total),
                  Number((o as any).advance_paid ?? 0),
                );
                return pb
                  ? {
                      label: t(`payStatus.${pb}`),
                      className: PAYMENT_BADGE_CLASSES[pb],
                    }
                  : null;
              }}
              getFulfillmentBadge={(o) =>
                getFulfillmentBadgeDetails(
                  getOrderWorkflow(o, { productionStages: hasMadeToOrder }).fulfillment,
                  lang,
                  (o as any).fulfillment_method,
                  vocabulary,
                )
              }
              renderPrimaryAction={(o) => renderContextualButton(o)}
              onCopyInvoice={(id: string) => {
                const ord = orders.find((x: any) => x.id === id);
                if (ord) copyInvoiceLink(brand, (ord as any).public_invoice_token, t);
              }}
              onPrintThermal={(o) => {
                setInspectOrder(o);
              }}
              onWhatsAppCustomer={(o) => {
                const phone = getOrderCustomerContact(o)?.phone;
                const waUrl = buildWhatsAppLink(phone);
                if (waUrl) window.open(waUrl, "_blank");
              }}
              couriers={couriersQ.data ?? []}
              onQuickViewOrder={(o) => setInspectOrder(o)}
              onWhatsAppCourier={(o: any, courier: any) =>
                setWaModalState({ isOpen: true, order: o, courier })
              }
              onAssignCourier={handleQuickAssignCourier}
              onDeleteOrder={isAdmin ? (id: string) => setDeleteTarget(id) : undefined}
              selectedOrderIds={selectedOrderIds}
              onToggleOrder={(id, selected) =>
                setSelectedOrderIds((current) => {
                  const next = new Set(current);
                  if (selected) next.add(id);
                  else next.delete(id);
                  return next;
                })
              }
              onToggleAll={(selected) =>
                setSelectedOrderIds((current) => {
                  const next = new Set(current);
                  for (const order of paginatedOrders) {
                    if (selected) next.add(order.id);
                    else next.delete(order.id);
                  }
                  return next;
                })
              }
            />
          </div>

          {/* Pagination Controls */}
          <OrderListPagination
            lang={lang}
            page={page}
            pageSize={pageSize}
            setPage={setPage}
            setPageSize={setPageSize}
            sortedOrders={sortedOrders}
            totalPages={totalPages}
          />
        </>
      )}
      {isAdmin && (
        <AppConfirm
          open={deleteTarget !== null}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title={t("common.delete")}
          description={t("orders.deleteConfirm")}
          destructive
          confirmLabel={t("common.delete")}
          cancelLabel={t("common.cancel")}
          onConfirm={() => {
            if (deleteTarget) void del(deleteTarget);
          }}
        />
      )}

      {isAdmin && (
        <BulkDeleteOrdersDialog
          open={bulkDeleteOpen}
          onOpenChange={setBulkDeleteOpen}
          brandId={brandId}
          orderIds={deletableSelected}
          keptCount={selectedOrderIds.size - deletableSelected.size}
          lang={lang}
          onDeleted={() => setSelectedOrderIds(new Set())}
        />
      )}

      {/* Interactive Packing Verification & Fulfillment Modal */}
      <OrderFulfillmentModal
        brandId={brandId}
        checkedItems={checkedItems}
        couriersQ={couriersQ}
        fulfillNotes={fulfillNotes}
        isFulfillModalOpen={isFulfillModalOpen}
        isFulfilling={isFulfilling}
        lang={lang}
        locale={locale}
        qc={qc}
        selectedCourierId={selectedCourierId}
        selectedFulfillOrder={selectedFulfillOrder}
        setCheckedItems={setCheckedItems}
        setFulfillNotes={setFulfillNotes}
        setIsFulfillModalOpen={setIsFulfillModalOpen}
        setIsFulfilling={setIsFulfilling}
        setSelectedCourierId={setSelectedCourierId}
        slug={slug}
      />

      {/* 💵 Cash Collection & Courier Delivery Completion Modal */}
      <CashCollectionModal
        cashCollectedInput={cashCollectedInput}
        cashModalNotes={cashModalNotes}
        cashModalOrder={cashModalOrder}
        handleCompleteDelivery={handleCompleteDelivery}
        isSubmittingCash={isSubmittingCash}
        lang={lang}
        locale={locale}
        setCashCollectedAmount={setCashCollectedAmount}
        setCashModalNotes={setCashModalNotes}
        setCashModalOrder={setCashModalOrder}
      />
      <OrderQuickInspectSheet
        // The list's live copy: after a step from the sheet, the sheet shows the next one.
        order={
          inspectOrder ? (orders.find((o: any) => o.id === inspectOrder.id) ?? inspectOrder) : null
        }
        slug={slug}
        lang={lang}
        locale={locale}
        onClose={() => setInspectOrder(null)}
        renderAction={(o) => renderContextualButton(o)}
      />
      {waModalState.isOpen && waModalState.order && waModalState.courier && (
        <CourierWhatsAppModal
          isOpen={waModalState.isOpen}
          onClose={() => setWaModalState({ isOpen: false, order: null, courier: null })}
          order={waModalState.order}
          courier={waModalState.courier}
          lang={lang}
          brandSlug={slug}
          onNotified={async () => {
            await invalidateOrders(qc, brandId);
            await invalidateActivityLogs(qc);
          }}
        />
      )}

      <OrderImporterModal
        brandId={brandId}
        isOpen={isOrderImporterOpen}
        onOpenChange={setIsOrderImporterOpen}
        onComplete={() => invalidateOrders(qc, brandId)}
      />
    </div>
  );
}
