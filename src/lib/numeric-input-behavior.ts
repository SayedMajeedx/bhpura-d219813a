/**
 * Global UX behavior for numeric inputs across the app:
 *  - On focus: if value === "0" (or "0.00" etc.), clear the field so the user can type immediately.
 *  - On blur:  if the field was emptied, reset the value back to "0" (preserving decimal formatting when detected).
 *
 * Applies to any <input type="number"> as well as <input inputmode="numeric|decimal">, while it
 * holds an amount (`holdsAnAmount`). A field that was empty when it was opened stays empty: a
 * shopper who only touched checkout's "Block" had "0" written in it, which then passed as an
 * address, and an optional amount left alone became zero.
 * Opt-out per input with `data-no-auto-zero` attribute.
 */

/**
 * Whether a field holds an amount, whose empty value is zero. A field the browser fills by name (a
 * sign-in code, a part of an address) shows the number keys but is a code: it is never zero.
 * `components/ui/input.tsx` reads the same rule.
 */
export function holdsAnAmount(field: {
  type?: string | null;
  inputMode?: string | null;
  autoComplete?: string | null;
  optedOut?: boolean;
}): boolean {
  if (field.optedOut) return false;
  if ((field.type ?? "").toLowerCase() === "number") return true;
  const filledByName = (field.autoComplete ?? "").trim().toLowerCase();
  if (filledByName && filledByName !== "off" && filledByName !== "on") return false;
  const mode = (field.inputMode ?? "").toLowerCase();
  return mode === "numeric" || mode === "decimal";
}

function isNumericInput(el: EventTarget | null): el is HTMLInputElement {
  if (!(el instanceof HTMLInputElement)) return false;
  if (el.readOnly || el.disabled) return false;
  return holdsAnAmount({
    type: el.getAttribute("type"),
    inputMode: el.getAttribute("inputmode"),
    autoComplete: el.getAttribute("autocomplete"),
    optedOut: el.dataset.noAutoZero !== undefined,
  });
}

/** "0", "0.00", "-0": the zero a field shows before anything is typed. */
export function isZeroLike(value: unknown): boolean {
  if (value === 0) return true;
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed === "") return false;
  // Matches "0", "0.", "0.0", "0.00", "00", "-0", etc.
  return /^-?0+(?:[.,]0*)?$/.test(trimmed);
}

function setInputValue(el: HTMLInputElement, value: string) {
  const proto = Object.getPrototypeOf(el);
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function onFocusIn(e: FocusEvent) {
  const target = e.target;
  if (!isNumericInput(target)) return;
  // `type="number"` reads "" for a value it cannot parse, so ask that it is really empty.
  if (target.value.trim() === "" && !target.validity.badInput) target.dataset.autoZeroEmpty = "";
  else delete target.dataset.autoZeroEmpty;
  if (isZeroLike(target.value)) {
    // Remember decimal formatting hint so blur can restore matching zero.
    if (target.value.includes(".") || target.value.includes(",")) {
      target.dataset.autoZeroDecimal = String((target.value.split(/[.,]/)[1] || "").length);
    }
    setInputValue(target, "");
  }
}

function onFocusOut(e: FocusEvent) {
  const target = e.target;
  if (!isNumericInput(target)) return;
  const foundEmpty = target.dataset.autoZeroEmpty !== undefined;
  delete target.dataset.autoZeroEmpty;
  if (target.value.trim() === "" && !foundEmpty) {
    const decimals = Number(target.dataset.autoZeroDecimal || 0);
    const step = target.getAttribute("step") || "";
    let zero = "0";
    if (decimals > 0) {
      zero = (0).toFixed(decimals);
    } else if (step && step.includes(".")) {
      const stepDecimals = step.split(".")[1]?.length || 0;
      if (stepDecimals > 0) zero = (0).toFixed(stepDecimals);
    }
    setInputValue(target, zero);
    delete target.dataset.autoZeroDecimal;
  }
}

let installed = false;

export function installNumericInputBehavior() {
  if (installed) return;
  if (typeof document === "undefined") return;
  installed = true;
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("focusout", onFocusOut, true);
}
