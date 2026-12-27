import { readBrowserErrorReport, type BrowserErrorReport } from "./browser-error-report";
import { logOperationalEvent } from "./observability.server";

const LIMIT_BYTES = 1024;
const WINDOW_MS = 60_000;
const MAX_PER_CLIENT = 5;
const MAX_PER_ISOLATE = 60;

/** Best-effort per-isolate abuse control. IP keys are never logged and reset every active window. */
export function makeBrowserErrorLimit(now = Date.now) {
  let started = -Infinity;
  let total = 0;
  const clients = new Map<string, number>();
  return (key: string): boolean => {
    const time = now();
    if (time - started >= WINDOW_MS) {
      started = time;
      total = 0;
      clients.clear();
    }
    const count = clients.get(key) ?? 0;
    if (total >= MAX_PER_ISOLATE || count >= MAX_PER_CLIENT) return false;
    total++;
    clients.set(key, count + 1);
    return true;
  };
}
const allowReport = makeBrowserErrorLimit();

async function boundedJson(request: Request): Promise<unknown> {
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > LIMIT_BYTES))
    throw new Error("BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("BODY_MISSING");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    void reader.cancel().catch(() => undefined);
  }, 3_000);
  try {
    for (;;) {
      const chunk = await reader.read();
      if (expired) throw new Error("BODY_TIMEOUT");
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > LIMIT_BYTES) throw new Error("BODY_TOO_LARGE");
      body += decoder.decode(chunk.value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    clearTimeout(timer);
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function response(status: number, extra: Record<string, string> = {}) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

/** Public, anonymous, same-origin endpoint. Fixed categories only; no database writes. */
export async function ingestBrowserError(
  request: Request,
  correlationId: string,
  allowed = allowReport,
  record = (report: BrowserErrorReport, id: string) =>
    logOperationalEvent(report.source === "handled" ? "warn" : "error", "browser_error", {
      ...report,
      correlationId: id,
    }),
): Promise<Response> {
  if (request.method !== "POST") return response(405, { Allow: "POST" });
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (origin !== new URL(request.url).origin || (site && site !== "same-origin"))
    return response(403);
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json"
  )
    return response(415);
  const ip = request.headers.get("cf-connecting-ip") ?? "";
  if (!allowed(/^[0-9a-f:.]{1,64}$/i.test(ip) ? ip : "unknown"))
    return response(429, { "Retry-After": "60" });
  let data: unknown;
  try {
    data = await boundedJson(request);
  } catch (error) {
    return response(error instanceof Error && error.message === "BODY_TOO_LARGE" ? 413 : 400);
  }
  const report = readBrowserErrorReport(data);
  if (!report) return response(400);
  record(report, correlationId);
  return response(204);
}
