import {
  checkoutScope,
  clearCheckout,
  readCheckout,
  writeCheckout,
} from "@/features/checkout/lib/checkout-session";
import { browserOnline } from "@/lib/browser-connectivity";
import { useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { uploadBenefitReceipt } from "@/lib/benefit-receipt";
import {
  checkoutAttribution,
  recordCheckoutProgress,
  trackStorefrontEvent,
} from "@/lib/storefront-analytics";
import { linkCheckoutVisit } from "@/lib/campaign-attribution.functions";
import { problemFromFailure } from "@/lib/checkout-progress";
import { redeemLoyaltyForOrder } from "@/lib/loyalty-checkout.functions";
import { redeemGiftCardAtCheckout } from "@/lib/gift-card-checkout.functions";
import { recordReferralAtCheckout } from "@/lib/referral-checkout.functions";
import { forgetReferral, readReferral } from "@/lib/referral-link";
import type { GiftOrderPayload } from "@/lib/gift-order";
import { markCartRecoveredOnOrder } from "@/lib/abandoned-carts.functions";
import type { ShippingZone } from "@/lib/shipping";
import type {
  AppliedPromo,
  CheckoutForm,
  Fulfillment,
  PaymentMethod,
  Storefront,
} from "@/features/checkout/types";
import { checkoutFormProblem } from "@/features/checkout/lib/checkout-validation";
import { requestCardCharge } from "@/features/checkout/lib/card-charge";
import { placeOrderFailure, placeStorefrontOrderArgs } from "@/features/checkout/lib/place-order";
import { placeStorefrontOrder, recordOrderWhatsappOptIn } from "@/lib/data/checkout";
import { bookingOfCart } from "@/lib/bookings/cart";
import { confirmationFromCart, confirmationSearch } from "@/lib/bookings/confirmation";

/**
 * Place order: validate, place the order once (a retried card payment reuses
 * the order), redeem and award loyalty points, mark the recovered cart, then
 * go to the card gateway or the thank-you page.
 */
export function usePlaceOrder({
  brand,
  session,
  cart,
  grandTotal,
  shipping,
  currency,
  lang,
  t,
  clearCart,
  form,
  acceptedTerms,
  saveToProfile,
  whatsappOrderUpdates,
  isGift,
  giftRecipient,
  giftMessage,
  gift = null,
  fulfillment,
  selectedDestination,
  home,
  selectedCountryCode,
  selectedZone,
  method,
  benefitReceipt,
  branches,
  branchId,
  partnerId = "",
  digitalChannel,
  digitalContact,
  appliedPromo,
  setAppliedPromo,
  customerId,
  effectiveRedeemedPoints,
  cartSessionId,
  paymentErrorState,
  payInFull = false,
  requestedTime = null,
  marketingConsent = false,
  giftCardCode = null,
  giftCardCoversNow = false,
  showProblems = () => false,
}: {
  brand: Pick<Storefront["brand"], "id" | "slug">;
  session: Storefront["session"];
  cart: Storefront["cart"];
  grandTotal: number;
  shipping: number;
  currency: string;
  lang: Storefront["lang"];
  t: Storefront["t"];
  clearCart: Storefront["clearCart"];
  form: CheckoutForm;
  acceptedTerms: boolean;
  saveToProfile: boolean;
  whatsappOrderUpdates: boolean;
  isGift: boolean;
  giftRecipient: string;
  giftMessage: string;
  /** The gift order as the order builder takes it (`giftPayload`). */
  gift?: GiftOrderPayload | null;
  fulfillment: Fulfillment;
  selectedDestination: string;
  /** The store's own country (`homeCountryOf`). */
  home?: string;
  selectedCountryCode: string;
  selectedZone: ShippingZone | undefined;
  method: PaymentMethod | "";
  benefitReceipt: File | null;
  branches: readonly unknown[];
  branchId: string;
  /** A partner's shop to collect at, instead of a branch. */
  partnerId?: string;
  digitalChannel: "email" | "whatsapp";
  digitalContact: string;
  appliedPromo: AppliedPromo | null;
  setAppliedPromo: (promo: AppliedPromo | null) => void;
  customerId: string | null;
  effectiveRedeemedPoints: number;
  cartSessionId: string;
  paymentErrorState: { status: string; orderId: string } | null;
  /** The shopper chose to pay the whole total now instead of only the advance. */
  payInFull?: boolean;
  /**
   * The day and time picked, when the store's delivery schedule applies (`useDeliveryTime`); its
   * `missing` says what is still to pick before the order can be placed.
   */
  requestedTime?: { date: string | null; slot: string | null; missing: string | null } | null;
  /** The shopper's yes to the store's offers, kept on their customer record. */
  marketingConsent?: boolean;
  /** A gift card the shopper applied (`useCheckoutGiftCard`): it pays once the order is placed. */
  giftCardCode?: string | null;
  /** The card pays all that would be asked now: no transfer receipt is asked for. */
  giftCardCoversNow?: boolean;
  /** Marks what is missing on its fields and goes to the first (`useFieldMarks`). */
  showProblems?: () => boolean;
}) {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const submit = async () => {
    if (inFlight.current) return;
    if (!browserOnline()) {
      toast.error(
        t(
          "لا يوجد اتصال بالإنترنت. أعد الاتصال ثم حاول مرة أخرى.",
          "You are offline. Reconnect and try again.",
        ),
      );
      return;
    }
    const formProblem = checkoutFormProblem({
      form,
      fulfillment,
      acceptedTerms,
      selectedCountryCode,
      home,
      method,
      benefitReceipt,
      branches,
      branchId,
      partnerId,
      digitalChannel,
      digitalContact,
      appointment: Boolean(bookingOfCart(cart)),
      receiptRequired: !giftCardCoversNow,
      t,
    });
    // "Place order" pressed: the store's checkout report counts what stopped it, if anything.
    recordCheckoutProgress(
      4,
      formProblem?.code ?? (requestedTime?.missing ? "delivery_time" : null),
    );
    const stopped = formProblem?.message ?? requestedTime?.missing;
    if (stopped) {
      // Said on the field itself; a note only for what has no place of its own to say it.
      if (!showProblems()) toast.error(stopped);
      return;
    }
    const customerEmail = form.email.trim();
    inFlight.current = true;
    setSubmitting(true);
    try {
      const scope = checkoutScope(brand.id, session?.user?.id);
      let orderId = paymentErrorState?.orderId;
      let confirmationToken: string | null | undefined = null;
      let giftCoveredAll = false;

      // Paying again pays the order already placed, proven by the token this tab kept for it. A
      // payment that failed usually cancelled that order, and another tab cannot prove it: then
      // the order is placed afresh.
      const again = method === "card" ? paymentErrorState?.orderId : undefined;
      const keptToken =
        again && readCheckout(scope, "pending_order") === again
          ? readCheckout(scope, "pending_token")
          : null;
      const resumed =
        again && (keptToken || paymentErrorState?.status !== "failed")
          ? await requestCardCharge({
              orderId: again,
              brandId: brand.id,
              confirmationToken: keptToken,
            })
          : null;
      if (resumed?.kind === "redirect") {
        window.location.href = resumed.url;
        return;
      }
      if (again && resumed?.kind === "settled") {
        orderId = again;
        giftCoveredAll = true;
      } else {
        const benefitReceiptId =
          method === "benefit" && benefitReceipt
            ? await uploadBenefitReceipt(brand.id, benefitReceipt)
            : null;
        const placed = await placeStorefrontOrder(
          placeStorefrontOrderArgs({
            brand,
            form,
            customerEmail,
            selectedDestination,
            home,
            selectedCountryCode,
            selectedZone,
            session,
            saveToProfile,
            cart,
            method,
            isGift,
            giftRecipient,
            giftMessage,
            gift,
            fulfillment,
            branchId,
            partnerId,
            digitalChannel,
            digitalContact,
            appliedPromo,
            benefitReceiptId,
            shipping,
            lang,
            idempotencyKey,
            payInFull,
            requestedTime,
            marketingConsent,
          }),
          bookingOfCart(cart),
        );
        orderId = placed.orderId;
        confirmationToken = placed.confirmationToken;
        // Attribution is optional and cannot block checkout or payment.
        if (orderId && confirmationToken) {
          const attributionOrderId = String(orderId);
          const attributionToken = String(confirmationToken);
          let deadline: ReturnType<typeof setTimeout> | undefined;
          try {
            const link = async () => {
              const sessionId = await checkoutAttribution(brand.slug);
              if (sessionId)
                await linkCheckoutVisit({
                  data: {
                    orderId: attributionOrderId,
                    brandId: brand.id,
                    sessionId,
                    confirmationToken: attributionToken,
                  },
                });
            };
            await Promise.race([
              link(),
              new Promise<void>((resolve) => {
                deadline = setTimeout(resolve, 1500);
              }),
            ]);
          } catch {
            // A missed analytics link is not an order failure.
          } finally {
            clearTimeout(deadline);
          }
        }

        if (whatsappOrderUpdates && orderId && confirmationToken) {
          const recorded = await recordOrderWhatsappOptIn(orderId, confirmationToken);
          if (!recorded) {
            console.warn("[checkout] WhatsApp order-update consent could not be recorded");
          }
        }

        // 1. Loyalty redemption: the server takes the points and lowers the order's own total
        // before any payment is asked for. If it cannot, the shopper is told, because the order
        // then costs what it did before the points.
        if (effectiveRedeemedPoints > 0 && customerId && orderId && session) {
          const notApplied = () =>
            toast.warning(
              t(
                "تعذّر تطبيق خصم النقاط، وإجمالي الطلب بدونه.",
                "Your points could not be applied: the order total does not include the points discount.",
              ),
            );
          try {
            const redeemed = await redeemLoyaltyForOrder({
              data: { orderId: String(orderId), points: effectiveRedeemedPoints },
            });
            if (!redeemed.applied) notApplied();
          } catch (ptsErr) {
            console.warn("Points redemption error:", ptsErr);
            notApplied();
          }
        }

        // 2. Gift card: after the points (which lower the total), before any other payment. The
        // database takes at most its balance and what is owed; the card charge and the transfer
        // approval then ask only for what it leaves. If it cannot, the shopper is told: the
        // order then costs what it shows without the card.
        if (giftCardCode && orderId && confirmationToken) {
          const notTaken = () =>
            toast.warning(
              t(
                "تعذّر استخدام بطاقة الهدية، والطلب يُدفع بدونها.",
                "The gift card could not be used: the order is paid without it.",
              ),
            );
          try {
            const taken = await redeemGiftCardAtCheckout({
              data: {
                orderId: String(orderId),
                brandId: brand.id,
                confirmationToken: String(confirmationToken),
                code: giftCardCode,
              },
            });
            if (!taken.applied) notTaken();
            else giftCoveredAll = taken.owed <= 0;
          } catch (giftErr) {
            console.warn("Gift card redemption error:", giftErr);
            notTaken();
          }
        }

        // The order's points are the database's: it gives them when the order is completed or
        // paid, whoever placed it, and takes them back if it is undone (migration 20261014110000).

        // A friend's referral link this browser came with: recorded on a new customer's first
        // order (the database refuses the rest). It never stops the order.
        const referralCode = readReferral(brand.slug, Date.now());
        if (referralCode && orderId && confirmationToken) {
          try {
            const { result } = await recordReferralAtCheckout({
              data: {
                orderId: String(orderId),
                brandId: brand.id,
                confirmationToken: String(confirmationToken),
                code: referralCode,
              },
            });
            if (result !== "FAILED") forgetReferral(brand.slug);
          } catch (referralErr) {
            console.warn("Referral record error:", referralErr);
          }
        }

        // 3. Mark cart recovered
        if (orderId) {
          try {
            await markCartRecoveredOnOrder({
              brandId: brand.id,
              orderId: String(orderId),
              customerId: customerId || undefined,
              sessionId: cartSessionId,
              guestEmail: form.email || undefined,
              guestPhone: form.phone || undefined,
            });
          } catch (cartRecoverErr) {
            console.warn("Cart recovery mark error:", cartRecoverErr);
          }
        }
      }
      const purchasePayload = {
        transaction_id: String(orderId ?? ""),
        currency,
        value: Number(grandTotal.toFixed(3)),
        shipping: Number(shipping.toFixed(3)),
        coupon: appliedPromo?.code ?? undefined,
        items: cart.map((item) => ({
          item_id: item.product_id,
          item_name: item.name,
          price: item.price,
          quantity: item.qty,
        })),
      };
      if (method === "card" && orderId) {
        writeCheckout(scope, "pending_order", String(orderId));
        if (confirmationToken) writeCheckout(scope, "pending_token", String(confirmationToken));
      }
      if (method !== "card" && orderId) {
        void trackStorefrontEvent("purchase", purchasePayload, String(orderId));
      }
      // If they chose to pay via Card, redirect to payment gateway (unless a gift card paid it all)
      if (method === "card" && !giftCoveredAll) {
        const toastId = toast.loading(
          t("جاري تحويلك لبوابة الدفع...", "Redirecting you to the payment gateway..."),
        );
        try {
          const charge = await requestCardCharge({
            orderId: String(orderId),
            brandId: brand.id,
            confirmationToken,
          });
          if (charge.kind === "closed") throw new Error("Failed to initiate card payment.");
          toast.dismiss(toastId);
          // Settled: a gift card paid all the charge would have asked for, so nothing goes to
          // the gateway and the order is placed.
          if (charge.kind === "redirect") {
            window.location.href = charge.url;
            return;
          }
        } catch (paymentErr: any) {
          toast.dismiss(toastId);
          throw new Error(paymentErr.message || "Failed to initiate payment gateway.");
        }
      }

      toast.success(t("تم استلام طلبك!", "Order placed!"));
      if (method !== "card") clearCheckout(scope);
      // The appointment goes to the thank-you page with the order (the cart empties first).
      const cartBooking = bookingOfCart(cart);
      clearCart();
      await navigate({
        to: "/$slug/thank-you/$orderId",
        params: { slug: brand.slug, orderId: String(orderId ?? "") },
        search: {
          fulfillment,
          channel: fulfillment === "digital" ? digitalChannel : "email",
          ...(cartBooking ? confirmationSearch(confirmationFromCart(cartBooking)) : {}),
          ...(requestedTime?.date
            ? {
                for: requestedTime.date,
                ...(requestedTime.slot ? { slot: requestedTime.slot } : {}),
              }
            : {}),
        },
      });
    } catch (e: any) {
      const failure = placeOrderFailure(String(e?.message ?? e), t);
      recordCheckoutProgress(4, problemFromFailure(String(e?.message ?? e)));
      if (failure.clearPromo) setAppliedPromo(null);
      toast.error(failure.message);
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return { submitting, submit };
}
