import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomerReturnRequestModal } from "@/components/storefront/CustomerReturnRequestModal";
import { returnOpen, type OrderReceipt } from "@/features/order-receipt/lib/order-receipt";
import { countOf } from "@/lib/arabic-count";
import { orderLineName } from "@/lib/order-line-name";
import { requestTrackedReturn } from "@/lib/order-receipt.functions";

/**
 * Asking for a return with no account: the order's number and phone, which opened the tracking
 * page, are what the server checks. Offered once the order was handed over, while the store's
 * days last, in a store that wrote a return policy.
 */
export function TrackedReturn({
  receipt,
  store,
  opened,
  lang,
}: {
  receipt: OrderReceipt;
  store: { id: string; slug: string };
  /** The number and phone the order was opened with. */
  opened: { number: string; phone: string };
  lang: "ar" | "en";
}) {
  const ar = lang === "ar";
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const returns = receipt.returns;
  if (!returns || !returnOpen(returns, Date.now())) return null;

  if (sent !== null || returns.asked > 0) {
    return (
      <p role="status" className="rounded-2xl border border-border bg-card p-4 text-sm">
        {ar
          ? "وصل طلب الإرجاع إلى المتجر، وسيتواصل معك بخصوصه."
          : "The store has your return request and will be in touch about it."}
        {sent && (
          <bdi dir="ltr" className="ms-1 font-semibold">
            {sent}
          </bdi>
        )}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        {ar
          ? `الإرجاع أو الاستبدال خلال ${countOf(returns.days, "day", "ar")} من الاستلام.`
          : `Returns and exchanges within ${countOf(returns.days, "day", "en")} of delivery.`}
      </p>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => setOpen(true)}>
        <RotateCcw className="me-2 size-4" aria-hidden="true" />
        {ar ? "طلب إرجاع أو استبدال" : "Return or exchange"}
      </Button>
      <CustomerReturnRequestModal
        open={open}
        onOpenChange={setOpen}
        brandId={store.id}
        isAr={ar}
        onSuccess={() => undefined}
        order={{
          id: "tracked",
          invoice_number: receipt.invoiceNumber,
          currency: receipt.currency,
          created_at: receipt.createdAt,
          delivered_at: returns.handedOverAt,
          status: "completed",
          subtotal: receipt.subtotal,
          discount: receipt.discount,
          tax_amount: receipt.tax,
          total: receipt.total,
          order_items: receipt.lines.flatMap((line) =>
            line.id
              ? [
                  {
                    id: line.id,
                    quantity: line.quantity,
                    unit_price: line.unit_price,
                    description: orderLineName(line, lang),
                  },
                ]
              : [],
          ),
        }}
        send={async (request) => {
          const result = await requestTrackedReturn({
            data: {
              slug: store.slug,
              ...opened,
              lines: request.items.map((l) => ({ id: l.order_item_id, quantity: l.quantity })),
              reason: request.reason,
              details: request.reasonDetails,
              compensation: request.preferredCompensation,
            },
          });
          if (result.ok) {
            setSent(result.number);
            return { success: true, returnNumber: result.number };
          }
          const code = {
            limited: "LIMITED",
            late: "RETURN_WINDOW_EXPIRED",
            asked: "EXCEEDS_PURCHASED_QUANTITY",
            failed: "FAILED",
          }[result.code];
          return { success: false, error: code };
        }}
      />
    </div>
  );
}
