import { isStaleBuildError } from "./stale-chunk";

export const BROWSER_ERROR_PATH = "/api/health/browser-error";
export const ERROR_KINDS = [
  "chunk_load",
  "resource_load",
  "network",
  "timeout",
  "type",
  "reference",
  "range",
  "syntax",
  "unknown",
] as const;
export const ERROR_SOURCES = ["boundary", "window_error", "rejection", "handled"] as const;
export const ERROR_AREAS = [
  "admin",
  "admin_orders",
  "admin_inventory",
  "admin_settings",
  "admin_health",
  "checkout",
  "store_product",
  "store_account",
  "store_payment",
  "store_tracking",
  "storefront",
  "auth",
  "platform",
] as const;

type ErrorKind = (typeof ERROR_KINDS)[number];
type ErrorSource = (typeof ERROR_SOURCES)[number];
type ErrorArea = (typeof ERROR_AREAS)[number];
export type BrowserErrorReport = {
  build: string;
  kind: ErrorKind;
  source: ErrorSource;
  area: ErrorArea;
  standalone: boolean;
};

const isBuildId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const member = <T extends readonly string[]>(values: T, value: unknown): value is T[number] =>
  typeof value === "string" && values.includes(value);

/** No raw URLs, slugs, names, error messages, stacks, tokens, text or other free-form data. */
export function readBrowserErrorReport(value: unknown): BrowserErrorReport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).length !== 5 ||
    !isBuildId(v.build) ||
    !member(ERROR_KINDS, v.kind) ||
    !member(ERROR_SOURCES, v.source) ||
    !member(ERROR_AREAS, v.area) ||
    typeof v.standalone !== "boolean"
  )
    return null;
  return { build: v.build, kind: v.kind, source: v.source, area: v.area, standalone: v.standalone };
}

export function browserErrorArea(pathname: string): ErrorArea {
  const [first, second, , fourth] = pathname.split("/").filter(Boolean);
  if (first === "admin") {
    if (second === "super" && pathname.split("/").includes("health")) return "admin_health";
    if (second === "b" && fourth === "orders") return "admin_orders";
    if (second === "b" && fourth === "inventory") return "admin_inventory";
    if (second === "b" && fourth === "settings") return "admin_settings";
    return "admin";
  }
  if (first === "auth" || first === "first-login" || second === "auth") return "auth";
  if (second === "checkout") return "checkout";
  if (second === "product") return "store_product";
  if (second === "account") return "store_account";
  if (second === "pay" || second === "thank-you") return "store_payment";
  if (second === "track-order") return "store_tracking";
  return first ? "storefront" : "platform";
}

export function browserErrorKind(error: unknown): ErrorKind {
  if (isStaleBuildError(error)) return "chunk_load";
  const name = (error as { name?: unknown } | null)?.name;
  const message =
    typeof error === "string" ? error : (error as { message?: unknown } | null)?.message;
  if (
    name === "TimeoutError" ||
    (typeof message === "string" && /timed out|timeout/i.test(message))
  )
    return "timeout";
  if (
    typeof message === "string" &&
    /failed to fetch|networkerror|network request failed|load failed/i.test(message)
  )
    return "network";
  if (name === "TypeError") return "type";
  if (name === "ReferenceError") return "reference";
  if (name === "RangeError") return "range";
  if (name === "SyntaxError") return "syntax";
  return "unknown";
}

export function makeBrowserErrorReport(
  error: unknown,
  source: ErrorSource,
  pathname: string,
  build: string,
  standalone: boolean,
  resource = false,
): BrowserErrorReport | null {
  return readBrowserErrorReport({
    build,
    kind: resource ? "resource_load" : browserErrorKind(error),
    source,
    area: browserErrorArea(pathname),
    standalone,
  });
}
