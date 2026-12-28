import { useBrand } from "@/lib/brand-context";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { BatchPrintReview } from "@/features/orders/components/BatchPrintReview";
import { printSelection } from "@/features/orders/lib/batch-print";
import { usePrintOrders } from "@/features/orders/hooks/use-print-orders";
import { Button } from "@/components/ui/button";
import { Printer, Trash2, Truck, Package, CheckSquare, Square } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";

import { useBrandCouriers } from "@/features/orders/hooks/use-brand-couriers";
import type { Dispatch, SetStateAction } from "react";

import type { Order } from "@/features/orders/types";
import { arNoun } from "@/lib/arabic-count";
/** Selection bar for admins: select all, delete, change fulfillment status and assign a courier in bulk. */
export function OrderBatchActionsBar({
  allFilteredOrdersSelected,
  couriersQ,
  handleBatchAssignCourier,
  handleBatchFulfillmentUpdate,
  isBatchUpdating,
  lang,
  selectedOrderIds,
  setBulkDeleteOpen,
  setSelectedOrderIds,
  sortedOrders,
}: {
  allFilteredOrdersSelected: boolean;
  couriersQ: ReturnType<typeof useBrandCouriers>;
  handleBatchAssignCourier: (courierId: string) => Promise<unknown>;
  handleBatchFulfillmentUpdate: (
    newFulfillmentStatus: string,
    newOrderStatus?: string,
  ) => Promise<unknown>;
  isBatchUpdating: boolean;
  lang: ReturnType<typeof useI18n>["lang"];
  selectedOrderIds: Set<string>;
  setBulkDeleteOpen: Dispatch<SetStateAction<boolean>>;
  setSelectedOrderIds: Dispatch<SetStateAction<Set<string>>>;
  sortedOrders: Order[];
}) {
  // Appointments are not packed, shipped or handed to a courier: when everything selected is one,
  // the only thing to do in bulk is to mark it done.
  const appointmentsOnly =
    selectedOrderIds.size > 0 &&
    sortedOrders
      .filter((order) => selectedOrderIds.has(order.id))
      .every((order) => String(order.fulfillment_method ?? "").toLowerCase() === "appointment");
  const isAr = lang === "ar";
  const printOrders = usePrintOrders(isAr ? "ar" : "en");
  const { profile } = useAdminStoreProfile(useBrand().id);
  // Printed in the list's own order, so the papers match what is on screen.
  const chosenInOrder = printSelection(sortedOrders, selectedOrderIds);
  return (
    <div
      className={cn(
        // Only once an order is ticked: `sm:flex` showed an empty bar on every wider screen.
        "flex-col gap-2 rounded-xl border border-border-strong bg-card p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between",
        selectedOrderIds.size > 0 ? "flex" : "hidden",
      )}
    >
      <div className="flex items-center gap-2 text-xs font-semibold">
        <CheckSquare className="h-4 w-4 text-primary" />
        <span>
          {lang === "ar"
            ? `المحدد: ${arNoun(selectedOrderIds.size, "order")}`
            : `${selectedOrderIds.size} selected`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={allFilteredOrdersSelected}
          onClick={() => setSelectedOrderIds(new Set(sortedOrders.map((order) => order.id)))}
        >
          <CheckSquare className="h-3.5 w-3.5" />
          {lang === "ar" ? "تحديد الكل" : "Select all"}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs"
          disabled={selectedOrderIds.size === 0}
          onClick={() => setSelectedOrderIds(new Set())}
        >
          <Square className="h-3.5 w-3.5" />
          {lang === "ar" ? "إلغاء تحديد الكل" : "Deselect all"}
        </Button>
        {selectedOrderIds.size > 0 && (
          <>
            {/* Batch Fulfillment Status Dropdown */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBatchUpdating}
                  className="h-8 gap-1.5 text-xs font-semibold"
                >
                  <Package className="h-3.5 w-3.5 text-primary" />
                  {appointmentsOnly
                    ? lang === "ar"
                      ? "إنجاز المواعيد"
                      : "Complete appointments"
                    : lang === "ar"
                      ? "تحديث حالة التجهيز"
                      : "Update fulfillment"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {!appointmentsOnly && (
                  <>
                    <DropdownMenuItem
                      onClick={() => handleBatchFulfillmentUpdate("PACKING")}
                      className="text-xs cursor-pointer"
                    >
                      {lang === "ar" ? "قيد التجهيز والتغليف" : "Mark as Packing"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleBatchFulfillmentUpdate("READY_FOR_PICKUP")}
                      className="text-xs cursor-pointer"
                    >
                      {lang === "ar" ? "جاهز للتسليم / للشحن" : "Ready for pickup / dispatch"}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => handleBatchFulfillmentUpdate("OUT_FOR_DELIVERY")}
                      className="text-xs cursor-pointer"
                    >
                      {lang === "ar" ? "خرج مع المندوب للتوصيل" : "Out for delivery"}
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem
                  onClick={() => handleBatchFulfillmentUpdate("COMPLETED")}
                  className="text-xs cursor-pointer font-semibold text-emerald-600 dark:text-emerald-400"
                >
                  {appointmentsOnly
                    ? lang === "ar"
                      ? "تم إنجاز الموعد"
                      : "Mark as Done"
                    : lang === "ar"
                      ? "اكتمال وتسليم الطلب"
                      : "Mark as Completed"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs font-semibold"
                  disabled={printOrders.busy}
                >
                  <Printer className="h-3.5 w-3.5 text-primary" />
                  {isAr ? "طباعة معاً" : "Print together"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem
                  className="cursor-pointer text-xs"
                  onClick={() => void printOrders.prepare("delivery_notes", chosenInOrder)}
                >
                  {isAr ? "أذون التسليم" : "Delivery notes"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-xs"
                  onClick={() => void printOrders.prepare("thermal_receipts", chosenInOrder)}
                >
                  {isAr ? "إيصالات حرارية" : "Thermal receipts"}
                </DropdownMenuItem>
                {profile.modules.made_to_order && (
                  <DropdownMenuItem
                    className="cursor-pointer text-xs"
                    onClick={() => void printOrders.prepare("job_sheets", chosenInOrder)}
                  >
                    {isAr ? "أوامر التشغيل" : "Job sheets"}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <BatchPrintReview
              prepared={printOrders.prepared}
              lang={lang}
              onClose={printOrders.close}
              onPrint={printOrders.print}
            />

            {/* Batch Assign Courier Dropdown */}
            {(couriersQ.data?.length ?? 0) > 0 && !appointmentsOnly && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBatchUpdating}
                    className="h-8 gap-1.5 text-xs font-semibold"
                  >
                    <Truck className="h-3.5 w-3.5 text-blue-600" />
                    {lang === "ar" ? "تعيين المندوب" : "Assign courier"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {(couriersQ.data ?? []).map((courier: any) => (
                    <DropdownMenuItem
                      key={courier.id}
                      onClick={() => handleBatchAssignCourier(courier.id)}
                      className="text-xs cursor-pointer"
                    >
                      {courier.name || courier.email}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8 gap-1.5 text-xs font-semibold"
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {lang === "ar"
                ? `حذف المحدد (${selectedOrderIds.size})`
                : `Delete selected (${selectedOrderIds.size})`}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
