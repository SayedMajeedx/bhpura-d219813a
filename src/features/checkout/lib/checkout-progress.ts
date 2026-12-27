import { phoneProblem } from "@/lib/phone";
import type { CheckoutPart, CheckoutProblem } from "@/lib/checkout-progress";
import {
  checkoutFieldProblems,
  checkoutFormProblem,
} from "@/features/checkout/lib/checkout-validation";

type FormInput = Parameters<typeof checkoutFormProblem>[0];

/** A phone a person could be reached on, by its country's own length (`src/lib/phone.ts`). */
export function phoneLooksComplete(phone: string, home?: string): boolean {
  return phoneProblem(phone, home) === null;
}

/**
 * How far into checkout the shopper is, and what still stands in the way of ordering: 1 once a
 * name and a phone are typed, 2 once the delivery, the pickup place or the digital contact is
 * filled in too, 3 once nothing stops the order. Read from the checkout's own rules
 * (`checkoutFormProblem`), never a copy of them.
 */
export function checkoutProgress(
  input: FormInput,
  deliveryTimeMissing = false,
): { part: Exclude<CheckoutPart, 4>; problem: CheckoutProblem | null } {
  const problems = checkoutFieldProblems(input);
  // A provided but invalid digital phone or email is still a contact blocker. Never substitute
  // a fake phone or payment method to calculate a section's progress.
  const contact = !problems.some((p) => ["phone", "name", "email"].includes(p.field));
  const delivery = !problems.some((p) =>
    ["region", "block", "road", "house", "branch", "digital_contact"].includes(p.field),
  );
  const problem = problems[0]?.code ?? (deliveryTimeMissing ? "delivery_time" : null);
  const part = !problem ? 3 : contact && delivery ? 2 : contact ? 1 : 0;
  return { part, problem };
}
