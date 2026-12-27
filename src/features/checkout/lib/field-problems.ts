import type { CheckoutField, FieldProblem } from "@/features/checkout/lib/checkout-validation";
import type { CheckoutForm } from "@/features/checkout/types";

/** What each field is marked with, by field. */
export type FieldMarks = Partial<Record<CheckoutField, string>>;

/** The elements a field is drawn as: an address has other fields abroad than at home. */
const ELEMENTS: Partial<Record<CheckoutField, string[]>> = {
  phone: ["checkout-phone"],
  name: ["checkout-name"],
  email: ["checkout-email"],
  region: ["checkout-region", "checkout-intl-city"],
  block: ["checkout-block"],
  road: ["checkout-road", "checkout-intl-district"],
  house: ["checkout-house", "checkout-intl-street"],
  branch: ["checkout-pickup"],
  digital_contact: ["digital-delivery-contact"],
  delivery_time: ["checkout-delivery-time"],
  method: ["payment-methods-section"],
  receipt: ["checkout-receipt"],
};

function elementOf(field: CheckoutField): HTMLElement | null {
  for (const id of ELEMENTS[field] ?? []) {
    const element = document.getElementById(id);
    if (element) return element;
  }
  return null;
}

/**
 * Takes the shopper to the first of these fields as the page reads, focused, and says whether
 * there was one to go to (a field with no place of its own is told in a note instead).
 */
export function goToFirstProblem(problems: readonly FieldProblem[]): boolean {
  const first = problems
    .map((problem) => elementOf(problem.field))
    .filter((element): element is HTMLElement => element !== null)
    .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
  if (!first) return false;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  first.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  first.focus({ preventScroll: true });
  return true;
}

/**
 * The marks to draw now, from those found when "Place order" was pressed: a mark leaves as soon as
 * its field is put right, and while it is being typed in (a phone is not "too short" at its third
 * digit); pressing again finds what is left.
 */
export function marksNow(
  pressed: { problems: readonly FieldProblem[]; form: CheckoutForm } | null,
  now: { problems: readonly FieldProblem[]; form: CheckoutForm },
): FieldMarks {
  const marks: FieldMarks = {};
  for (const { field, message } of pressed?.problems ?? []) {
    if (!now.problems.some((problem) => problem.field === field)) continue;
    if (field in now.form && pressed) {
      const key = field as keyof CheckoutForm;
      if (now.form[key] !== pressed.form[key]) continue;
    }
    marks[field] = message;
  }
  return marks;
}
