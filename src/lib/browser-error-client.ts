import { APP_BUILD_ID } from "./app-release";
import {
  BROWSER_ERROR_PATH,
  makeBrowserErrorReport,
  type BrowserErrorReport,
} from "./browser-error-report";

const WINDOW_MS = 60_000;
const MAX_REPORTS = 5;

/** Bounded per-document deduplication; reporting itself must never become an error loop. */
export function createBrowserErrorSender(
  send: (report: BrowserErrorReport) => void,
  now = Date.now,
) {
  let started = -Infinity;
  const seen = new Set<string>();
  return (report: BrowserErrorReport) => {
    const time = now();
    if (time - started >= WINDOW_MS) {
      started = time;
      seen.clear();
    }
    const key = `${report.build}:${report.area}:${report.kind}:${report.source}`;
    if (seen.size >= MAX_REPORTS || seen.has(key)) return;
    seen.add(key);
    try {
      send(report);
    } catch {
      /* Reporting is best effort. */
    }
  };
}

const send = createBrowserErrorSender((report) => {
  void fetch(BROWSER_ERROR_PATH, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    cache: "no-store",
    keepalive: true,
  }).catch(() => undefined);
});

export function captureBrowserError(
  error: unknown,
  source: BrowserErrorReport["source"],
  resource = false,
) {
  if (!APP_BUILD_ID || typeof window === "undefined" || !navigator.onLine) return;
  try {
    const standalone = Boolean(
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone,
    );
    const report = makeBrowserErrorReport(
      error,
      source,
      window.location.pathname,
      APP_BUILD_ID,
      standalone,
      resource,
    );
    if (report) send(report);
  } catch {
    /* Never interfere with rendering or a customer's action. */
  }
}

function ownAsset(value: string): boolean {
  try {
    const url = new URL(value, window.location.href);
    return url.origin === window.location.origin && url.pathname.startsWith("/assets/");
  } catch {
    return false;
  }
}

export function installBrowserErrorReporting(): () => void {
  if (!APP_BUILD_ID || typeof window === "undefined") return () => undefined;
  const onError = (event: Event) => {
    if (event instanceof ErrorEvent) {
      if (event.filename && !ownAsset(event.filename)) return;
      if (event.message === "Script error.") return;
      captureBrowserError(event.error ?? event.message, "window_error");
    } else {
      const target = event.target;
      const source =
        target instanceof HTMLScriptElement
          ? target.src
          : target instanceof HTMLLinkElement
            ? target.href
            : "";
      if (source && ownAsset(source)) captureBrowserError(null, "window_error", true);
    }
  };
  const onRejection = (event: PromiseRejectionEvent) =>
    captureBrowserError(event.reason, "rejection");
  window.addEventListener("error", onError, true);
  window.addEventListener("unhandledrejection", onRejection);
  return () => {
    window.removeEventListener("error", onError, true);
    window.removeEventListener("unhandledrejection", onRejection);
  };
}
