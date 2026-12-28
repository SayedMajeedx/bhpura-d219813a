import { CustomerIntelligence } from "./CustomerIntelligence";
import { customerIntelligence, type CustomerOpportunity } from "../lib/customer-intelligence";
import { matchesPhone, matchesSearch } from "@/lib/search-terms";
import { useNavigate, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  customerGroup,
  groupCounts,
  sortCustomers,
  valueSummary,
  type CustomerSort,
} from "@/features/customers/lib/customer-value";
import {
  CustomerSortField,
  CustomerValueStrip,
} from "@/features/customers/components/CustomerValueStrip";
import { useCallback, useEffect, useState, useMemo, useDeferredValue } from "react";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { useOpenSession } from "@/hooks/use-open-session";
import { Users, Download } from "lucide-react";
import { useT, useI18n } from "@/lib/i18n";
import { useBrand } from "@/lib/brand-context";
import { useRealtimeInvalidate } from "@/hooks/use-realtime-invalidate";
import { buildCustomerCrmStats } from "@/lib/commerce-metrics";
import { getNavFilterContext, saveNavFilterContext } from "@/lib/os-productivity";
import { queryKeys } from "@/lib/query-keys";
import {
  customersKeys,
  customersQueries,
  invalidateCustomers,
  type CustomerRow,
} from "@/lib/data/customers";
import { ordersQueries } from "@/lib/data/orders";

import { CustomersCommandHeader } from "@/components/customers/CustomersCommandHeader";
import {
  CustomersScopeSwitcher,
  type CustomerSegmentScope,
} from "@/components/customers/CustomersScopeSwitcher";
import { CustomersToolbar } from "@/components/customers/CustomersToolbar";
import { CustomersWorkQueue } from "@/components/customers/CustomersWorkQueue";
import { CustomerMobileCard } from "@/components/customers/CustomerMobileCard";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { BulkSelectionToolbar } from "@/components/bulk-selection-toolbar";
import { ListPagination } from "@/components/list-pagination";
import { RoutePendingSkeleton } from "@/components/os/route-pending-skeleton";
import { OsLoadFailedState, combinedLoadState } from "@/components/os/os-load-failed-state";
import { CustomersEmptyState } from "@/features/customers/components/CustomersEmptyState";
import { useCustomerDeletion } from "@/features/customers/hooks/use-customer-deletion";
import type { Customer, Address } from "@/features/customers/lib/customers-shared";
import { CustomerImporterModal } from "@/features/customers/components/CustomerImporterModal";
import { DuplicateCustomers } from "@/features/customers/components/DuplicateCustomers";
import { CustomerDialog } from "@/features/customers/components/CustomerDialog";
import { AppConfirm } from "@/components/ui/app-confirm";
import { arNounOblique, countOf } from "@/lib/arabic-count";

const NO_CUSTOMERS: CustomerRow[] = [];

/** The customers list. `slug` is the store in the address (the route passes it). */
export function CustomersPage({
  slug,
  initialInsight,
}: {
  slug: string;
  initialInsight?: CustomerOpportunity;
}) {
  const t = useT();
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const brand = useBrand();
  const brandId = brand.id;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // The new-customer form starts blank each time it opens.
  const customerSession = useOpenSession(open);
  const [isCustomerImporterOpen, setIsCustomerImporterOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const {
    selectedCustomerIds,
    toggleCustomer,
    toggleCustomers,
    selectCustomers,
    clearSelection,
    deleteCustomer: del,
    deleteSelectedCustomers,
    bulkDeleteOpen,
    setBulkDeleteOpen,
    bulkDeleting,
  } = useCustomerDeletion({ brandId, isAr });

  // Feature 7: Context-preserving return navigation for Customers
  const savedContext = getNavFilterContext("customers");
  const [search, setSearch] = useState(savedContext?.search || "");
  const [regionFilter, setRegionFilter] = useState(savedContext?.regionFilter || "all");
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [page, setPage] = useState(1);

  // Save navigation context on filter changes
  useEffect(() => {
    saveNavFilterContext("customers", { search, regionFilter });
  }, [search, regionFilter]);

  useRealtimeInvalidate(
    [
      { table: "customers", brandId, queryKey: queryKeys.customers.all(brandId) },
      { table: "customer_addresses", brandId, queryKey: customersKeys.addresses(brandId) },
    ],
    `customers-list-${brandId}`,
  );

  const customersQ = useQuery({ ...customersQueries.list(brandId), refetchOnWindowFocus: false });
  const { data } = customersQ;

  const addressesQ = useQuery({
    ...customersQueries.addresses(brandId),
    refetchOnWindowFocus: false,
  });
  const defaultByCustomer = new Map<string, Address>();
  (addressesQ.data ?? []).forEach((a) => {
    if (a.is_default) defaultByCustomer.set(a.customer_id, a);
  });

  const businessName = useQuery({
    ...businessSettingsQueries.detail(brandId),
    refetchOnWindowFocus: false,
  });
  const currency = businessName.data?.currency ?? "BHD";

  const ordersQ = useQuery({
    ...ordersQueries.customerMetrics(brandId),
    refetchOnWindowFocus: false,
  });

  const customerCrmStats = useMemo(
    () => buildCustomerCrmStats(ordersQ.data ?? [], Date.now(), currency),
    [ordersQ.data, currency],
  );

  const [segmentScope, setSegmentScope] = useState<CustomerSegmentScope>("all");

  const segmentCounts = useMemo(
    () =>
      groupCounts(
        (data ?? []).map((c) => c.id),
        customerCrmStats,
      ),
    [data, customerCrmStats],
  );
  const [sort, setSort] = useState<CustomerSort>("recent");
  const summary = useMemo(
    () =>
      valueSummary(
        new Map(
          (data ?? []).flatMap((c) => {
            const stats = customerCrmStats.get(c.id);
            return stats ? [[c.id, stats] as const] : [];
          }),
        ),
      ),
    [data, customerCrmStats],
  );
  const intelligence = useMemo(
    () =>
      customerIntelligence(
        (data ?? []).map((c) => c.id),
        customerCrmStats,
        ordersQ.data ?? [],
      ),
    [data, customerCrmStats, ordersQ.data],
  );

  const ordersOf = useCallback(
    (id: string) => customerCrmStats.get(id)?.totalOrders ?? 0,
    [customerCrmStats],
  );

  const deferredSearch = useDeferredValue(search);
  const normalizedSearch = deferredSearch.trim().toLowerCase();
  const matchingCustomers = (data ?? []).filter((customer) => {
    const defaultAddress = defaultByCustomer.get(customer.id);
    const customerRegion = defaultAddress?.region || customer.region || customer.city || "";
    const stats = customerCrmStats.get(customer.id);

    const found =
      !normalizedSearch ||
      matchesPhone(customer.phone, normalizedSearch) ||
      [customer.name, customer.phone, customer.email].some((value) =>
        matchesSearch(String(value ?? ""), normalizedSearch),
      );

    const matchesRegion = regionFilter === "all" || customerRegion === regionFilter;

    const matchesScope = segmentScope === "all" || customerGroup(stats) === segmentScope;

    return found && matchesRegion && matchesScope;
  });

  const filteredCustomers = sortCustomers(matchingCustomers, sort, customerCrmStats);
  const filteredCustomerIds = filteredCustomers.map((customer) => customer.id);
  const customerTotalPages = Math.max(1, Math.ceil(filteredCustomers.length / rowsPerPage));
  const safeCustomerPage = Math.min(page, customerTotalPages);
  const paginatedCustomers = filteredCustomers.slice(
    (safeCustomerPage - 1) * rowsPerPage,
    safeCustomerPage * rowsPerPage,
  );
  const paginatedCustomerIds = paginatedCustomers.map((customer) => customer.id);
  useEffect(() => {
    setPage(1);
  }, [search, regionFilter, segmentScope, rowsPerPage, sort]);
  useEffect(() => {
    if (page > customerTotalPages) setPage(customerTotalPages);
  }, [page, customerTotalPages]);
  const allFilteredCustomersSelected =
    filteredCustomerIds.length > 0 &&
    filteredCustomerIds.every((id) => selectedCustomerIds.has(id));
  const toggleVisibleCustomers = () => toggleCustomers(paginatedCustomerIds);

  const loadState = combinedLoadState([customersQ, addressesQ, ordersQ, businessName]);
  if (loadState === "loading") {
    return <RoutePendingSkeleton />;
  }

  if (loadState === "failed") {
    return (
      <div className="space-y-3.5">
        <h1 className="sr-only">{isAr ? "العملاء" : "Customers"}</h1>
        <OsLoadFailedState
          isAr={isAr}
          title={isAr ? "تعذّر تحميل العملاء" : "Customers could not be loaded"}
          description={
            isAr
              ? "لم يتم تغيير أي بيانات. تحقق من الاتصال ثم أعد المحاولة."
              : "No data was changed. Check the connection and try again."
          }
          queries={[customersQ, addressesQ, ordersQ, businessName]}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* 1. Integrated Command Header */}
      <CustomersCommandHeader
        lang={isAr ? "ar" : "en"}
        customerCount={(data ?? []).length}
        onCreateNew={() => setOpen(true)}
        renderImporters={
          <>
            <DropdownMenuItem
              onClick={() => setIsCustomerImporterOpen(true)}
              className="cursor-pointer gap-2 py-2 text-xs font-semibold text-primary"
            >
              <Users className="h-4 w-4 shrink-0 text-primary" />
              <span>{isAr ? "استيراد العملاء وجهات الاتصال" : "Universal Customer Migration"}</span>
            </DropdownMenuItem>
            <DropdownMenuItem asChild className="cursor-pointer gap-2 py-2 text-xs font-semibold">
              <Link to="/admin/b/$slug/export" params={{ slug: brand.slug }}>
                <Download className="h-4 w-4 shrink-0 text-primary" />
                <span>
                  {isAr ? "تصدير العملاء (إكسل / واتساب)" : "Export Customers (Excel / WhatsApp)"}
                </span>
              </Link>
            </DropdownMenuItem>
          </>
        }
      />

      {/* What the customers are worth: the average buyer, how many come back, and how much of
          the spend the top tenth makes. */}
      <CustomerValueStrip summary={summary} currency={currency} isAr={isAr} />
      {summary.buyers > 0 && (
        <p className="text-xs text-muted-foreground">
          {isAr
            ? "القيم حسب الطلبات المؤكدة بعملة المتجر فقط، وليست صافي المبالغ المحصلة."
            : "Values are confirmed order totals in the store currency only, not net collections."}
        </p>
      )}
      {ordersQ.isSuccess && (
        <CustomerIntelligence
          key={initialInsight ?? "default"}
          initialSegment={initialInsight}
          insight={intelligence}
          customers={data ?? NO_CUSTOMERS}
          stats={customerCrmStats}
          isAr={isAr}
          onOpen={(customerId) =>
            navigate({ to: "/admin/b/$slug/customers/$customerId", params: { slug, customerId } })
          }
        />
      )}

      <DuplicateCustomers
        brandId={brandId}
        customers={data ?? NO_CUSTOMERS}
        ordersOf={ordersOf}
        isAr={isAr}
      />

      {/* 2. CRM Segment Scope Switcher */}
      <CustomersScopeSwitcher
        lang={isAr ? "ar" : "en"}
        currentScope={segmentScope}
        onScopeChange={setSegmentScope}
        counts={segmentCounts}
      />

      {/* 3. Search & Region Toolbar */}
      <CustomersToolbar
        lang={isAr ? "ar" : "en"}
        search={search}
        onSearchChange={setSearch}
        regionFilter={regionFilter}
        onRegionChange={setRegionFilter}
        activeFilterCount={
          (search ? 1 : 0) + (regionFilter !== "all" ? 1 : 0) + (segmentScope !== "all" ? 1 : 0)
        }
        onClearFilters={() => {
          setSearch("");
          setRegionFilter("all");
          setSegmentScope("all");
        }}
      />
      <CustomerSortField sort={sort} onSortChange={setSort} isAr={isAr} />

      <BulkSelectionToolbar
        lang={isAr ? "ar" : "en"}
        noun="customer"
        selectedCount={selectedCustomerIds.size}
        allFilteredSelected={allFilteredCustomersSelected}
        disabled={bulkDeleting || filteredCustomers.length === 0}
        onSelectAll={() => selectCustomers(filteredCustomerIds)}
        onDeselectAll={clearSelection}
        onDeleteSelected={() => setBulkDeleteOpen(true)}
      />

      {filteredCustomers.length === 0 && (
        <CustomersEmptyState
          customerCount={(data ?? []).length}
          isAr={isAr}
          onAddCustomer={() => setOpen(true)}
          onClearFilters={() => {
            setSearch("");
            setRegionFilter("all");
            setSegmentScope("all");
          }}
        />
      )}

      {/* 4. Mobile Cards View */}
      <div className="space-y-3 block sm:hidden" hidden={filteredCustomers.length === 0}>
        {paginatedCustomers.map((c) => {
          const def = defaultByCustomer.get(c.id);
          const stats = customerCrmStats.get(c.id) || {
            totalOrders: 0,
            lifetimeSpend: 0,
            lastOrderDate: null,
            badge: null,
          };

          return (
            <CustomerMobileCard
              key={c.id}
              lang={isAr ? "ar" : "en"}
              customer={c}
              defaultAddress={def}
              stats={stats}
              currency={currency}
              onSelect={(customerId) =>
                navigate({
                  to: "/admin/b/$slug/customers/$customerId",
                  params: { slug, customerId },
                })
              }
              selected={selectedCustomerIds.has(c.id)}
              onToggleSelected={toggleCustomer}
            />
          );
        })}
      </div>

      {/* 5. Desktop High-Density Work Queue */}
      <div className={filteredCustomers.length === 0 ? "hidden" : "hidden sm:block"}>
        <CustomersWorkQueue
          lang={isAr ? "ar" : "en"}
          customers={paginatedCustomers}
          defaultByCustomer={defaultByCustomer}
          customerCrmStats={customerCrmStats}
          currency={currency}
          isLoading={false}
          isError={false}
          onSelectCustomer={(customerId) =>
            navigate({
              to: "/admin/b/$slug/customers/$customerId",
              params: { slug, customerId },
            })
          }
          onDeleteCustomer={(c) => setCustomerToDelete(c)}
          selectedCustomerIds={selectedCustomerIds}
          onToggleCustomer={toggleCustomer}
          onToggleAll={toggleVisibleCustomers}
        />
      </div>

      <ListPagination
        lang={isAr ? "ar" : "en"}
        noun="customer"
        totalItems={filteredCustomers.length}
        page={safeCustomerPage}
        pageSize={rowsPerPage}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setRowsPerPage(size);
          setPage(1);
        }}
      />

      <AppConfirm
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={
          isAr
            ? `حذف ${arNounOblique(selectedCustomerIds.size, "customer")}؟`
            : `Delete ${countOf(selectedCustomerIds.size, "customer", "en")}?`
        }
        description={
          isAr
            ? "سيتم حذف العملاء المحددين نهائياً. تبقى الطلبات والفواتير التاريخية محفوظة بسجلاتها الحالية، ولا يمكن التراجع عن الحذف."
            : "The selected customers will be permanently deleted. Historical orders and invoices remain preserved with their current records. This cannot be undone."
        }
        destructive
        busy={bulkDeleting}
        confirmLabel={
          bulkDeleting
            ? isAr
              ? "جاري الحذف..."
              : "Deleting..."
            : isAr
              ? "تأكيد الحذف"
              : "Confirm delete"
        }
        cancelLabel={isAr ? "إلغاء" : "Cancel"}
        onConfirm={async () => {
          await deleteSelectedCustomers();
          return false;
        }}
      />

      <AppConfirm
        open={!!customerToDelete}
        onOpenChange={(open) => !open && setCustomerToDelete(null)}
        title={t("common.delete")}
        description={
          isAr
            ? `هل أنت متأكد من رغبتك في حذف العميل "${customerToDelete?.name || ""}" نهائياً؟ لا يمكن التراجع عن هذا الإجراء.`
            : `Are you sure you want to permanently delete customer "${customerToDelete?.name || ""}"? This action cannot be undone.`
        }
        destructive
        confirmLabel={t("common.delete")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => {
          if (customerToDelete) void del(customerToDelete.id);
        }}
      />

      {/* Customer Creation Dialog */}
      <CustomerDialog
        key={customerSession}
        customer={null}
        open={open}
        onOpenChange={setOpen}
        onSaved={() => {
          setOpen(false);
          qc.invalidateQueries({ queryKey: queryKeys.customers.all(brandId) });
        }}
      />

      <CustomerImporterModal
        brandId={brandId}
        isOpen={isCustomerImporterOpen}
        onOpenChange={setIsCustomerImporterOpen}
        onComplete={() => void invalidateCustomers(qc, brandId)}
      />
    </div>
  );
}
