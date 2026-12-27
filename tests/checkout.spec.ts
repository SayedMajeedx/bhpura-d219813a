import { test, expect } from "@playwright/test";
import {
  ANON_KEY,
  FAKE_ORDER_ID,
  SLUG,
  SUPABASE_URL,
  fetchLiveProducts,
  guardWrites,
  inStock,
  liveAdvanceRule,
  type LiveVariant,
  waitForHydration,
} from "./helpers/storefront-e2e";

/**
 * Storefront checkout, end to end: a cart with a real in-stock product, the
 * checkout form, and a cash-on-delivery order, without writing anything.
 *
 * Like the other storefront specs this reads the live "pura" store (products,
 * settings, branches). Every write is intercepted in the browser:
 * - place_storefront_order returns a fake order id and its payload is checked;
 * - any other RPC that is not on the read-only list is stubbed (cart activity,
 *   loyalty points, WhatsApp opt-in, cart recovery...);
 * - any non-GET request to Supabase REST, Storage or Edge Functions is stubbed.
 */

type CartVariant = LiveVariant & {
  product_id: string;
  products: { name: string; image_url: string | null };
};

/** A live, in-stock variant of the store. */
async function findInStockVariant(): Promise<CartVariant | null> {
  // The store sells made-to-order abayas; their measurement fields are checked by
  // place_storefront_order, which this test answers itself.
  for (const product of await fetchLiveProducts()) {
    const variant = product.product_variants.find(inStock);
    if (variant) {
      return {
        ...variant,
        product_id: product.id,
        products: { name: product.name, image_url: product.image_url },
      };
    }
  }
  return null;
}

test.describe("Storefront checkout", () => {
  test.skip(!SUPABASE_URL || !ANON_KEY, "Needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY");

  test("places a cash-on-delivery order for a delivery address", async ({ page }) => {
    test.setTimeout(120_000);
    const variant = await findInStockVariant();
    test.skip(!variant, "The store has no in-stock variant right now");
    // Where the store's advance-payment rule applies, cash on delivery is not offered.
    test.skip((await liveAdvanceRule()).enabled, "The store asks for an advance payment");

    const guard = await guardWrites(page);
    await page.addInitScript(
      ({ slug, item }) => {
        window.localStorage.setItem(`storefront-cart:${slug}`, JSON.stringify([item]));
        for (const key of Object.keys(window.sessionStorage)) {
          if (key.startsWith("checkout_")) window.sessionStorage.removeItem(key);
        }
      },
      {
        slug: SLUG,
        item: {
          variant_id: variant!.id,
          product_id: variant!.product_id,
          name: variant!.products.name,
          image: variant!.products.image_url,
          price: Number(variant!.selling_price),
          size: variant!.size,
          color: variant!.color,
          fabric: variant!.fabric,
          qty: 1,
          custom_fields: [],
          max_stock: Number(variant!.stock_main ?? 0) + Number(variant!.stock_incubator ?? 0),
        },
      },
    );

    await page.goto(`/${SLUG}/checkout?lang=en`, { waitUntil: "domcontentloaded" });
    const placeOrder = page.locator("button:visible", { hasText: "Place order" }).first();
    await expect(placeOrder).toBeVisible({ timeout: 60_000 });
    await waitForHydration(placeOrder);
    // The line names the piece ("Nasaq"), its kind beside its size ("Abaya | Nasaq" as written),
    // as the product page does (src/lib/product-name.ts).
    const pieceName = variant!.products.name
      .split(/\s*[|｜/·•]\s*/)
      .filter(Boolean)
      .pop()!;
    await expect(page.getByText(pieceName).first()).toBeVisible();

    await page.locator("#checkout-name").fill("E2E Test Shopper");
    await page.locator("#checkout-phone").fill("+97333000000");

    await page
      .getByRole("button", { name: /^Delivery/ })
      .first()
      .click();
    await page.locator("#checkout-region").click();
    await page.getByRole("option").first().click();
    await page.locator("#checkout-block").fill("321");
    await page.locator("#checkout-road").fill("123");
    await page.locator("#checkout-house").fill("45");

    await page.getByText("Cash on delivery", { exact: true }).first().click();
    // Placing the order is agreeing to the terms, said beside the summary: no tick to find.
    await expect(page.getByText("By placing your order you agree to the").first()).toBeVisible();

    await expect(placeOrder).toBeEnabled();
    await placeOrder.click();

    await page.waitForURL(`**/${SLUG}/thank-you/${FAKE_ORDER_ID}**`, { timeout: 30_000 });

    expect(guard.orderPayloads).toHaveLength(1);
    const payload = guard.orderPayloads[0];
    expect(payload).toMatchObject({
      p_brand_slug: SLUG,
      p_payment_method: "cod",
      p_fulfillment: "delivery",
      p_branch_id: null,
      p_customer: {
        name: "E2E Test Shopper",
        phone: "+97333000000",
        block: "321",
        road: "123",
        house: "45",
      },
    });
    const items = payload.p_items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ variant_id: variant!.id, quantity: 1 });
    // Only size, colour and fabric may travel with an order line (backlog #10).
    expect(Object.keys(items[0].selected_variant as object).sort()).toEqual([
      "color",
      "fabric",
      "size",
    ]);
    expect(typeof payload.p_idempotency_key).toBe("string");
    expect(Number(payload.p_shipping_fee)).toBeGreaterThanOrEqual(0);

    // Nothing reached the database: every write above was answered in the browser.
    console.log("[checkout e2e] stubbed writes:", guard.stubbedWrites);
    for (const write of guard.stubbedWrites) {
      expect(write).not.toContain("place_storefront_order");
    }
  });

  test("blocks the order until the required fields are filled", async ({ page }) => {
    test.setTimeout(120_000);
    const variant = await findInStockVariant();
    test.skip(!variant, "The store has no in-stock variant right now");
    // A store that asks for an advance payment has no cash-on-delivery order to block here.
    test.skip((await liveAdvanceRule()).enabled, "The store asks for an advance payment");

    const guard = await guardWrites(page);
    await page.addInitScript(
      ({ slug, item }) => {
        window.localStorage.setItem(`storefront-cart:${slug}`, JSON.stringify([item]));
      },
      {
        slug: SLUG,
        item: {
          variant_id: variant!.id,
          product_id: variant!.product_id,
          name: variant!.products.name,
          image: variant!.products.image_url,
          price: Number(variant!.selling_price),
          size: variant!.size,
          color: variant!.color,
          fabric: variant!.fabric,
          qty: 1,
          custom_fields: [],
          max_stock: 1,
        },
      },
    );

    await page.goto(`/${SLUG}/checkout?lang=en`, { waitUntil: "domcontentloaded" });
    const placeOrder = page.locator("button:visible", { hasText: "Place order" }).first();
    await expect(placeOrder).toBeVisible({ timeout: 60_000 });
    await waitForHydration(placeOrder);

    // No terms tick holds the button (placing the order is agreeing to them), so the fields do:
    // with no name or phone, submitting marks them and places nothing.
    await expect(placeOrder).toBeEnabled();
    await placeOrder.click();
    // Each empty field says so, and the shopper is taken to the first (useFieldMarks).
    await expect(page.getByText("Phone number is required").first()).toBeVisible();
    await expect(page.getByText("Name is required").first()).toBeVisible();
    await expect(page.locator("#checkout-phone")).toBeFocused();
    expect(guard.orderPayloads).toHaveLength(0);
    await expect(page).toHaveURL(new RegExp(`/${SLUG}/checkout`));
  });

  test("a store that asks for an advance offers no cash on delivery and says what to pay now", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const variant = await findInStockVariant();
    test.skip(!variant, "The store has no in-stock variant right now");
    const rule = await liveAdvanceRule();
    test.skip(
      !rule.enabled || rule.scope !== "all",
      "The store does not ask for an advance on every order",
    );

    await guardWrites(page);
    await page.addInitScript(
      ({ slug, item }) => {
        window.localStorage.setItem(`storefront-cart:${slug}`, JSON.stringify([item]));
      },
      {
        slug: SLUG,
        item: {
          variant_id: variant!.id,
          product_id: variant!.product_id,
          name: variant!.products.name,
          image: variant!.products.image_url,
          price: Number(variant!.selling_price),
          size: variant!.size,
          color: variant!.color,
          fabric: variant!.fabric,
          qty: 1,
          custom_fields: [],
          max_stock: 1,
        },
      },
    );

    await page.goto(`/${SLUG}/checkout?lang=en`, { waitUntil: "domcontentloaded" });
    const placeOrder = page.locator("button:visible", { hasText: "Place order" }).first();
    await expect(placeOrder).toBeVisible({ timeout: 60_000 });
    await waitForHydration(placeOrder);

    // The advance is asked for, and cash on delivery is not among the methods.
    await expect(page.getByRole("note").first()).toContainText("Advance payment");
    await expect(page.getByRole("note").first()).toContainText(`${rule.percent}%`);
    const methods = page.getByRole("region", { name: "Payment method" });
    await expect(methods.getByText("Cash on delivery", { exact: true })).toHaveCount(0);
  });

  test("after a failed card payment, offers the other payment methods", async ({ page }) => {
    test.setTimeout(120_000);
    const variant = await findInStockVariant();
    test.skip(!variant, "The store has no in-stock variant right now");

    await guardWrites(page);
    await page.addInitScript(
      ({ slug, item }) => {
        window.localStorage.setItem(`storefront-cart:${slug}`, JSON.stringify([item]));
      },
      {
        slug: SLUG,
        item: {
          variant_id: variant!.id,
          product_id: variant!.product_id,
          name: variant!.products.name,
          image: variant!.products.image_url,
          price: Number(variant!.selling_price),
          size: variant!.size,
          color: variant!.color,
          fabric: variant!.fabric,
          qty: 1,
          custom_fields: [],
          max_stock: 1,
        },
      },
    );

    // The card gateway sends a failed payment back like this (bug backlog #12).
    await page.goto(`/${SLUG}/checkout?lang=en&payment_error=declined&order_id=${FAKE_ORDER_ID}`, {
      waitUntil: "domcontentloaded",
    });
    const other = page.getByRole("button", { name: "Choose Another Payment Method" });
    await expect(other).toBeVisible({ timeout: 60_000 });
    await waitForHydration(other);
    await other.click();

    const methods = page.getByRole("region", { name: "Payment method" });
    await expect(methods).toBeInViewport();
    await expect(methods.locator("[data-payment-method]:focus")).toHaveCount(1);
  });
});
