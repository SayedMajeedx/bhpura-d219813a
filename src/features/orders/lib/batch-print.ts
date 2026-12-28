import type { Order } from "@/features/orders/types";
import type { OrderDetail } from "@/lib/data/orders";
import { orderClosed } from "@/lib/order-stage-rules";
import { orderReleased } from "@/lib/order-released";
import { savedReceiptTotals } from "./thermal-receipt";

export const PRINT_TOGETHER_MAX = 50;
const AT_ONCE = 5;

export type PrintKind = "delivery_notes" | "job_sheets" | "thermal_receipts";
export type PrintSkip =
  | "filtered"
  | "unavailable"
  | "draft"
  | "closed"
  | "not_physical"
  | "no_items"
  | "no_workshop"
  | "invalid_totals";
export type PrintSelection = {
  id: string;
  invoiceNumber?: number | string | null;
  visible: boolean;
};
export type PrintEntry = PrintSelection & { skip?: PrintSkip };

/** All selected IDs count, even those hidden by filters. Only visible ones are read for print. */
export function printSelection(
  orders: readonly Order[],
  ids: ReadonlySet<string>,
): PrintSelection[] {
  const visible = orders.filter((order) => ids.has(order.id));
  const seen = new Set(visible.map((order) => order.id));
  return [
    ...visible.map((order) => ({
      id: order.id,
      invoiceNumber: order.invoice_number,
      visible: true,
    })),
    ...[...ids].filter((id) => !seen.has(id)).map((id) => ({ id, visible: false })),
  ];
}

/** Dispatch/workshop paperwork is operational; receipts may reprint completed sales. */
export function printSkip(order: Order, kind: PrintKind): PrintSkip | undefined {
  const status = String(order.status ?? "")
    .trim()
    .toLowerCase();
  const method = String(order.fulfillment_method || "delivery")
    .trim()
    .toLowerCase();
  if (status === "draft" || !order.invoice_number) return "draft";
  if (
    (kind !== "thermal_receipts" && orderClosed(order)) ||
    orderClosed(order) === "cancelled" ||
    orderReleased(order.status, order.payment_status) ||
    ["refunded", "voided"].includes(String(order.payment_status ?? "").toLowerCase())
  )
    return "closed";
  if (kind !== "thermal_receipts" && !["delivery", "pickup"].includes(method))
    return "not_physical";
  if (
    !order.order_items?.length ||
    order.order_items.some(
      (line) => !Number.isSafeInteger(Number(line.quantity)) || Number(line.quantity) < 1,
    )
  )
    return "no_items";
  if (
    kind === "thermal_receipts" &&
    (!savedReceiptTotals(order) ||
      !order.currency ||
      !order.order_date ||
      order.order_items.some((line) =>
        [line.unit_price, line.line_total, line.customization_total].some(
          (value) => value == null || !Number.isFinite(Number(value)),
        ),
      ))
  )
    return "invalid_totals";
  if (
    kind === "job_sheets" &&
    [
      "SHIPPED",
      "OUT_FOR_DELIVERY",
      "READY_FOR_DELIVERY",
      "READY_FOR_PICKUP",
      "DELIVERY_FAILED",
    ].includes(String(order.fulfillment_status ?? "").toUpperCase())
  )
    return "no_workshop";
}

/** Bounded fresh reads, individually classified. A tenant/ID mismatch is never rendered. */
export async function readPrintSelection(
  brandId: string,
  selection: readonly PrintSelection[],
  read: (brandId: string, id: string) => Promise<OrderDetail>,
): Promise<Array<{ selection: PrintSelection; order?: OrderDetail }>> {
  if (selection.length > PRINT_TOGETHER_MAX) throw new Error("Print batch limit exceeded");
  const result: Array<{ selection: PrintSelection; order?: OrderDetail }> = [];
  for (let i = 0; i < selection.length; i += AT_ONCE) {
    const batch = selection.slice(i, i + AT_ONCE);
    const settled = await Promise.allSettled(
      batch.map(async (item) => (item.visible ? read(brandId, item.id) : undefined)),
    );
    result.push(
      ...batch.map((item, index) => {
        const response = settled[index];
        const order = response.status === "fulfilled" ? response.value : undefined;
        return {
          selection: item,
          order: order?.id === item.id && order.brand_id === brandId ? order : undefined,
        };
      }),
    );
  }
  return result;
}

export function batchPrintPlan<T>(
  reads: Awaited<ReturnType<typeof readPrintSelection>>,
  kind: PrintKind,
  make: (order: OrderDetail) => T | null,
): { entries: PrintEntry[]; documents: T[] } {
  const entries: PrintEntry[] = [];
  const documents: T[] = [];
  for (const { selection, order } of reads) {
    const item = { ...selection, invoiceNumber: order?.invoice_number ?? selection.invoiceNumber };
    let skip = !selection.visible
      ? ("filtered" as const)
      : !order
        ? ("unavailable" as const)
        : printSkip(order, kind);
    if (!skip && order) {
      const document = make(order);
      if (document !== null) documents.push(document);
      else skip = kind === "thermal_receipts" ? "invalid_totals" : "no_workshop";
    }
    entries.push({ ...item, skip });
  }
  return { entries, documents };
}
