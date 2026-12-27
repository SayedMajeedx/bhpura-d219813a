declare const __BOUTQ_BUILD_ID__: string;

// Vitest and standalone consumers do not run the application's Vite config.
export const APP_BUILD_ID = typeof __BOUTQ_BUILD_ID__ === "string" ? __BOUTQ_BUILD_ID__ : "";
export const RELEASE_PATH = "/api/health/release";
const CHECK_INTERVAL = 5 * 60_000;
const MIN_CHECK_INTERVAL = 60_000;

/** A fresh, non-personal response, independent of the database and authentication. */
export function releaseResponse(method: string, build = APP_BUILD_ID): Response {
  const headers = { "Cache-Control": "no-store" };
  if (method !== "GET")
    return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
  return Response.json({ build }, { headers });
}

/** Detect a deployment without reloading a merchant's in-progress work. */
export function watchAppRelease(
  onUpdate: (build: string) => void,
  currentBuild = APP_BUILD_ID,
): () => void {
  if (!currentBuild || typeof window === "undefined") return () => undefined;
  let lastChecked = -Infinity;
  let notified = "";
  let disposed = false;
  let pending: AbortController | undefined;

  const check = async () => {
    if (disposed || pending || document.visibilityState === "hidden" || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastChecked < MIN_CHECK_INTERVAL) return;
    lastChecked = now;
    const controller = new AbortController();
    pending = controller;
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(RELEASE_PATH, {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        signal: controller.signal,
      });
      if (!response.ok) return;
      const data: unknown = await response.json();
      const build = (data as { build?: unknown } | null)?.build;
      if (
        !disposed &&
        typeof build === "string" &&
        build &&
        build !== currentBuild &&
        build !== notified
      ) {
        notified = build;
        onUpdate(build);
      }
    } catch {
      // An offline device or a transient outage is not a new release.
    } finally {
      window.clearTimeout(timeout);
      pending = undefined;
    }
  };
  const run = () => void check();
  const reconnected = () => {
    lastChecked = -Infinity;
    run();
  };
  document.addEventListener("visibilitychange", run);
  window.addEventListener("focus", run);
  window.addEventListener("online", reconnected);
  const interval = window.setInterval(run, CHECK_INTERVAL);
  run();
  return () => {
    disposed = true;
    pending?.abort();
    window.clearInterval(interval);
    document.removeEventListener("visibilitychange", run);
    window.removeEventListener("focus", run);
    window.removeEventListener("online", reconnected);
  };
}
