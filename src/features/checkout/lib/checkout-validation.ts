import { addressShape, countryName, DEFAULT_HOME_COUNTRY } from "@/lib/home-country";
import { phoneProblem, phoneProblemText } from "@/lib/phone";
import type { CheckoutProblem } from "@/lib/checkout-progress";
import type {
  CheckoutForm,
  Fulfillment,
  PaymentMethod,
  Storefront,
} from "@/features/checkout/types";

/** A place on the page a problem can be shown at (`fieldElement` in `field-problems.ts`). */
export type CheckoutField =
  | "phone"
  | "name"
  | "email"
  | "region"
  | "block"
  | "road"
  | "house"
  | "terms"
  | "method"
  | "receipt"
  | "branch"
  | "digital_contact"
  | "delivery_time";

export type FieldProblem = {
  field: CheckoutField;
  /** What the store's checkout report counts (`record_checkout_step`). */
  code: CheckoutProblem;
  /** Said under the field. */
  message: string;
  /** Said for the order as a whole, when it is not the field's own words. */
  summary?: string;
};

type CheckoutFormInput = {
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
};

/** What stops the order from being placed, in the shopper's words, or null. */
export function checkoutFormError(input: CheckoutFormInput): string | null {
  return checkoutFormProblem(input)?.message ?? null;
}

/** The first thing that stops the order, for the order as a whole, or null. */
export function checkoutFormProblem(
  input: CheckoutFormInput,
): { code: CheckoutProblem; message: string } | null {
  const first = checkoutFieldProblems(input)[0];
  return first ? { code: first.code, message: first.summary ?? first.message } : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Everything that stops the order from being placed, one entry a field: phone and name (no phone
 * for digital), a valid email when given, the terms, a full address (as the country it goes to
 * writes one), a payment method, the Benefit receipt, a pickup place, and the digital delivery
 * contact. The page marks each one; it once named only the first, in a note that went away.
 */
export function checkoutFieldProblems({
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
}: CheckoutFormInput): FieldProblem[] {
  const problems: FieldProblem[] = [];
  const add = (field: CheckoutField, code: CheckoutProblem, message: string, summary?: string) =>
    problems.push({ field, code, message, summary });

  const contact = t("الاسم والهاتف مطلوبان", "Name and phone are required");
  if (!form.phone.trim()) {
    if (fulfillment !== "digital") {
      add("phone", "name_phone", t("رقم الهاتف مطلوب", "Phone number is required"), contact);
    }
  } else {
    // A number that cannot be right is said now: the store cannot reach the shopper with it.
    const wrong = phoneProblem(form.phone, home);
    if (wrong) {
      add("phone", "name_phone", t(phoneProblemText(wrong, "ar"), phoneProblemText(wrong, "en")));
    }
  }
  if (!form.name.trim()) {
    add("name", "name_phone", t("الاسم مطلوب", "Name is required"), contact);
  }
  const customerEmail = form.email.trim();
  if (customerEmail && !EMAIL.test(customerEmail)) {
    add(
      "email",
      "email",
      t(
        "يرجى إدخال بريد إلكتروني صحيح لتصلك تحديثات الطلب",
        "Enter a valid email address to receive order updates",
      ),
    );
  }
  if (!acceptedTerms) {
    add(
      "terms",
      "terms",
      t(
        "يرجى الموافقة على الشروط والأحكام وسياسة الخصوصية",
        "Please accept the terms and conditions and privacy policy",
      ),
    );
  }
  if (fulfillment === "delivery" && !appointment) {
    if (addressShape(selectedCountryCode) === "block") {
      const whole = t(
        `يرجى تعبئة كامل عنوان التوصيل داخل ${countryName(selectedCountryCode, "ar")}`,
        `Please complete the delivery address in ${countryName(selectedCountryCode, "en")}`,
      );
      if (!form.region.trim())
        add("region", "address", t("المنطقة مطلوبة", "Area is required"), whole);
      if (!form.block.trim())
        add("block", "address", t("المجمع مطلوب", "Block is required"), whole);
      if (!form.road.trim()) add("road", "address", t("الطريق مطلوب", "Road is required"), whole);
      if (!form.house.trim())
        add("house", "address", t("المنزل مطلوب", "House is required"), whole);
    } else {
      const whole = t(
        "يرجى إدخال المدينة والحي واسم الشارع والمبنى",
        "Please enter the city, district, and street address",
      );
      if (!form.region.trim())
        add("region", "address", t("المدينة مطلوبة", "City is required"), whole);
      if (!form.road.trim()) add("road", "address", t("الحي مطلوب", "District is required"), whole);
      if (!form.house.trim())
        add("house", "address", t("الشارع مطلوب", "Street is required"), whole);
    }
  }
  if (!method) {
    add("method", "payment_method", t("اختر طريقة دفع", "Choose a payment method"));
  }
  if (method === "benefit" && receiptRequired && !benefitReceipt) {
    add(
      "receipt",
      "receipt",
      t(
        "يرجى إرفاق صورة إيصال التحويل لتأكيد الطلب",
        "Please attach the transfer receipt to confirm your order",
      ),
    );
  }
  if (fulfillment === "pickup" && branches.length > 0 && !branchId && !partnerId) {
    add("branch", "branch", t("اختر الفرع", "Select a branch"));
  }
  if (fulfillment === "digital") {
    const contactTo = digitalContact.trim();
    if (!contactTo) {
      add(
        "digital_contact",
        "digital_contact",
        t(
          "أدخل البريد الإلكتروني أو رقم/معرّف واتساب",
          "Enter the email or WhatsApp number/user ID",
        ),
      );
    } else if (digitalChannel === "email" && !EMAIL.test(contactTo)) {
      add(
        "digital_contact",
        "digital_email",
        t("أدخل بريداً إلكترونياً صحيحاً", "Enter a valid email address"),
      );
    }
  }
  return problems;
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
