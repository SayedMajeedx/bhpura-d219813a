import { getOrderCustomerName } from "@/lib/order-customer-snapshot";
import type { OrderNumberFormat } from "@/lib/order-number";
import type { OrderDetail } from "@/lib/data/orders";
import { orderItemFromRow } from "./order-editor";
import { toLineRevisions } from "@/lib/data/orders/line-revisions";
import { sheetPieces, type JobSheetArgs, type JobSheetProduct } from "./job-sheet";

/** One order's job sheet for a print of several; null when it has nothing for the workshop. */
export function orderJobSheet({
  order,
  products,
  lang,
  brand,
  workshop,
  numberFormat,
  brandAddons,
  storeVertical,
}: {
  order: OrderDetail;
  products: readonly JobSheetProduct[];
  lang: "ar" | "en";
  brand: string;
  workshop: string;
  numberFormat?: OrderNumberFormat | null;
  brandAddons?: unknown[] | null;
  storeVertical?: string | null;
}): JobSheetArgs | null {
  const read = sheetPieces((order.order_items ?? []).map(orderItemFromRow), products, {
    lang,
    brandAddons,
    storeVertical,
    revisions: toLineRevisions(order.line_revisions),
    orderDate: order.order_date ?? null,
  });
  if (read.lang === "both" || read.pieces.length === 0) return null;
  return {
    brand,
    orderNumber: order.invoice_number ?? order.id.slice(0, 8),
    numberFormat,
    orderDate: order.order_date,
    customerName: getOrderCustomerName(order) || null,
    orderNote: order.notes ?? null,
    where: null,
    lang: read.lang,
    workshop,
    pieces: read.pieces,
  };
}
