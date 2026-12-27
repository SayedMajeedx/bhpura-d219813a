import { useState } from "react";
import { flushSync } from "react-dom";
import {
  checkoutFieldProblems,
  type FieldProblem,
} from "@/features/checkout/lib/checkout-validation";
import { goToFirstProblem, marksNow } from "@/features/checkout/lib/field-problems";
import type { CheckoutForm } from "@/features/checkout/types";

/**
 * What "Place order" found missing, marked on each field, with the shopper taken to the first.
 * Pressing it with an empty form once showed one short note over the foot of the page and moved
 * nothing: the fields were three screens up.
 */
export function useFieldMarks(
  input: Parameters<typeof checkoutFieldProblems>[0],
  timeMissing: string | null,
) {
  const [pressed, setPressed] = useState<{ problems: FieldProblem[]; form: CheckoutForm } | null>(
    null,
  );
  const problems = checkoutFieldProblems(input);
  if (timeMissing) {
    problems.push({ field: "delivery_time", code: "delivery_time", message: timeMissing });
  }

  /** Marks what stops the order and goes to the first; false when nothing on the page shows it. */
  const showProblems = (): boolean => {
    // Drawn before the move, so a screen reader hears the field with what is wrong with it.
    flushSync(() => setPressed({ problems, form: input.form }));
    return goToFirstProblem(problems);
  };

  return {
    marks: marksNow(pressed, { problems, form: input.form }),
    showProblems,
    hasProblems: problems.length > 0,
  };
}
