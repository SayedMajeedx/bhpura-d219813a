import "./lib/error-capture";

import handler from "@tanstack/react-start/server-entry";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import {
  checkProductionReadiness,
  claimScheduledRun,
  createCorrelationId,
  logOperationalEvent,
  pruneHealthEvents,
  runObservedTask,
} from "./lib/observability.server";
import { handleR2MediaRequest } from "./lib/r2-media-server";
import { serveMediaWithEdgeCache } from "./lib/media-edge-cache";
import { serveStorePageWithEdgeCache, storePageCacheKey } from "./lib/storefront-page-cache";
import { storeHostRedirectResponse } from "./lib/seo/host-redirect";
import { wholeDocument } from "./lib/whole-document";
import { RELEASE_PATH, releaseResponse } from "./lib/app-release";
import { BROWSER_ERROR_PATH } from "./lib/browser-error-report";
import { ingestBrowserError } from "./lib/browser-error-ingest.server";
import { isHeartbeatMinute, scheduledWork } from "./lib/system-health";

// Meta's pixel posts an event too long for an address as a form into a hidden frame, so its own
// `/tr/` is in form-action and frame-src; only that path, as no form of ours leaves the site.
const SECURITY_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'self' https://*.boutq.store https://boutq.store; form-action 'self' https://www.facebook.com/tr/; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com https://sc-static.net https://static.cloudflareinsights.com https://*.paypal.com https://*.paypalobjects.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com https://media.boutq.store data:; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' https://*.boutq.store https://boutq.store wss://*.boutq.store https://*.cloudflare.com https://*.cloudflareinsights.com https://challenges.cloudflare.com https://*.supabase.co wss://*.supabase.co https://*.googleapis.com https://*.r2.cloudflarestorage.com https://media.boutq.store https://www.google-analytics.com https://region1.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com https://connect.facebook.net https://*.facebook.com https://analytics.tiktok.com https://*.snapchat.com https://static.cloudflareinsights.com https://cloudflareinsights.com https://*.paypal.com; frame-src 'self' https://*.boutq.store https://challenges.cloudflare.com https://*.paypal.com https://www.facebook.com/tr/; worker-src 'self' blob:; upgrade-insecure-requests",
  "Permissions-Policy": "camera=(self), microphone=(), geolocation=(), payment=*",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
} as const;

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  const error = consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`);
  console.error(error);
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

function withPerformanceCacheHeaders(request: Request, response: Response): Response {
  const url = new URL(request.url);
  if (
    response.status === 200 &&
    (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/"))
  ) {
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  return response;
}

function withSecurityHeaders(response: Response, correlationId?: string): Response {
  if (response.status === 101) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    headers.set(name, value);
  }
  if (correlationId) headers.set("X-Request-ID", correlationId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

/** The Worker's version id (wrangler.json's `version_metadata` binding): the page cache keeps pages per release. */
function workerRelease(env: Cloudflare.Env): string {
  return (env as { CF_VERSION_METADATA?: { id?: string } }).CF_VERSION_METADATA?.id ?? "";
}

async function runScheduledTasks(
  cron: string,
  env: Cloudflare.Env,
  scheduledTime: number,
): Promise<void> {
  const g = globalThis as typeof globalThis & {
    __CLOUDFLARE_ENV__?: Cloudflare.Env;
  };
  g.__CLOUDFLARE_ENV__ = env;

  const correlationId = createCorrelationId();
  // A run that is started twice happens once: the second start finds its minute claimed.
  if (!(await claimScheduledRun(env, cron, scheduledTime))) {
    logOperationalEvent("info", "scheduled_run_already_claimed", { cron, correlationId });
    return;
  }
  if (scheduledWork(cron) === "daily") {
    await runDailyTasks(cron, env, correlationId);
    return;
  }
  // The tasks that run every minute write a quiet run to the health log only on a heartbeat.
  const everyMinute = { quietWhenIdle: !isHeartbeatMinute(scheduledTime) };

  // Every task is isolated: one provider outage must never prevent the other
  // recovery loops from running.
  await runObservedTask(
    env,
    "tap_payment_reconciliation",
    correlationId,
    async () => {
      const { reconcileAbandonedTapPayments } =
        await import("./lib/tap-payment-reconciliation.server");
      return { cron, ...(await reconcileAbandonedTapPayments()) };
    },
    everyMinute,
  );

  await runObservedTask(
    env,
    "order_email_retry",
    correlationId,
    async () => {
      const { retryOrderEmailOutbox } = await import("./lib/order-email-outbox.server");
      return { cron, ...(await retryOrderEmailOutbox(env)) };
    },
    everyMinute,
  );

  // A gift card purchase's emails: to the buyer who chose email, and to the store.
  await runObservedTask(
    env,
    "gift_card_notices",
    correlationId,
    async () => {
      const { processGiftCardNotices } = await import("./lib/gift-card-notices.server");
      return { cron, ...(await processGiftCardNotices()) };
    },
    everyMinute,
  );

  await runObservedTask(
    env,
    "whatsapp_retry",
    correlationId,
    async () => {
      const { retryWhatsAppOutbox } = await import("./lib/meta-whatsapp.server");
      return { cron, ...(await retryWhatsAppOutbox(env)) };
    },
    everyMinute,
  );

  await runObservedTask(
    env,
    "abandoned_cart_processing",
    correlationId,
    async () => {
      const { processAbandonedCarts } = await import("./lib/abandoned-carts.server");
      return { cron, ...(await processAbandonedCarts()) };
    },
    everyMinute,
  );
}

/** The once-a-day tasks. Every run is written to the health log. */
async function runDailyTasks(
  cron: string,
  env: Cloudflare.Env,
  correlationId: string,
): Promise<void> {
  await runObservedTask(env, "benefit_receipt_cleanup", correlationId, async () => {
    const { cleanupBenefitReceipts } = await import("./lib/benefit-receipt-cleanup.server");
    return { cron, ...(await cleanupBenefitReceipts()) };
  });
  await runObservedTask(env, "health_event_retention", correlationId, async () => ({
    cron,
    ...(await pruneHealthEvents(env)),
  }));
  // The day's rates for showing prices in a shopper's own currency (display only).
  await runObservedTask(env, "exchange_rates_refresh", correlationId, async () => {
    const { refreshExchangeRates } = await import("./lib/exchange-rates.server");
    return { cron, ...(await refreshExchangeRates()) };
  });
}

export default {
  async fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const correlationId = createCorrelationId(request);
    try {
      // Synchronously bind Cloudflare env variables for global layout dehydration
      const g = globalThis as typeof globalThis & {
        __CLOUDFLARE_ENV__?: Cloudflare.Env;
      };
      g.__CLOUDFLARE_ENV__ = env;

      const url = new URL(request.url);
      if (url.pathname === BROWSER_ERROR_PATH) {
        // Anonymous diagnostic callers cannot supply their own log correlation identifier.
        const reportId = createCorrelationId();
        return withSecurityHeaders(await ingestBrowserError(request, reportId), reportId);
      }
      if (url.pathname === RELEASE_PATH) {
        return withSecurityHeaders(releaseResponse(request.method), correlationId);
      }
      if (url.pathname === "/api/health/live") {
        return withSecurityHeaders(
          Response.json(
            { status: "healthy", service: "boutq-web", timestamp: new Date().toISOString() },
            { headers: { "Cache-Control": "no-store" } },
          ),
          correlationId,
        );
      }

      if (url.pathname === "/api/health/ready") {
        const readiness = await checkProductionReadiness(env);
        return withSecurityHeaders(
          Response.json(
            { ...readiness, service: "boutq-web", timestamp: new Date().toISOString() },
            {
              status: readiness.status === "healthy" ? 200 : 503,
              headers: { "Cache-Control": "no-store" },
            },
          ),
          correlationId,
        );
      }

      // A store's page on the platform's address goes to the store's own (one address for Google).
      const toStoreAddress = storeHostRedirectResponse(request);
      if (toStoreAddress) return withSecurityHeaders(toStoreAddress, correlationId);

      // SEO fast paths: never let crawler probes fall through to /$slug SSR.
      if (url.pathname === "/robots.txt") {
        const { handleRobotsRequest } = await import("./lib/seo/robots-sitemap.server");
        return withSecurityHeaders(handleRobotsRequest(request), correlationId);
      }

      const sitemapMatch = url.pathname.match(/^\/(?:([a-z0-9-]+)\/)?sitemap\.xml$/i);
      if (sitemapMatch) {
        const { handleSitemapRequest } = await import("./lib/seo/robots-sitemap.server");
        return withSecurityHeaders(
          await handleSitemapRequest(request, sitemapMatch[1] ?? null),
          correlationId,
        );
      }

      // The shopping feed Google Merchant Center and Meta Commerce Manager fetch.
      const feedMatch = url.pathname.match(/^\/(?:([a-z0-9-]+)\/)?products\.xml$/i);
      if (feedMatch) {
        const { handleProductFeedRequest } = await import("./lib/seo/product-feed.server");
        return withSecurityHeaders(
          await handleProductFeedRequest(request, feedMatch[1] ?? null),
          correlationId,
        );
      }

      if (url.pathname === "/api/public/webhooks/meta-whatsapp") {
        const { handleMetaWhatsAppWebhook } = await import("./lib/meta-whatsapp.server");
        return withSecurityHeaders(
          await handleMetaWhatsAppWebhook(request, env, ctx),
          correlationId,
        );
      }

      if (url.pathname === "/api/internal/white-label-builds/upload") {
        const { handleWhiteLabelApkUpload } = await import("./lib/white-label-builds.server");
        return withSecurityHeaders(await handleWhiteLabelApkUpload(request, env), correlationId);
      }

      if (url.pathname === "/api/internal/mobile-releases/upload") {
        const { handleMobileReleaseUpload } = await import("./lib/mobile-releases.server");
        return withSecurityHeaders(await handleMobileReleaseUpload(request, env), correlationId);
      }

      if (url.pathname.startsWith("/api/v1")) {
        const { handlePublicApiV1Request } =
          await import("./lib/public-api/public-api-router.server");
        return withSecurityHeaders(
          await handlePublicApiV1Request(request, env, ctx),
          correlationId,
        );
      }

      if (
        url.hostname === "media.boutq.store" ||
        url.hostname.endsWith(".media.boutq.store") ||
        url.pathname.startsWith("/brands/") ||
        url.pathname.startsWith("/app-builds/") ||
        url.pathname.startsWith("/mobile-releases/")
      ) {
        // Kept at the edge after the first request (media-edge-cache.ts).
        return await serveMediaWithEdgeCache(
          request,
          (asked) => handleR2MediaRequest(asked, env),
          ctx,
        );
      }

      const renderPage = async () => {
        const drawn = await wholeDocument({
          request,
          first: await handler.fetch(request),
          render: async () => handler.fetch(request),
          givenUp: () =>
            new Response(renderErrorPage(), {
              status: 503,
              headers: { "content-type": "text/html; charset=utf-8", "Retry-After": "1" },
            }),
          onIncomplete: (attempt) =>
            logOperationalEvent("warn", "document_incomplete", {
              correlationId,
              path: url.pathname,
              attempt,
            }),
        });
        return normalizeCatastrophicSsrResponse(drawn);
      };
      // A store's public pages are kept briefly at the edge (storefront-page-cache.ts).
      const pageKey =
        (env as { STOREFRONT_PAGE_CACHE?: string }).STOREFRONT_PAGE_CACHE === "off"
          ? null
          : storePageCacheKey(request, workerRelease(env));
      const response = pageKey
        ? await serveStorePageWithEdgeCache(pageKey, renderPage, ctx)
        : await renderPage();
      return withPerformanceCacheHeaders(request, withSecurityHeaders(response, correlationId));
    } catch (error) {
      logOperationalEvent("error", "request_failed", {
        correlationId,
        method: request.method,
        path: new URL(request.url).pathname,
        error,
      });
      return withSecurityHeaders(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        correlationId,
      );
    }
  },

  scheduled(controller: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduledTasks(controller.cron, env, controller.scheduledTime));
  },
} satisfies ExportedHandler<Cloudflare.Env>;
