/**
 * Keeping a device's order alerts alive (the PWA review of 2026-11-05). A browser renews a push
 * subscription now and then (`pushsubscriptionchange`), and the platform only knows the old one:
 * the sender's next push to it is refused, it forgets the device, and the alerts stop with nothing
 * said. This browser remembers which store it took alerts for and the subscription it gave
 * (`rememberAlertDevice`), so the admin, when it opens, can give the store the new one
 * (`syncAlertDevice` in `web-push.ts`). A per-browser note for the person who turned alerts on:
 * on a shared device another person's subscription is never taken over, and a device with no note
 * (alerts turned on before it was kept) is left as it is.
 */

export type AlertDevice = { brandId: string; endpoint: string; userId: string };

const KEY = "boutq:alert-device";

export function rememberAlertDevice(device: AlertDevice) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(device));
  } catch {
    // Storage refused: a renewed subscription is given again from the alerts card.
  }
}

export function forgetAlertDevice() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Nothing kept.
  }
}

export function rememberedAlertDevice(): AlertDevice | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<AlertDevice>;
    return raw &&
      typeof raw.brandId === "string" &&
      typeof raw.endpoint === "string" &&
      typeof raw.userId === "string"
      ? { brandId: raw.brandId, endpoint: raw.endpoint, userId: raw.userId }
      : null;
  } catch {
    return null;
  }
}

export type AlertSyncStep =
  /** Nothing to do. */
  | { kind: "none" }
  /** The browser lost the subscription: subscribe again, then tell the store. */
  | { kind: "resubscribe"; brandId: string; oldEndpoint: string }
  /**
   * The push service dropped the subscription the browser still holds (it refused a push with
   * 410 or 404): give it up, subscribe again, and tell the store, keeping the device's choices.
   */
  | { kind: "renew"; brandId: string; oldEndpoint: string }
  /** The browser has a subscription the store does not know: tell the store. */
  | { kind: "register"; brandId: string; oldEndpoint: string | null };

/**
 * What the admin does for this device's alerts when it opens: only for the person who turned them
 * on in this browser, while notifications are allowed, for the store they chose.
 */
export function alertSyncStep(state: {
  permission: NotificationPermission | "unsupported";
  /** The browser's subscription now, if any. */
  endpoint: string | null;
  remembered: AlertDevice | null;
  /** The platform knows `endpoint` for this person (asked only when there is one). */
  known: boolean;
  /** The platform was told by the push service that `endpoint` is gone for good. */
  gone?: boolean;
  /** The person signed in. */
  userId: string;
}): AlertSyncStep {
  const device = state.remembered;
  if (state.permission !== "granted" || !device || device.userId !== state.userId) {
    return { kind: "none" };
  }
  if (!state.endpoint) {
    return { kind: "resubscribe", brandId: device.brandId, oldEndpoint: device.endpoint };
  }
  if (state.known && state.gone) {
    return { kind: "renew", brandId: device.brandId, oldEndpoint: state.endpoint };
  }
  if (device.endpoint !== state.endpoint || !state.known) {
    return {
      kind: "register",
      brandId: device.brandId,
      oldEndpoint: device.endpoint !== state.endpoint ? device.endpoint : null,
    };
  }
  return { kind: "none" };
}

/** What the platform knows of this device's alerts (`web_push_device_state`). */
export type AlertDeviceState = {
  choices: Record<string, unknown>;
  /** Its push service dropped it: no alert reaches it until it subscribes again. */
  gone: boolean;
  lastSentAt: string | null;
  lastFailedAt: string | null;
  lastError: string | null;
};

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

export function readDeviceState(raw: unknown): AlertDeviceState | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  return {
    choices:
      row.choices && typeof row.choices === "object"
        ? (row.choices as Record<string, unknown>)
        : {},
    gone: row.gone === true,
    lastSentAt: text(row.last_sent_at),
    lastFailedAt: text(row.last_failed_at),
    lastError: text(row.last_error),
  };
}

export type AlertHealth =
  /** The platform does not have this device, or its push service dropped it. */
  | { kind: "stopped" }
  /** The last alert to it did not get through. */
  | { kind: "failing"; at: string; reason: string | null }
  | { kind: "working"; at: string }
  /** Nothing sent to it yet. */
  | { kind: "waiting" };

/** What the alerts card says of this device: the latest of its last delivery and its last failure. */
export function alertHealth(state: AlertDeviceState | null): AlertHealth {
  if (!state || state.gone) return { kind: "stopped" };
  const sent = state.lastSentAt ? Date.parse(state.lastSentAt) : 0;
  const failed = state.lastFailedAt ? Date.parse(state.lastFailedAt) : 0;
  if (failed && failed >= sent) {
    return { kind: "failing", at: state.lastFailedAt!, reason: state.lastError };
  }
  if (sent) return { kind: "working", at: state.lastSentAt! };
  return { kind: "waiting" };
}

/** The company whose service carries this device's alerts, as a person knows it. */
export function pushServiceName(endpoint: string): string | null {
  let host = "";
  try {
    host = new URL(endpoint).hostname;
  } catch {
    return null;
  }
  if (host.endsWith("push.apple.com")) return "Apple";
  if (host === "fcm.googleapis.com") return "Google";
  if (host.endsWith("mozilla.com")) return "Mozilla";
  if (host.endsWith("notify.windows.com")) return "Microsoft";
  return null;
}

/** A moment on the card, with Western digits in both languages. */
export function alertTime(iso: string, lang: "ar" | "en"): string {
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-BH-u-nu-latn" : "en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}
