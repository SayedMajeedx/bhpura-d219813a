/**
 * The sender's answers. The scheduler needs nothing from them, but the alerts card's test
 * (Settings → Account → Mobile Apps) calls this function from the admin's page, on another
 * origin: the browser asks first (OPTIONS) and lets the page read an answer only when it carries
 * these headers. Without them the push went out and the card still said the sender could not be
 * reached (the owner's report of 2026-12-04). The test is authorised by the person's own sign-in
 * token, never a cookie, so any origin may ask.
 */

const DEFAULT_HEADERS = "authorization, x-client-info, apikey, content-type, x-region";

export function corsHeaders(request?: Request): Record<string, string> {
  const asked = request?.headers.get("access-control-request-headers")?.trim();
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    // Whatever headers the Supabase client sends with the person's token, now or after an update.
    "Access-Control-Allow-Headers": asked ? asked.slice(0, 500) : DEFAULT_HEADERS,
    "Access-Control-Max-Age": "86400",
  };
}

/** The browser's question before the test: answered with what it may send, and nothing run. */
export function preflight(request: Request): Response | null {
  if (request.method !== "OPTIONS") return null;
  return new Response(null, { status: 204, headers: corsHeaders(request) });
}

/** Every answer, the scheduler's included: JSON, readable by the page that asked. */
export function answer(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), "content-type": "application/json" },
  });
}
