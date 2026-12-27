/** @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from "vitest";
import {
  checkoutScope,
  clearCheckout,
  readCheckout,
  writeCheckout,
} from "../src/features/checkout/lib/checkout-session";

describe("checkout drafts", () => {
  beforeEach(() => sessionStorage.clear());
  it("isolates checkout data by store and shopper and ignores legacy keys", () => {
    const guest = checkoutScope("a");
    const member = checkoutScope("a", "member");
    const other = checkoutScope("b");
    sessionStorage.setItem("checkout_form", "legacy personal data");
    writeCheckout(guest, "checkout_form", "guest data");
    writeCheckout(member, "checkout_form", "member data");
    writeCheckout(guest, "boutq_gift_details", "gift");
    expect(readCheckout(other, "checkout_form")).toBeNull();
    expect(readCheckout(member, "checkout_form")).toBe("member data");
    expect(readCheckout(guest, "checkout_form")).toBe("guest data");
    clearCheckout(guest);
    expect(readCheckout(guest, "boutq_gift_details")).toBeNull();
    expect(readCheckout(member, "checkout_form")).toBe("member data");
    expect(readCheckout(undefined, "checkout_form")).toBeNull();
  });
});
