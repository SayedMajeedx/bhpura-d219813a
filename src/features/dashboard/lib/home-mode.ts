import { getOrderWorkflow, type OrderWorkflowInput } from "@/lib/order-workflow";
import { orderWaiting } from "@/features/orders/lib/order-card";
import { receiptOnTop } from "@/features/orders/lib/transfer-approval";
import type { AttentionKind } from "@/features/dashboard/lib/dashboard-today";
import {
  figuresOf,
  productFiguresFrom,
  productNeedsAttention,
  salesByVariantFrom,
  variantsByProductFrom,
} from "@/features/inventory/lib/product-list";
import type { Product, Variant } from "@/features/inventory/types";
import type { StoreModules } from "@/lib/store-profile";

/**
 * Which home a member of staff opens on (part B of `docs/offers-overview-and-staff-homes-plan.md`,
 * the ease-of-use review of 2026-11-28). One address, `/admin/b/<store>/dashboard`, whose content
 * follows the person: the owner's dashboard for admins and for staff who see the finances (they
 * need the figures), and "Today's work" for everyone else: their orders, stock and customers
 * first, with no money figure and no finance read.
 */

export type HomeMode = "owner" | "work";

type Caller = {
  role?: string | null;
  permissions?: readonly string[] | null;
  /** A member who is not active is given nothing (the profile's own rule). */
  status?: string | null;
};

const ADMIN_ROLES = new Set(["admin", "brand_admin", "super_admin"]);

/** The home a person opens on: admins and finance staff the dashboard, everyone else their work. */
export function homeMode(caller: Caller | null | undefined): HomeMode {
  if (!caller || (caller.status != null && caller.status !== "active")) return "work";
  if (ADMIN_ROLES.has(caller.role ?? "")) return "owner";
  return (caller.permissions ?? []).includes("view_financials") ? "owner" : "work";
}

/** A part of "Today's work", in the order the page draws them. */
export type WorkSection =
  "attention" | "waiting" | "transfers" | "pieces" | "stock" | "clients" | "reviews" | "bookings";

/**
 * The parts of "Today's work" a person gets, in order, from what they may do and what the store
 * uses: orders work needs `manage_orders`, stock `manage_inventory` (in a store that keeps stock),
 * customers and review requests `manage_customers`; the pieces for the workshop and the bookings
 * only in a store with those modules. Each is still left out on the page while it holds nothing.
 */
export function workSections(
  permissions: readonly string[],
  modules: Partial<StoreModules> | null | undefined,
): WorkSection[] {
  const may = (permission: string) => permissions.includes(permission);
  const orders = may("manage_orders");
  const stock = may("manage_inventory") && modules?.stock !== false;
  const sections: WorkSection[] = [];
  if (attentionKinds(permissions).length > 0) sections.push("attention");
  if (orders) sections.push("waiting", "transfers");
  if (orders && modules?.made_to_order) sections.push("pieces");
  if (stock) sections.push("stock");
  if (may("manage_customers")) sections.push("clients", "reviews");
  if (orders && modules?.bookings) sections.push("bookings");
  return sections;
}

/** The lines of the attention list a person may act on: orders work, or stock. */
export function attentionKinds(permissions: readonly string[]): AttentionKind[] {
  const kinds: AttentionKind[] = [];
  if (permissions.includes("manage_orders")) kinds.push("appointments", "prepare", "returns");
  if (permissions.includes("manage_inventory")) kinds.push("low_stock");
  return kinds;
}

/** The counts with what the person may not act on set to nothing (so the line is left out). */
export function attentionCountsFor(
  counts: Record<AttentionKind, number>,
  permissions: readonly string[],
): Record<AttentionKind, number> {
  const allowed = new Set(attentionKinds(permissions));
  return {
    appointments: allowed.has("appointments") ? counts.appointments : 0,
    prepare: allowed.has("prepare") ? counts.prepare : 0,
    returns: allowed.has("returns") ? counts.returns : 0,
    low_stock: allowed.has("low_stock") ? counts.low_stock : 0,
  };
}

type WorkOrder = OrderWorkflowInput & {
  id: string;
  created_at?: string | null;
  updated_at?: string | null;
  stage_changed_at?: string | null;
  benefit_receipt_key?: string | null;
};

/**
 * The open orders that have waited on the team two days or more (`orderWaiting`, from when their
 * stage last moved), the longest first, at most `limit`.
 */
export function waitingOrders<O extends WorkOrder>(
  orders: readonly O[],
  options: { now: Date; productionStages: boolean; limit?: number },
): Array<{ order: O; days: number; late: boolean }> {
  return orders
    .map((order) => ({ order, waiting: orderWaiting(order, options) }))
    .filter((row): row is { order: O; waiting: NonNullable<typeof row.waiting> } => !!row.waiting)
    .sort((a, b) => b.waiting.days - a.waiting.days)
    .slice(0, options.limit ?? 5)
    .map(({ order, waiting }) => ({ order, days: waiting.days, late: waiting.late }));
}

/** How many transfer receipts wait for a person to check them (`receiptOnTop`, the order's own rule). */
export function transfersToCheck(orders: readonly WorkOrder[]): number {
  return orders.filter((order) => receiptOnTop(order)).length;
}

/** How many orders' next step is the workshop (a made-to-order piece still to send). */
export function ordersForWorkshop(orders: readonly WorkOrder[]): number {
  return orders.filter((order) => {
    const workflow = getOrderWorkflow(order, { productionStages: true });
    return !workflow.terminal && workflow.nextAction === "send_to_tailor";
  }).length;
}

/**
 * How many products the inventory's "Needs attention" tab holds, by its own rule
 * (`productNeedsAttention`, the list's figures). A missing cost is not counted: staff on this
 * home do not see costs, as the inventory leaves it out for them.
 */
export function productsNeedingAttention({
  products,
  variants,
  salesHistory,
  lowStockUnits,
  pricesMatter,
}: {
  products: readonly Product[];
  variants: readonly Variant[];
  salesHistory: readonly unknown[];
  lowStockUnits: number;
  pricesMatter: boolean;
}): number {
  const figures = productFiguresFrom(
    [...products],
    variantsByProductFrom([...variants]),
    salesByVariantFrom([...salesHistory]),
  );
  return products.filter((product) => {
    const { stock, weeklySales, lowestPrice } = figuresOf(figures, product.id);
    return productNeedsAttention(product, {
      stock,
      weeklySales,
      lowStockUnits,
      lowestPrice,
      pricesMatter,
      missingCost: false,
    });
  }).length;
}

/**
 * What the Team page says each member opens on, so an owner knows why a member's home looks
 * different: "Opens on: Today's work (orders, stock)", or the dashboard.
 */
export function homeModeLabel(
  mode: HomeMode,
  permissions: readonly string[],
  lang: "ar" | "en",
  role?: string | null,
): string {
  const ar = lang === "ar";
  if (role === "courier") return ar ? "يفتح على: التوصيلات" : "Opens on: Deliveries";
  if (mode === "owner") return ar ? "يفتح على: لوحة التحكم" : "Opens on: Dashboard";
  const parts = [
    permissions.includes("manage_orders") ? (ar ? "الطلبات" : "orders") : null,
    permissions.includes("manage_inventory") ? (ar ? "المخزون" : "stock") : null,
    permissions.includes("manage_customers") ? (ar ? "العملاء" : "customers") : null,
  ].filter(Boolean);
  const what = parts.length ? ` (${parts.join(ar ? "، " : ", ")})` : "";
  return ar ? `يفتح على: عمل اليوم${what}` : `Opens on: Today's work${what}`;
}
