import { addressShape, countryName, DEFAULT_HOME_COUNTRY } from "@/lib/home-country";
import { phoneProblem, phoneProblemText } from "@/lib/phone";
import type { CheckoutProblem } from "@/lib/checkout-progress";
import type {
  CheckoutForm,
  Fulfillment,
  PaymentMethod,
  Storefront,
} from "@/features/checkout/types";

type CheckoutFormInput = Parameters<typeof checkoutFormProblem>[0];

/** What stops the order from being placed, in the shopper's words, or null. */
export function checkoutFormError(input: CheckoutFormInput): string | null {
  return checkoutFormProblem(input)?.message ?? null;
}

/**
 * What stops the order from being placed, or null: name and phone (no phone
 * for digital), a valid email when given, the terms, a full address (as
 * the country it goes to writes one), a payment method, the Benefit receipt, a pickup branch,
 * and the digital delivery contact. Its code is what the store's checkout
 * report counts (`record_checkout_step`).
 */
export function checkoutFormProblem({
  form,
  fulfillment,
  acceptedTerms,
  selectedCountryCode,
  home = DEFAULT_HOME_COUNTRY,
  method,
  benefitReceipt,
  branches,
  branchId,
  partnerId = "",
  digitalChannel,
  digitalContact,
  appointment = false,
  receiptRequired = true,
  t,
}: {
  form: CheckoutForm;
  fulfillment: Fulfillment;
  acceptedTerms: boolean;
  /** The country the order goes to: the address is asked for as it is written there. */
  selectedCountryCode: string;
  /** The store's own country: a phone typed with no code is its. */
  home?: string;
  method: PaymentMethod | "";
  benefitReceipt: File | null;
  branches: readonly unknown[];
  branchId: string;
  /** A partner's shop chosen instead of a branch. */
  partnerId?: string;
  digitalChannel: "email" | "whatsapp";
  digitalContact: string;
  /** A booking's checkout: its place came with the booking, so no address is asked. */
  appointment?: boolean;
  /** False when a gift card pays all the transfer would have asked for. */
  receiptRequired?: boolean;
  t: Storefront["t"];
}): { code: CheckoutProblem; message: string } | null {
  const problem = (code: CheckoutProblem, message: string) => ({ code, message });
  if (!form.name.trim() || (fulfillment !== "digital" && !form.phone.trim())) {
    return problem("name_phone", t("الاسم والهاتف مطلوبان", "Name and phone are required"));
  }
  // A number that cannot be right is said now: the store cannot reach the shopper with it.
  const wrongPhone = form.phone.trim() ? phoneProblem(form.phone, home) : null;
  if (wrongPhone) {
    return problem(
      "name_phone",
      t(phoneProblemText(wrongPhone, "ar"), phoneProblemText(wrongPhone, "en")),
    );
  }
  const customerEmail = form.email.trim();
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    return problem(
      "email",
      t(
        "يرجى إدخال بريد إلكتروني صحيح لتصلك تحديثات الطلب",
        "Enter a valid email address to receive order updates",
      ),
    );
  }
  if (!acceptedTerms) {
    return problem(
      "terms",
      t(
        "يرجى الموافقة على الشروط والأحكام وسياسة الخصوصية",
        "Please accept the terms and conditions and privacy policy",
      ),
    );
  }
  if (fulfillment === "delivery" && !appointment) {
    if (addressShape(selectedCountryCode) === "block") {
      if (!form.region || !form.block.trim() || !form.road.trim() || !form.house.trim()) {
        return problem(
          "address",
          t(
            `يرجى تعبئة كامل عنوان التوصيل داخل ${countryName(selectedCountryCode, "ar")}`,
            `Please complete the delivery address in ${countryName(selectedCountryCode, "en")}`,
          ),
        );
      }
    } else {
      if (!form.region.trim() || !form.road.trim() || !form.house.trim()) {
        return problem(
          "address",
          t(
            "يرجى إدخال المدينة والحي واسم الشارع والمبنى",
            "Please enter the city, district, and street address",
          ),
        );
      }
    }
  }
  if (!method) {
    return problem("payment_method", t("اختر طريقة دفع", "Choose a payment method"));
  }
  if (method === "benefit" && receiptRequired && !benefitReceipt) {
    return problem(
      "receipt",
      t(
        "يرجى إرفاق صورة إيصال التحويل لتأكيد الطلب",
        "Please attach the transfer receipt to confirm your order",
      ),
    );
  }
  if (fulfillment === "pickup" && branches.length > 0 && !branchId && !partnerId) {
    return problem("branch", t("اختر الفرع", "Select a branch"));
  }
  if (fulfillment === "digital") {
    const contact = digitalContact.trim();
    if (!contact) {
      return problem(
        "digital_contact",
        t(
          "أدخل البريد الإلكتروني أو رقم/معرّف واتساب",
          "Enter the email or WhatsApp number/user ID",
        ),
      );
    }
    if (digitalChannel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
      return problem(
        "digital_email",
        t("أدخل بريداً إلكترونياً صحيحاً", "Enter a valid email address"),
      );
    }
  }
  return null;
}

/**
 * What the shopper still has to do before the place-order button works. It once sat greyed out
 * with nothing to say why, on a phone with the terms and the receipt far above it.
 */
export function placeOrderHint({
  acceptedTerms,
  method,
  benefitReceipt,
  receiptRequired,
  t,
}: {
  acceptedTerms: boolean;
  method: PaymentMethod | string | null | undefined;
  benefitReceipt: File | null;
  receiptRequired: boolean;
  t: Storefront["t"];
}): string | null {
  if (method === "benefit" && receiptRequired && !benefitReceipt) {
    return t(
      "ارفع صورة إيصال التحويل لتأكيد الطلب",
      "Upload your transfer receipt to place the order",
    );
  }
  if (!acceptedTerms) {
    return t("وافق على الشروط والأحكام لتأكيد الطلب", "Agree to the terms to place the order");
  }
  return null;
}
