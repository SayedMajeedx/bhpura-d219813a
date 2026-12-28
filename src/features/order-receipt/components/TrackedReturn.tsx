import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomerReturnRequestModal } from "@/components/storefront/CustomerReturnRequestModal";
import { returnOpen, type OrderReceipt } from "@/features/order-receipt/lib/order-receipt";
import { RETURN_STATUS_CONFIG, type ReturnStatus } from "@/lib/returns.types";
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
  const requests = receipt.returnRequests ?? [];
  const canRequest =
    returns &&
    returnOpen(returns, Date.now()) &&
    (returns.eligibleLines ? returns.eligibleLines.length > 0 : returns.asked === 0);
  if (!canRequest && !requests.length && sent === null) return null;

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
      {requests.map((request) => {
        const status = RETURN_STATUS_CONFIG[request.status as ReturnStatus];
        return (
          <p key={request.number} className="flex flex-wrap justify-between gap-2 text-sm">
            <bdi dir="ltr">{request.number}</bdi>
            <span>
              {status
                ? ar
                  ? status.labelAr
                  : status.labelEn
                : ar
                  ? "طلب إرجاع"
                  : "Return request"}
            </span>
          </p>
        );
      })}
      {sent !== null && (
        <p role="status" className="text-sm">
          {ar
            ? "تم إرسال طلب الإرجاع. يرجى إعادة تتبع الطلب للاطلاع على آخر حالة."
            : "Return request submitted. Track the order again to see its latest status."}{" "}
          <bdi dir="ltr">{sent}</bdi>
        </p>
      )}
      {canRequest && sent === null && returns && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {ar
                ? `الإرجاع أو الاستبدال خلال ${countOf(returns.days, "day", "ar")} من الاستلام.`
                : `Returns and exchanges within ${countOf(returns.days, "day", "en")} of delivery.`}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => setOpen(true)}
            >
              <RotateCcw className="me-2 size-4" aria-hidden="true" />
              {ar ? "طلب إرجاع أو استبدال" : "Return or exchange"}
            </Button>
          </div>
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
                line.id &&
                (!returns.eligibleLines ||
                  returns.eligibleLines.some((eligible) => eligible.id === line.id))
                  ? [
                      {
                        id: line.id,
                        quantity:
                          returns.eligibleLines?.find((eligible) => eligible.id === line.id)
                            ?.quantity ?? line.quantity,
                        product_id: line.product_id,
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
        </>
      )}
    </div>
  );
}
