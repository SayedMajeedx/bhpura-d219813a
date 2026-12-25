import { countryName, DEFAULT_HOME_COUNTRY } from "@/lib/home-country";
import { getCountryByCode, type ShippingZone } from "@/lib/shipping";
import { giftOrderNote } from "@/lib/gift-order-note";
import { giftRefusal, type GiftOrderPayload } from "@/lib/gift-order";
import { bookingErrorMessage } from "@/lib/bookings/errors";
import type {
  AppliedPromo,
  CheckoutForm,
  Fulfillment,
  PaymentMethod,
  Storefront,
} from "@/features/checkout/types";

/**
 * The `place_storefront_order` arguments: the customer and address (the
 * country goes in front of the label for international orders), the lines,
 * notes with the gift note on top, fulfillment details, promo, receipt and
 * the shipping zone label.
 */
export function placeStorefrontOrderArgs({
  brand,
  form,
  customerEmail,
  selectedDestination,
  selectedCountryCode,
  selectedZone,
  session,
  saveToProfile,
  cart,
  method,
  isGift,
  giftRecipient,
  giftMessage,
  gift = null,
  fulfillment,
  branchId,
  partnerId = "",
  digitalChannel,
  digitalContact,
  appliedPromo,
  benefitReceiptId,
  shipping,
  lang,
  idempotencyKey,
  payInFull = false,
  requestedTime = null,
  marketingConsent = false,
  home = DEFAULT_HOME_COUNTRY,
}: {
  brand: Pick<Storefront["brand"], "slug">;
  form: CheckoutForm;
  customerEmail: string;
  selectedDestination: string;
  selectedCountryCode: string;
  selectedZone: ShippingZone | undefined;
  session: Storefront["session"];
  saveToProfile: boolean;
  cart: Storefront["cart"];
  method: PaymentMethod | "";
  isGift: boolean;
  giftRecipient: string;
  giftMessage: string;
  /** What `giftPayload` made of the shopper's gift choice; null when the order is not a gift. */
  gift?: GiftOrderPayload | null;
  fulfillment: Fulfillment;
  branchId: string;
  /** A partner's shop to collect at: the database takes the pieces from it (migration 20261014130000). */
  partnerId?: string;
  digitalChannel: "email" | "whatsapp";
  digitalContact: string;
  appliedPromo: AppliedPromo | null;
  benefitReceiptId: string | null;
  shipping: number;
  lang: Storefront["lang"];
  idempotencyKey: string;
  /** The shopper chose to pay the whole total now instead of only the advance. */
  payInFull?: boolean;
  /** The day (and window) picked by the store's delivery schedule; the database checks it. */
  requestedTime?: { date: string | null; slot: string | null } | null;
  /** The shopper ticked "keep me updated with offers": kept on their customer record. */
  marketingConsent?: boolean;
  /** The store's own country: a delivery there carries no shipping zone. */
  home?: string;
}) {
  const atHome = selectedDestination === home;
  return {
    p_brand_slug: brand.slug,
    p_customer: {
      // A gift order's details, for the store's settings to price and hold (`apply_order_gift`).
      ...(gift ? { gift } : {}),
      ...(marketingConsent ? { marketing_consent: true } : {}),
      ...(payInFull ? { pay_in_full: true } : {}),
      ...(requestedTime?.date
        ? { requested_date: requestedTime.date, requested_slot: requestedTime.slot ?? null }
        : {}),
      ...(fulfillment === "pickup" && partnerId ? { pickup_partner_id: partnerId } : {}),
      // The language the shopper ordered in: the order's emails speak it (migration 20261109100000).
      lang,
      name: form.name,
      phone: form.phone,
      email: customerEmail,
      label: atHome
        ? form.label
        : [getCountryByCode(selectedCountryCode)?.name_en || selectedCountryCode, form.label]
            .filter(Boolean)
            .join(" - "),
      region: form.region,
      block: form.block,
      road: form.road,
      house: form.house,
      flat: form.flat,
      save_to_profile: Boolean(session?.user && saveToProfile),
      // Where it goes: the database works the delivery fee out from these.
      shipping_zone_id: atHome ? null : (selectedZone?.id ?? null),
      country_code: atHome ? home : selectedCountryCode,
    },
    p_items: cart.map((c) => ({
      variant_id: c.variant_id && c.variant_id.trim() ? c.variant_id : null,
      quantity: c.qty,
      selected_variant: {
        size: c.size,
        color: c.color,
        fabric: c.fabric ?? null,
      },
      custom_fields: c.custom_fields ?? [],
      custom_field_values: c.custom_fields ?? [],
      // A ready size on a made-to-order product: the database keeps the line ready-made.
      ...(c.tailored === undefined ? {} : { tailored: c.tailored }),
    })),
    p_payment_method: method,
    p_notes: (() => {
      const giftNote = isGift ? giftOrderNote(giftRecipient, giftMessage) : "";
      const userNote = form.notes?.trim() || "";
      return [giftNote, userNote].filter(Boolean).join("\n\n") || undefined;
    })(),
    p_fulfillment: fulfillment,
    p_branch_id: fulfillment === "pickup" && !partnerId ? branchId || null : null,
    p_digital_channel: fulfillment === "digital" ? digitalChannel : null,
    p_digital_contact: fulfillment === "digital" ? digitalContact.trim() : null,
    p_promo_code: appliedPromo?.code ?? null,
    p_benefit_receipt_id: benefitReceiptId,
    p_shipping_fee: shipping,
    p_shipping_zone:
      fulfillment === "delivery"
        ? atHome
          ? lang === "ar"
            ? `${countryName(home, "ar")} - توصيل محلي`
            : `${countryName(home, "en")} - Local Delivery`
          : selectedZone
            ? lang === "ar"
              ? `${selectedZone.name_ar} (${getCountryByCode(selectedCountryCode)?.name_ar || selectedCountryCode})`
              : `${selectedZone.name_en} (${getCountryByCode(selectedCountryCode)?.name_en || selectedCountryCode})`
            : lang === "ar"
              ? "شحن دولي"
              : "International Shipping"
        : null,
    p_idempotency_key: idempotencyKey,
  };
}

/**
 * The shopper-facing message for a failed order, and whether the promo code
 * must be dropped (the server refused it). Unknown errors show as they are.
 */
export function placeOrderFailure(
  msg: string,
  t: Storefront["t"],
): { message: string; clearPromo: boolean } {
  if (/BOOKING_|SERVICE_NEEDS_BOOKING/.test(msg)) {
    // `t` picks the shopper's language; asking it for "ar"/"en" tells which.
    const isAr = t("ar", "en") === "ar";
    return { message: bookingErrorMessage(msg, isAr), clearPromo: false };
  }
  if (msg.includes("DELIVERY_TIME_UNAVAILABLE")) {
    return {
      message: t(
        "لم يعد الموعد الذي اخترته متاحاً. اختر يوماً أو وقتاً آخر وحاول مرة أخرى.",
        "The day or time you picked is no longer available. Pick another and try again.",
      ),
      clearPromo: false,
    };
  }
  if (msg.includes("PICKUP_PARTNER_UNAVAILABLE")) {
    return {
      message: t(
        "لم يعد مكان الاستلام المختار يملك كل قطع طلبك. اختر مكان استلام آخر وحاول مرة أخرى.",
        "The pickup place you chose no longer holds every piece of your order. Choose another place and try again.",
      ),
      clearPromo: false,
    };
  }
  if (msg.includes("MADE_TO_ORDER_PAUSED")) {
    return {
      message: t(
        "أحد المنتجات غير متاح حسب الطلب حالياً. حدّث السلة وحاول مرة أخرى.",
        "One item cannot be made to order right now. Update your cart and try again.",
      ),
      clearPromo: false,
    };
  }
  if (msg.includes("PRODUCT_UNAVAILABLE")) {
    return {
      message: t(
        "أحد المنتجات غير متاح للطلب الآن. احذفه من السلة وحاول مرة أخرى.",
        "One item is not available to order right now. Remove it from your cart and try again.",
      ),
      clearPromo: false,
    };
  }
  if (msg.includes("MADE_TO_ORDER_SOLD_OUT")) {
    return {
      message: t(
        "اكتمل عدد القطع المتاحة حسب الطلب لأحد المنتجات. حدّث السلة وحاول مرة أخرى.",
        "One item can no longer be made to order: its limit has been reached. Update your cart and try again.",
      ),
      clearPromo: false,
    };
  }
  if (msg.includes("INSUFFICIENT_STOCK")) {
    return {
      message: t("المخزون غير كافٍ لأحد المنتجات", "Insufficient stock for one item"),
      clearPromo: false,
    };
  } else if (msg.includes("order_items_location_check")) {
    return {
      message: t(
        "تعذر تجهيز الطلب المخصص حالياً. حدّث الصفحة وحاول مرة أخرى.",
        "Custom order checkout is temporarily unavailable. Refresh and try again.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("ADVANCE_PAYMENT_REQUIRED")) {
    return {
      message: t(
        "يتطلب هذا المتجر دفعة مقدمة بالبطاقة أو بنفت باي لإتمام الطلب.",
        "This store asks for an advance payment by card or BenefitPay to complete the order.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("ORDERS_PAUSED")) {
    return {
      message: t(
        "المتجر لا يستقبل طلبات جديدة الآن. حاول بعد قليل.",
        "The store is not taking new orders right now. Please try again a little later.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("STORE_CLOSED")) {
    return {
      message: t(
        "المتجر مغلق الآن ولا يستقبل طلبات. حاول في ساعات العمل.",
        "The store is closed to orders now. Please order during its opening hours.",
      ),
      clearPromo: false,
    };
  } else if (giftRefusal(msg, "en")) {
    return {
      message: t(giftRefusal(msg, "ar") ?? "", giftRefusal(msg, "en") ?? ""),
      clearPromo: false,
    };
  } else if (msg.includes("PAYMENT_METHOD_DISABLED")) {
    return { message: t("طريقة الدفع غير متاحة", "Payment method unavailable"), clearPromo: false };
  } else if (
    msg.includes("DELIVERY_DISABLED") ||
    msg.includes("PICKUP_DISABLED") ||
    msg.includes("DIGITAL_DELIVERY_DISABLED")
  ) {
    return {
      message: t("طريقة التسليم غير متاحة", "Fulfillment method unavailable"),
      clearPromo: false,
    };
  } else if (
    msg.includes("DIGITAL_CONTACT") ||
    msg.includes("DIGITAL_EMAIL") ||
    msg.includes("DIGITAL_CHANNEL")
  ) {
    return {
      message: t("تحقق من بيانات التسليم الرقمي", "Check the digital delivery details"),
      clearPromo: false,
    };
  } else if (msg.includes("PROMO_FIRST_ORDER_ONLY")) {
    return {
      message: t(
        "رمز الخصم هذا مخصص للعملاء الجدد فقط.",
        "This promo code is restricted to first-time customers only.",
      ),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_USAGE_LIMIT_REACHED")) {
    return {
      message: t(
        "لقد وصلت إلى الحد المسموح لاستخدام هذا الرمز.",
        "You have reached this code's usage limit.",
      ),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_PREVIOUS_ORDER_REQUIRED")) {
    return {
      message: t(
        "رمز الخصم هذا مخصص للعملاء الذين لديهم طلب سابق فقط.",
        "This promo code is only available to customers with a previous order.",
      ),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_NO_ELIGIBLE_ITEMS")) {
    return {
      message: t(
        "لا ينطبق رمز الخصم هذا على المنتجات في سلتك.",
        "This promo code does not apply to the items in your cart.",
      ),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_CODE_NOT_STARTED")) {
    return {
      message: t("رمز الخصم هذا لم يبدأ بعد.", "This promo code has not started yet."),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_CODE_EXPIRED")) {
    return {
      message: t("انتهى رمز الخصم هذا.", "This promo code has ended."),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_CODE_MAX_REDEMPTIONS_REACHED")) {
    return {
      message: t(
        "استُخدم رمز الخصم هذا الحد الأقصى المسموح من المرات.",
        "This promo code has been used as many times as it allows.",
      ),
      clearPromo: true,
    };
  } else if (msg.includes("PROMO_AUTH_REQUIRED")) {
    return {
      message: t("سجّل الدخول لاستخدام هذا الرمز.", "Sign in to use this promo code."),
      clearPromo: true,
    };
  } else if (msg.includes("RECEIPT_STORAGE_UNREACHABLE")) {
    return {
      message: t(
        "تعذر الوصول إلى التخزين الآمن للإيصال. حاول مرة أخرى أو تواصل مع المتجر.",
        "The secure receipt upload could not be reached. Please retry or contact the store.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("BENEFIT_RECEIPT")) {
    return {
      message: t(
        "تعذر التحقق من إيصال التحويل. أعد رفع الصورة وحاول مرة أخرى.",
        "The transfer receipt could not be verified. Upload it again and retry.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("CUSTOMER_ACCOUNT_EXISTS_SIGN_IN_REQUIRED")) {
    return {
      message: t(
        "هذا البريد الإلكتروني أو رقم الهاتف مرتبط بحساب موجود. سجّل الدخول لإكمال الطلب بأمان.",
        "This email or phone belongs to an existing account. Sign in to continue securely.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("CUSTOMER_CONTACT_ALREADY_REGISTERED")) {
    return {
      message: t(
        "البريد الإلكتروني أو رقم الهاتف مستخدم في حساب عميل آخر.",
        "This email or phone is already used by another customer account.",
      ),
      clearPromo: false,
    };
  } else if (msg.includes("PROMO_")) {
    return {
      message: t(
        "رمز الخصم لم يعد صالحاً لهذا الطلب",
        "The promo code is no longer valid for this order",
      ),
      clearPromo: true,
    };
  }
  return { message: msg, clearPromo: false };
}
