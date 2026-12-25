import { describe, expect, it } from "vitest";
import { phoneDigits, phoneParts, phoneProblem, samePhone } from "../src/lib/phone";
import { whatsappChatUrl, whatsappMessageUrl } from "../src/lib/whatsapp-phone";
import { duplicatePairs, mergeRefusal } from "../src/features/customers/lib/duplicate-customers";
import { placeStorefrontOrderArgs } from "../src/features/checkout/lib/place-order";
import { invoiceLanguage } from "../src/lib/invoice-display";

// One rule for a phone number (src/lib/phone.ts): every link, message and payment reads it, so a
// Saudi number no longer gets Bahrain's code in front of it on the invoice's WhatsApp link.

describe("a phone number", () => {
  it("is the same person however it is typed", () => {
    expect(samePhone("39955508", "+973 3995 5508")).toBe(true);
    expect(samePhone("٣٩٩٥٥٥٠٨", "0097339955508")).toBe(true);
    expect(samePhone("39955508", "39955509")).toBe(false);
    expect(samePhone("", "")).toBe(false);
  });

  it("opens WhatsApp on its own country", () => {
    expect(whatsappChatUrl("0512345678")).toBe("https://wa.me/966512345678");
    expect(whatsappChatUrl("39955508")).toBe("https://wa.me/97339955508");
    expect(whatsappMessageUrl("+966 51 234 5678", "Hi & welcome")).toBe(
      "https://wa.me/966512345678?text=Hi%20%26%20welcome",
    );
  });

  it("gives a payment gateway the country's code apart from the number", () => {
    expect(phoneParts("+966512345678")).toEqual({ dial: "966", local: "512345678" });
    expect(phoneParts("39955508")).toEqual({ dial: "973", local: "39955508" });
  });

  it("says what is wrong with it while it is typed", () => {
    expect(phoneProblem("")).toBe("missing");
    expect(phoneProblem("3995550")).toBe("short");
    expect(phoneProblem("+973399555081")).toBe("long");
    expect(phoneProblem("39955508")).toBeNull();
    expect(phoneProblem("+966512345678")).toBeNull();
    expect(phoneDigits("not a number")).toBe("");
  });
});

describe("customers recorded twice", () => {
  const record = (id: string, phone: string | null, more = {}) => ({
    id,
    name: id,
    phone,
    email: null,
    auth_user_id: null as string | null,
    created_at: `2026-01-0${id.length}`,
    ...more,
  });
  it("are paired by number, keeping the one with an account, then with more orders", () => {
    const orders: Record<string, number> = { a: 1, bb: 3, ccc: 9 };
    const pairs = duplicatePairs(
      [
        record("a", "39955508"),
        record("bb", "+97339955508"),
        record("d", "36000000"),
        record("e", null),
        record("f", " "),
      ],
      (id) => orders[id] ?? 0,
    );
    expect(pairs.map((p) => [p.keep.id, p.remove.id])).toEqual([["bb", "a"]]);
    const account = duplicatePairs(
      [
        record("a", "39955508", { auth_user_id: "x" }),
        record("bb", "39955508"),
        record("ccc", "39955508"),
      ],
      (id) => orders[id] ?? 0,
    );
    expect(account.map((p) => [p.keep.id, p.remove.id])).toEqual([
      ["a", "ccc"],
      ["a", "bb"],
    ]);
  });
  it("are two people when each has an account", () => {
    expect(
      duplicatePairs(
        [
          record("a", "39955508", { auth_user_id: "x" }),
          record("bb", "39955508", { auth_user_id: "y" }),
        ],
        () => 0,
      ),
    ).toEqual([]);
    expect(mergeRefusal("BOTH_HAVE_ACCOUNTS", false)).toMatch(/two people/);
    expect(mergeRefusal("something else", false)).toBeNull();
  });
});

describe("what checkout and the invoice carry", () => {
  const args = (marketingConsent?: boolean) =>
    placeStorefrontOrderArgs({
      brand: { slug: "s" },
      form: { name: "A", phone: "39955508" } as never,
      customerEmail: "",
      selectedDestination: "BH",
      selectedCountryCode: "BH",
      selectedZone: undefined,
      session: null,
      saveToProfile: false,
      cart: [],
      method: "cod",
      isGift: false,
      giftRecipient: "",
      giftMessage: "",
      fulfillment: "delivery",
      branchId: "",
      digitalChannel: "email",
      digitalContact: "",
      appliedPromo: null,
      benefitReceiptId: null,
      shipping: 0,
      lang: "ar",
      idempotencyKey: "k",
      marketingConsent,
    }).p_customer;
  it("sends the shopper's yes to offers only when it was ticked", () => {
    expect(args(true)).toMatchObject({ marketing_consent: true });
    expect(args(false)).not.toHaveProperty("marketing_consent");
    expect(args()).not.toHaveProperty("marketing_consent");
  });
  it("opens the invoice in the language of the order", () => {
    expect(invoiceLanguage("en")).toBe("en");
    expect(invoiceLanguage("ar")).toBe("ar");
    expect(invoiceLanguage(null)).toBe("ar");
  });
});
