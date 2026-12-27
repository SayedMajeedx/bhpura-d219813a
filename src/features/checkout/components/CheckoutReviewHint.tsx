import type { Storefront } from "@/features/checkout/types";

/** A disabled checkout button must still tell the shopper what to do and let them get there. */
export function CheckoutReviewHint({
  hint,
  offline = false,
  review,
  noFulfillment,
  noPayment,
  t,
}: {
  hint: string | null;
  offline?: boolean;
  review?: () => boolean;
  noFulfillment: boolean;
  noPayment: boolean;
  t: Storefront["t"];
}) {
  if (offline)
    return (
      <p role="status" className="text-xs font-medium text-muted-foreground">
        {t("أعد الاتصال بالإنترنت لإكمال طلبك.", "Reconnect to complete your order.")}
      </p>
    );
  if (noFulfillment || noPayment) {
    return (
      <p role="status" className="text-xs font-medium text-muted-foreground">
        {noFulfillment
          ? t(
              "لا تتوفر طريقة استلام لهذا الطلب حالياً",
              "No fulfillment option is currently available for this order",
            )
          : t(
              "لا تتوفر طريقة دفع لهذا الطلب حالياً",
              "No payment method is currently available for this order",
            )}
      </p>
    );
  }
  if (!hint && !review) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
      {hint && (
        <p role="status" className="font-medium">
          {hint}
        </p>
      )}
      {review && (
        <button
          type="button"
          onClick={() => review()}
          className="min-h-8 font-semibold text-foreground underline underline-offset-2"
        >
          {t("راجع البيانات المطلوبة", "Review required details")}
        </button>
      )}
    </div>
  );
}
