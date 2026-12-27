import { describe, expect, it, vi } from "vitest";
import {
  browserErrorArea,
  makeBrowserErrorReport,
  readBrowserErrorReport,
} from "../src/lib/browser-error-report";
import { createBrowserErrorSender } from "../src/lib/browser-error-client";
import { ingestBrowserError, makeBrowserErrorLimit } from "../src/lib/browser-error-ingest.server";
import { probePlatformReadiness } from "../src/lib/readiness-probe";
import { EXPECTED_SCHEDULED_SERVICES, scheduledServiceHealth } from "../src/lib/system-health";
import { needsYou } from "../src/features/super-admin-home/lib/needs-you";
import { runLinkedRead } from "../scripts/database/supabase-cli.mjs";

const build = "f95d1942-dbf8-4ed7-9885-fdb481a3d2bd";
const report = {
  build,
  area: "checkout",
  kind: "type",
  source: "boundary",
  standalone: false,
} as const;
const address = "https://pura.boutq.store/api/health/browser-error";
const request = (body: unknown, headers: Record<string, string> = {}, method = "POST") =>
  new Request(address, {
    method,
    headers: {
      origin: "https://pura.boutq.store",
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });

describe("anonymous browser diagnostics", () => {
  it("classifies locally without transmitting error text, order IDs or tenant slugs", () => {
    const error = new TypeError(
      "Failure for customer alice@example.test, token private, order 12345",
    );
    const result = makeBrowserErrorReport(
      error,
      "boundary",
      "/secret-tenant/checkout",
      build,
      false,
    );
    expect(result).toEqual(report);
    expect(JSON.stringify(result)).not.toMatch(/alice|private|secret-tenant|12345/);
    expect(browserErrorArea("/admin/b/secret-tenant/orders/private-order")).toBe("admin_orders");
    expect(browserErrorArea("/pura/product/private-id")).toBe("store_product");
    expect(readBrowserErrorReport({ ...report, message: "secret" })).toBeNull();
    expect(readBrowserErrorReport({ ...report, area: "/customer/secret" })).toBeNull();
    expect(readBrowserErrorReport({ ...report, build: "secret" })).toBeNull();
  });

  it("allows only the bounded protocol and logs only the reconstructed fields", async () => {
    const record = vi.fn();
    const ingest = (req: Request) => ingestBrowserError(req, "generated-id", () => true, record);
    const ok = await ingest(request(report));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(record).toHaveBeenCalledWith(report, "generated-id");
    expect((await ingest(request(report, { origin: "https://other.test" }))).status).toBe(403);
    expect((await ingest(request(report, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await ingest(request(report, { "content-type": "text/plain" }))).status).toBe(415);
    expect((await ingest(request(report, {}, "GET"))).status).toBe(405);
    expect((await ingest(request({ ...report, stack: "private" }))).status).toBe(400);
    expect((await ingest(request({ ...report, message: "x".repeat(2000) }))).status).toBe(413);
    expect(record).toHaveBeenCalledOnce();
    expect((await ingestBrowserError(request(report), "id", () => false, record)).status).toBe(429);
    expect(record).toHaveBeenCalledOnce();
  });

  it("limits per-client and aggregate volume and resets after a minute", () => {
    let now = 0;
    const allowed = makeBrowserErrorLimit(() => now);
    for (let i = 0; i < 5; i++) expect(allowed("same")).toBe(true);
    expect(allowed("same")).toBe(false);
    for (let i = 0; i < 55; i++) expect(allowed(`other-${i}`)).toBe(true);
    expect(allowed("overflow")).toBe(false);
    now = 60_000;
    expect(allowed("same")).toBe(true);
  });

  it("rejects a stalled request body rather than holding an ingest open", async () => {
    vi.useFakeTimers();
    try {
      const stalled = new ReadableStream<Uint8Array>({ start() {} });
      const req = new Request(address, {
        method: "POST",
        headers: { origin: new URL(address).origin, "content-type": "application/json" },
        body: stalled,
        duplex: "half",
      } as RequestInit);
      const record = vi.fn();
      const result = ingestBrowserError(req, "id", () => true, record);
      await vi.advanceTimersByTimeAsync(3_000);
      expect((await result).status).toBe(400);
      expect(record).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("deduplicates a browser's repeated error and contains reporting failures", () => {
    let now = 0;
    const transport = vi.fn(() => {
      throw new Error("transport unavailable");
    });
    const send = createBrowserErrorSender(transport, () => now);
    send(report);
    send(report);
    expect(transport).toHaveBeenCalledOnce();
    now = 60_000;
    send(report);
    expect(transport).toHaveBeenCalledTimes(2);
  });
});

describe("operational health", () => {
  it("includes all expected tasks, even when a task has never recorded a heartbeat", () => {
    const now = Date.parse("2026-12-27T12:00:00Z");
    const rows = scheduledServiceHealth(
      [
        { service: "order_email_retry", status: "healthy", created_at: "2026-12-27T11:50:00Z" },
        {
          service: "tap_payment_reconciliation",
          status: "healthy",
          created_at: "2026-12-27T10:00:00Z",
        },
      ],
      now,
    );
    expect(rows).toHaveLength(EXPECTED_SCHEDULED_SERVICES.length);
    expect(rows.find((r) => r.service === "order_email_retry")?.state).toBe("healthy");
    expect(rows.find((r) => r.service === "tap_payment_reconciliation")?.state).toBe("silent");
    expect(rows.find((r) => r.service === "gift_card_notices")?.state).toBe("missing");
  });

  it("retries a transient readiness failure and does not turn an outage into a false green", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("gateway", { status: 502 }))
      .mockResolvedValueOnce(Response.json({ status: "healthy", database: "up", latencyMs: 20 }));
    const delay = vi.fn(async () => undefined);
    await expect(probePlatformReadiness(fetcher, delay)).resolves.toMatchObject({ readyOk: true });
    expect(fetcher).toHaveBeenCalledTimes(2);
    fetcher.mockReset().mockRejectedValue(new Error("offline"));
    await expect(probePlatformReadiness(fetcher, delay)).resolves.toEqual({
      readyOk: false,
      readiness: { status: "unknown", database: "unknown", latencyMs: null },
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    fetcher.mockReset().mockResolvedValue(new Response("denied", { status: 403 }));
    await expect(probePlatformReadiness(fetcher, delay)).resolves.toMatchObject({ readyOk: false });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("shows readiness failures in the owner's action list, even with no recorded incident", () => {
    const lines = needsYou(
      {
        rows: [],
        tenantRequests: 0,
        newResponses: [],
        health: { failed: 0, silent: 0, unready: true },
      },
      "en",
    );
    expect(lines).toEqual([
      expect.objectContaining({
        key: "health",
        tone: "urgent",
        detail: "Platform readiness not confirmed",
      }),
    ]);
  });

  it("retries linked database reads only for transient transport errors", () => {
    const run = vi
      .fn()
      .mockImplementationOnce(() => {
        throw new Error("502 Bad Gateway");
      })
      .mockReturnValue("success");
    const wait = vi.fn();
    expect(runLinkedRead("read", {}, run, wait)).toBe("success");
    expect(run).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledOnce();
    run.mockReset().mockImplementation(() => {
      throw new Error("permission denied 403");
    });
    expect(() => runLinkedRead("read", {}, run, wait)).toThrow("permission denied");
    expect(run).toHaveBeenCalledOnce();
    run.mockReset().mockImplementation(() => {
      throw new Error("503 Service Unavailable");
    });
    expect(() => runLinkedRead("read", {}, run, wait)).toThrow("503");
    expect(run).toHaveBeenCalledTimes(3);
  });
});
