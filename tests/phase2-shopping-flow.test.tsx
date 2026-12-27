import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CheckoutReviewHint } from "../src/features/checkout/components/CheckoutReviewHint";
import { goToFirstProblem } from "../src/features/checkout/lib/field-problems";
import {
  canInstantSearch,
  MAX_STOREFRONT_SEARCH_LENGTH,
  normalizeStorefrontQuery,
} from "../src/lib/storefront-search-query";

const t = (_ar: string, en: string) => en;

describe("bounded shopping search", () => {
  it("bounds deep links and recognises single-character sizes", () => {
    expect(normalizeStorefrontQuery(null)).toBe("");
    expect(normalizeStorefrontQuery("  black abaya  ")).toBe("black abaya");
    expect([...normalizeStorefrontQuery("x".repeat(1000))]).toHaveLength(
      MAX_STOREFRONT_SEARCH_LENGTH,
    );
    for (const size of ["S", "m", "L", "5", "٥"]) expect(canInstantSearch(size)).toBe(true);
    expect(canInstantSearch("a")).toBe(false);
  });
});

describe("actionable checkout blockers", () => {
  it("keeps the review action usable independently of the payment button", () => {
    const review = vi.fn(() => true);
    render(
      <CheckoutReviewHint
        hint="Upload your transfer receipt"
        review={review}
        noFulfillment={false}
        noPayment={false}
        t={t}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Upload your transfer receipt");
    fireEvent.click(screen.getByRole("button", { name: "Review required details" }));
    expect(review).toHaveBeenCalledOnce();
  });

  it("explains unavailable payment rather than silently disabling checkout", () => {
    render(<CheckoutReviewHint hint={null} noPayment noFulfillment={false} t={t} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "No payment method is currently available",
    );
  });

  it("takes the user to an incomplete payment or receipt section without submitting", () => {
    render(
      <>
        <div id="payment-methods-section" tabIndex={-1} />
        <div id="checkout-receipt" tabIndex={-1} />
      </>,
    );
    const method = document.getElementById("payment-methods-section")!;
    const receipt = document.getElementById("checkout-receipt")!;
    method.scrollIntoView = vi.fn();
    receipt.scrollIntoView = vi.fn();
    expect(
      goToFirstProblem([{ field: "receipt", code: "receipt", message: "Upload receipt" }]),
    ).toBe(true);
    expect(receipt).toHaveFocus();
    expect(
      goToFirstProblem([{ field: "method", code: "payment_method", message: "Choose method" }]),
    ).toBe(true);
    expect(method).toHaveFocus();
  });
});
