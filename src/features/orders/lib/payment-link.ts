import { isPrepaidMethod, orderClosed, type StageOrder } from "@/lib/order-stage-rules";
import { orderNumberLabel, orderNumberText, type OrderNumberFormat } from "@/lib/order-number";

/**
 * The link a customer pays an order on (`/<store>/pay/<token>`): the store's BenefitPay details,
 * the amount and their receipt, which the team checks like any transfer. Offered while the order
 * waits for a transfer, or before anything says how it is paid (an order staff typed in). The
 * page asks the database itself (`order_payment_link_due`); this only decides whether to offer it.
 */
export function offersPaymentLink(
  order: StageOrder & {
    public_invoice_token?: string | null;
    benefit_receipt_key?: string | null;
    gift_card_paid?: number | string | null;
  },
  settings: { benefit_enabled?: boolean | null } | null | undefined,
): boolean {
  if (!order.public_invoice_token || !settings?.benefit_enabled) return false;
  if (orderClosed(order) || order.benefit_receipt_key) return false;
  if (Number(order.total ?? 0) <= 0) return false;
  if (String(order.payment_status ?? "").toLowerCase() === "paid") return false;
  if (Number(order.advance_paid ?? 0) > Number(order.gift_card_paid ?? 0) + 0.0005) return false;
  return true;
}

/** Cash on delivery is not waiting for a transfer: the link is there, not the page's main thing. */
export function waitsForTransfer(order: StageOrder): boolean {
  return !order.payment_method || isPrepaidMethod(order.payment_method);
}

export function paymentLinkMessage({
  lang,
  storeName,
  customerName,
  invoiceNumber,
  numberFormat,
  url,
}: {
  lang: "ar" | "en";
  storeName: string;
  customerName?: string | null;
  invoiceNumber: number | string;
  numberFormat?: OrderNumberFormat | null;
  url: string;
}): string {
  const name = (customerName ?? "").trim();
  return (
    lang === "ar"
      ? [
          name ? `مرحباً ${name}،` : "مرحباً،",
          `رابط دفع الطلب رقم ${orderNumberText(invoiceNumber, numberFormat)} من ${storeName}: المبلغ وبيانات البنفت ومكان إرفاق الإيصال:`,
          url,
          "شكراً لك.",
        ]
      : [
          name ? `Hello ${name},` : "Hello,",
          `Here is the payment link for your order ${orderNumberLabel(invoiceNumber, numberFormat)} from ${storeName}: the amount, the BenefitPay details and where to attach the receipt:`,
          url,
          "Thank you.",
        ]
  ).join("\n");
}
