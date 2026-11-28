import { test, expect, type Page } from "@playwright/test";

// Desktop 1920x1080 UX Audit Test Suite
test.use({
  viewport: { width: 1920, height: 1080 },
});

const mockProducts = [
  {
    id: "prod-1",
    brand_id: "test-brand",
    name_en: "Luxury Silk Abaya",
    name_ar: "عباية حرير فاخرة",
    base_price: 45.0,
    is_visible: true,
    created_at: "2026-07-20T12:00:00Z",
  },
  {
    id: "prod-2",
    brand_id: "test-brand",
    name_en: "Classic Velvet Kaftan",
    name_ar: "قفطان مخملي كلاسيكي",
    base_price: 65.0,
    is_visible: true,
    created_at: "2026-07-21T12:00:00Z",
  },
];

const mockVariants = [
  {
    id: "var-1",
    product_id: "prod-1",
    brand_id: "test-brand",
    sku: "ABAYA-SILK-54",
    size: "54",
    color: "Black",
    selling_price: 45.0,
    cost_price: 20.0,
    stock_main: 12,
    stock_incubator: 0,
    created_at: "2026-07-20T12:00:00Z",
  },
  {
    id: "var-2",
    product_id: "prod-2",
    brand_id: "test-brand",
    sku: "KAFTAN-VEL-56",
    size: "56",
    color: "Emerald",
    selling_price: 65.0,
    cost_price: 30.0,
    stock_main: 2,
    stock_incubator: 0,
    created_at: "2026-07-21T12:00:00Z",
  },
];

const mockOrders = [
  {
    id: "order-101",
    invoice_number: "1001",
    brand_id: "test-brand",
    status: "confirmed",
    payment_status: "paid",
    total: 45.0,
    currency: "BHD",
    created_at: "2026-07-28T10:00:00Z",
    customer_id: "cust-1",
    customer_name_snapshot: "Fatima Al-Mansoor",
    customer_email_snapshot: "fatima@example.com",
    customer_phone_snapshot: "97339001122",
    order_items: [
      {
        id: "item-1",
        quantity: 1,
        unit_price: 45.0,
        line_total: 45.0,
        variant_id: "var-1",
      },
    ],
  },
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const session = {
      access_token: [
        { alg: "HS256", typ: "JWT" },
        {
          sub: "test-user-id",
          role: "authenticated",
          aud: "authenticated",
          exp: 4102444800,
          aal: "aal1",
        },
      ]
        .map((part) =>
          btoa(JSON.stringify(part)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_"),
        )
        .concat("test-signature")
        .join("."),
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: "mock-refresh-token",
      user: {
        id: "test-user-id",
        email: "majeed@hotmail.it",
        role: "authenticated",
        aud: "authenticated",
      },
      expires_at: Math.floor(Date.now() / 1000) + 3600,
    };
    try {
      window.localStorage.setItem("sb-uzspbrctbviihiqwgysn-auth-token", JSON.stringify(session));
      // An existing store's staff: the guided setup a new store opens on was seen already.
      window.localStorage.setItem("boutq_guided_setup_shown_test-brand", "true");
      // A signed-in person who kept their session ("Keep me logged in"): without it the
      // app signs a fresh browser out on load (src/lib/session-persistence.ts).
      window.localStorage.setItem("boutq.auth.rememberMe", "1");
    } catch {
      /* ignore storage error */
    }
  });

  await page.route("**/auth/v1/user**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "test-user-id",
        email: "majeed@hotmail.it",
        role: "authenticated",
        aud: "authenticated",
        user_metadata: {},
        app_metadata: {},
      }),
    });
  });

  await page.route("**/rest/v1/profiles?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          id: "test-user-id",
          email: "majeed@hotmail.it",
          status: "active",
          role: "super_admin",
          brand_id: "test-brand",
          brand: {
            id: "test-brand",
            slug: "test-brand",
            name_en: "Boutq Boutique",
            name_ar: "بوتيك بوتيك",
          },
        },
      ]),
    });
  });

  await page.route("**/rest/v1/brands?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        {
          id: "test-brand",
          slug: "test-brand",
          name_en: "Boutq Boutique",
          name_ar: "بوتيك بوتيك",
          is_active: true,
        },
      ]),
    });
  });

  await page.route("**/rest/v1/business_settings?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        brand_id: "test-brand",
        business_name: "Boutq Boutique",
        currency: "BHD",
        card_processing_fee: 1.5,
        benefit_processing_fee: 0.5,
      }),
    });
  });

  await page.route("**/rest/v1/products?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockProducts),
    });
  });

  await page.route("**/rest/v1/product_variants?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockVariants),
    });
  });

  await page.route("**/rest/v1/customers?**", async (route) => {
    const isSingle = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
    const customer = {
      id: "cust-1",
      name: "Fatima Al-Mansoor",
      phone: "97339001122",
      email: "fatima@example.com",
      notes: null,
      brand_id: "test-brand",
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? customer : [customer]),
    });
  });

  await page.route("**/rest/v1/orders?**", async (route) => {
    const isSingle = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(isSingle ? mockOrders[0] : mockOrders),
    });
  });

  await page.route("**/rest/v1/expenses?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/rest/v1/categories?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/rest/v1/customer_addresses?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });

  await page.route("**/rest/v1/return_requests?**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([]),
    });
  });
});

/**
 * Runs `fn` in the page once it is still: a redirect that lands mid-call
 * destroys the page's context, so wait for the new page and try again.
 */
async function evaluateSettled<T>(page: Page, fn: () => T): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      await page.waitForLoadState("domcontentloaded");
      return await page.evaluate(fn);
    } catch (error) {
      const navigated = String(error).includes("Execution context was destroyed");
      if (!navigated || attempt >= 3) throw error;
    }
  }
}

/**
 * Opens an admin page and waits until it has drawn: the app shell's <main>, or the sign-in page.
 * On a cold dev server the first visits compile the route graph and Vite re-bundles packages it
 * finds on the way; a page whose client entry was being re-bundled while it loaded ("Failed to
 * fetch dynamically imported module") never starts and stays on the server's loading skeleton.
 * The audit used to move on without waiting, and the third page (inventory) hung on it. Such a
 * page is loaded once more; a built site has no re-bundling.
 */
async function openReady(page: Page, path: string) {
  const ready = async () =>
    (await page.locator("main").count()) > 0 || page.url().includes("/auth");
  const response = await page.goto(path);
  for (let attempt = 1; ; attempt++) {
    try {
      await expect.poll(ready, { timeout: 30_000 }).toBe(true);
      return response;
    } catch (error) {
      if (attempt >= 2) throw error;
      await page.reload();
    }
  }
}

test("Comprehensive 1920x1080 Desktop UX Audit across all routes", async ({ page }) => {
  // About twenty routes, each allowed up to 30 s on a cold dev server (the first
  // visit compiles its modules): a 120 s budget for all of them ran out first.
  test.setTimeout(300_000);
  const consoleLogs: Array<{ type: string; text: string }> = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.type() === "warning") {
      const text = msg.text();
      const lower = text.toLowerCase();
      const isNetworkNoise =
        lower.includes("websocket") ||
        lower.includes("wss://") ||
        lower.includes("ws://") ||
        lower.includes("failed to load resource") ||
        // A request the browser dropped (often cut short by the session guard's
        // redirect), also when a data layer wraps it in its own error message.
        lower.includes("typeerror: failed to fetch") ||
        (lower.includes("[realtime] subscription error") && lower.includes("transport failure")) ||
        lower.includes("net::err_") ||
        // Chrome notice when the unsaved-changes guard fires during scripted
        // navigation without a user gesture; not an application error.
        lower.includes("blocked attempt to show a 'beforeunload' confirmation panel") ||
        lower.includes("status of 401") ||
        lower.includes("status of 403") ||
        lower.includes("status of 404") ||
        // The dev server re-bundling a package under a loading page (see openReady).
        lower.includes("failed to fetch dynamically imported module") ||
        lower.includes("can't perform a react state update");
      if (!isNetworkNoise) {
        console.log(`[BROWSER ${msg.type().toUpperCase()}]`, text);
        consoleLogs.push({ type: msg.type(), text });
      }
    }
  });

  page.on("pageerror", (err) => {
    console.log("[PAGE UNCAUGHT ERROR]", err.message);
    // The dev server re-bundling a package under a loading page (see openReady).
    if (err.message.includes("Failed to fetch dynamically imported module")) return;
    consoleLogs.push({ type: "pageerror", text: err.message });
  });

  // 1. Audit Dashboard
  console.log("--- AUDITING DASHBOARD ---");
  await openReady(page, "/admin/b/test-brand/dashboard");

  const viewport = page.viewportSize();
  expect(viewport?.width).toBe(1920);
  expect(viewport?.height).toBe(1080);

  // Check cursor states on dashboard buttons
  const buttons = page.locator("button, a[href]");
  const count = await buttons.count();
  for (let i = 0; i < Math.min(count, 10); i++) {
    const el = buttons.nth(i);
    if (await el.isVisible()) {
      const cursor = await el.evaluate((node) => window.getComputedStyle(node).cursor);
      // Log elements that don't have cursor: pointer
      if (cursor !== "pointer") {
        console.log(
          `[UX CURSOR WARNING] Interactive element index ${i} has cursor: '${cursor}' instead of 'pointer'`,
        );
      }
    }
  }

  // 2. Audit Orders
  console.log("--- AUDITING ORDERS ---");
  await openReady(page, "/admin/b/test-brand/orders");

  // Check table row hover effects and layout
  const orderRows = page.locator("table tbody tr");
  if ((await orderRows.count()) > 0) {
    const firstRow = orderRows.first();
    const firstCell = firstRow.locator("td").first();
    await firstCell.hover();
    const cellBg = await firstCell.evaluate(
      (node) => window.getComputedStyle(node).backgroundColor,
    );
    console.log("Order row hover computed cell background:", cellBg);
    expect(cellBg, "Hovered order row cell background must not be transparent").not.toBe(
      "rgba(0, 0, 0, 0)",
    );
    expect(cellBg, "Hovered order row cell background must not be transparent").not.toBe(
      "oklab(0 0 0 / 0)",
    );
  }

  // 3. Audit Inventory (Products)
  console.log("--- AUDITING INVENTORY / PRODUCTS ---");
  const invResponse = await openReady(page, "/admin/b/test-brand/inventory");
  expect(invResponse?.status() ?? 200).toBeLessThan(400);
  await page.waitForLoadState("domcontentloaded");
  await expect(page.locator("main").first()).toBeVisible();

  // Check 'New Product' button & modal UX
  const newProductBtn = page.getByRole("button", { name: /New Product|منتج جديد/i }).first();
  if (await newProductBtn.isVisible()) {
    await newProductBtn.click();
    await page.waitForTimeout(300);
    const modal = page.locator('[role="dialog"]');
    if (await modal.isVisible()) {
      console.log("New Product modal opened successfully");
      // Check for close button or ESC key closing
      await page.keyboard.press("Escape");
    }
  }

  // 4. Audit Analytics / Reports
  console.log("--- AUDITING REPORTS ---");
  await openReady(page, "/admin/b/test-brand/reports");

  // 5. Audit Settings
  console.log("--- AUDITING SETTINGS ---");
  await openReady(page, "/admin/b/test-brand/settings");

  const remainingAdminRoutes = [
    "/admin/b/test-brand/customers",
    "/admin/b/test-brand/customers/cust-1",
    "/admin/b/test-brand/orders/order-101",
    "/admin/b/test-brand/categories",
    "/admin/b/test-brand/campaigns",
    "/admin/b/test-brand/discounts",
    "/admin/b/test-brand/expenses",
    "/admin/b/test-brand/communications",
    "/admin/b/test-brand/pages",
    "/admin/b/test-brand/team",
    "/admin/b/test-brand/integrations",
    "/admin/b/test-brand/reports/sales",
    "/admin/b/test-brand/reports/products",
    "/admin/b/test-brand/reports/customers",
    "/admin/b/test-brand/reports/export",
  ];

  for (const path of remainingAdminRoutes) {
    const response = await page.goto(path);
    expect(response?.status() ?? 200, `${path} returned an invalid response`).toBeLessThan(400);
    await page.waitForLoadState("domcontentloaded");
    // Without a working session the guard redirects to /auth, which is correct
    // behaviour and has its own heading. What must never happen is the route
    // sitting on its pending component, which is what /admin used to do.
    await expect(page.locator("body"), `${path} must not hang`).not.toHaveText(/^Loading\.\.\.$/, {
      timeout: 30_000,
    });
    // Where the heading lives is decided on every poll, not once: the session
    // guard can redirect to /auth after the page has started to render, and a
    // scope picked before the redirect would wait on the wrong page.
    // Pages without the app shell (sign-in, and the "account awaiting setup"
    // screen the app shows when the profile cannot be read) have no <main>:
    // their one heading is the page's h1.
    const headingScope = async () =>
      page.url().includes("/auth") || (await page.locator("main").count()) === 0
        ? page.locator("h1")
        : page.locator("main h1");
    // Same allowance as the hang check above: on a cold dev server the first
    // visit to a route compiles its modules, which can take well over 5s in CI.
    await expect
      .poll(async () => (await headingScope()).count(), {
        message: `${path} must expose one page heading`,
        timeout: 30_000,
      })
      .toBe(1);
    await expect
      .poll(async () => (await headingScope()).isVisible(), {
        message: `${path} page heading must be visible`,
        timeout: 30_000,
      })
      .toBe(true);
    const hasDocumentOverflow = await evaluateSettled(page, () => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(hasDocumentOverflow, `${path} has document-level horizontal overflow`).toBe(false);
  }

  console.log("=== DESKTOP UX AUDIT COMPLETE ===");
  console.log("Total captured console warnings/errors:", consoleLogs.length);
  expect(consoleLogs, "Desktop routes emitted application errors or warnings").toEqual([]);
});
