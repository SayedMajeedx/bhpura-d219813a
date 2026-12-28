import { formatOrderStatus } from "@/lib/format";
import { getOrderCustomerName, getOrderCustomerPhone } from "@/lib/order-customer-snapshot";
import type { ThermalArgs } from "@/lib/thermal-print";
import type { OrderNumberFormat } from "@/lib/order-number";
import type { Order, OrderItem } from "@/features/orders/types";
import type { useT } from "@/lib/i18n";
import type { orderTotals } from "./order-editor";

type ReceiptSettings = OrderNumberFormat & {
  business_name?: string | null;
  footer_note?: string | null;
};

export function thermalReceiptArgs(input: {
  order: Order;
  items: readonly OrderItem[];
  t: ReturnType<typeof useT>;
  lang: "ar" | "en";
  settings: ReceiptSettings | null;
  products: ReadonlyArray<{ id: string }>;
  brandAddons: ThermalArgs["brandAddons"];
  storeVertical: ThermalArgs["storeVertical"];
  totals: Pick<
    ReturnType<typeof orderTotals>,
    "subtotal" | "discount" | "taxAmount" | "shipping" | "total"
  >;
  currency: string;
}): ThermalArgs {
  const { order, items, t, lang, products, brandAddons, storeVertical, totals, currency } = input;
  const settings = input.settings ?? {};
  const LEGACY_BRAND_NAMES = new Set(["Abaya Atelier", "أباية أتيليه"]);
  const rawBrand = (settings.business_name ?? "").trim();
  const brand =
    !rawBrand || LEGACY_BRAND_NAMES.has(rawBrand) ? (lang === "ar" ? "بوتيك" : "Boutq") : rawBrand;

  const paymentLabel = order.payment_method ? t(`payment.${order.payment_method}`) : "";
  const statusLabel = formatOrderStatus(order.status, order.fulfillment_method, lang);

  return {
    brand,
    invoiceNumber: order.invoice_number,
    numberFormat: input.settings,
    orderDate: order.order_date,
    status: statusLabel,
    customerName: getOrderCustomerName(order) || null,
    customerPhone: getOrderCustomerPhone(order) || null,
    paymentMethod: paymentLabel || null,
    items: items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unit_price: i.unit_price,
      customization_total: i.customization_total,
      line_total: i.line_total,
      customizations: i.customizations,
      selected_variant: i.selected_variant,
      custom_field_values: i.custom_field_values,
      product: products.find((p) => p.id === i.product_id),
    })),
    brandAddons: brandAddons,
    storeVertical: storeVertical,
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxRate: Number(order.tax_rate ?? 0),
    taxAmount: totals.taxAmount,
    shipping: totals.shipping,
    total: totals.total,
    currency,
    lang,
    labels: {
      receipt: t("orders.printReceipt"),
      invoiceNumber: t("orders.invoice") + " #",
      date: t("orders.date"),
      status: t("orders.status"),
      payment: t("orderDetail.paymentMethod"),
      customer: t("orderDetail.customer"),
      item: t("orderDetail.description"),
      qty: t("orderDetail.qty"),
      price: t("orderDetail.unitPrice"),
      total: t("orderDetail.total"),
      subtotal: t("orderDetail.subtotal"),
      discount: t("orderDetail.discount"),
      vat: t("orderDetail.vat"),
      shipping: t("orderDetail.shipping"),
      grandTotal: t("orderDetail.grandTotal"),
      thankYou:
        settings.footer_note?.trim() ||
        (lang === "ar" ? "شكراً لتسوّقكم معنا" : "Thank you for your order"),
    },
    footerNote: null,
  };
}

/** A batch reprints the saved financial facts; it never recalculates a historical invoice. */
export function savedReceiptTotals(order: Order) {
  const raw = [
    order.subtotal,
    order.discount,
    order.tax_amount,
    order.shipping,
    order.total,
    order.tax_rate,
  ];
  if (raw.some((value) => value == null || !Number.isFinite(Number(value)) || Number(value) < 0))
    return null;
  return {
    subtotal: Number(order.subtotal),
    discount: Number(order.discount),
    taxAmount: Number(order.tax_amount),
    shipping: Number(order.shipping),
    total: Number(order.total),
  };
}
