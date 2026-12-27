import {
  alertSyncStep,
  forgetAlertDevice,
  rememberAlertDevice,
  rememberedAlertDevice,
} from "@/lib/alert-device";
import { getCurrentUser } from "@/lib/auth/session";
import {
  fetchAlertChoices,
  fetchAlertDeviceState,
  registerWebPushSubscription,
  removeWebPushSubscription,
  saveAlertChoices,
  sendAlertTest,
  type AlertTestAnswer,
} from "@/lib/data/push";
import type { AlertDeviceState } from "@/lib/alert-device";
import { browserOnline } from "@/lib/browser-connectivity";
import { waitForAdminWorker } from "@/lib/admin-worker-activation";

/**
 * Order alerts while the installed admin is closed (Web Push; the owner's request of 2026-10-27).
 * A member turns them on per device (`OrderAlertsSettings`): the browser asks permission, the
 * service worker (`public/admin-sw.js`) is registered for `/admin/`, and the browser's subscription
 * is kept by `register_web_push_subscription`; the push sender delivers each new order of the
 * store to it (`supabase/functions/send-mobile-push/web-push.ts`). The sound is the device's own
 * notification sound: a page cannot play its chime while it is closed.
 */

/** The platform's public VAPID key (its private half is the push sender's secret). */
// prettier-ignore
export const VAPID_PUBLIC_KEY = "BF7pwTsbHu-eE0lo3szbjRl9gmt9l5AeoD57e4h1b5kLRw_Yh6ARvbOBdouNY0h5GzrwAPbAzNa6nGDG5Ka2X6Y"; // gitleaks:allow (a public key)

export const ADMIN_WORKER = "/admin-sw.js";
/**
 * The worker covers `/admin` itself, the installed app's start: the server sends `/admin/` to
 * `/admin`, which a `/admin/` scope did not cover. Devices that turned alerts on before keep their
 * subscription under the old scope (`LEGACY_SCOPE`), served by the same worker file.
 */
export const ADMIN_SCOPE = "/admin";
export const LEGACY_SCOPE = "/admin/";

export type AlertsAvailability = "supported" | "needs-install" | "unsupported";

/**
 * Whether this device can take alerts: an iPhone or iPad only from the app added to its home
 * screen (iOS 16.4 and later; Safari's tabs have no push), everything else from a browser that
 * has service workers, push and notifications.
 */
export function alertsAvailability(device: {
  serviceWorker: boolean;
  pushManager: boolean;
  notification: boolean;
  ios: boolean;
  standalone: boolean;
}): AlertsAvailability {
  if (device.ios && !device.standalone) return "needs-install";
  if (!device.serviceWorker || !device.pushManager || !device.notification) return "unsupported";
  return "supported";
}

export function thisDevice() {
  if (typeof window === "undefined") {
    return {
      serviceWorker: false,
      pushManager: false,
      notification: false,
      ios: false,
      standalone: false,
    };
  }
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac; a touch screen tells them apart.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return {
    serviceWorker: "serviceWorker" in navigator,
    pushManager: "PushManager" in window,
    notification: "Notification" in window,
    ios,
    standalone,
  };
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** The admin's worker registrations: the current scope first, then the one from before. */
async function adminRegistrations(): Promise<ServiceWorkerRegistration[]> {
  if (!("serviceWorker" in navigator)) return [];
  const all = await navigator.serviceWorker.getRegistrations();
  const at = (scope: string) => all.find((r) => new URL(r.scope).pathname === scope) ?? null;
  return [at(ADMIN_SCOPE), at(LEGACY_SCOPE)].filter(
    (r): r is ServiceWorkerRegistration => r !== null,
  );
}

/** This device's subscription for alerts, if it has one (under either scope). */
export async function currentAlertSubscription(): Promise<PushSubscription | null> {
  for (const registration of await adminRegistrations()) {
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) return subscription;
  }
  return null;
}

/**
 * Registers the admin's worker for every member, not only those with alerts on: it is what makes
 * the installed app open without a connection (its offline page) and keeps alerts working when the
 * browser renews a subscription. Registering again is harmless; a refusal is ignored.
 */
export async function ensureAdminWorker(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register(ADMIN_WORKER, {
      scope: ADMIN_SCOPE,
      updateViaCache: "none",
    });
  } catch {
    // A private window or a browser setting can refuse it: the admin works as a website.
  }
}

async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  const registration = await navigator.serviceWorker.register(ADMIN_WORKER, {
    scope: ADMIN_SCOPE,
    updateViaCache: "none",
  });
  return waitForAdminWorker(registration);
}

/**
 * Turns alerts on for this device and the store: called from a tap, so the browser's question is
 * asked at once. "blocked" when the person said no (only the browser's settings can undo it).
 */
export async function turnOnOrderAlerts(brandId: string): Promise<"on" | "blocked"> {
  if (!browserOnline()) throw new Error("OFFLINE_WRITE");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "blocked";
  await pendingSync;
  const registration = await activeRegistration();
  // A subscription from before (under either scope) is kept: the device is the same. One its push
  // service dropped is given up for a new one, which keeps its choices.
  let subscription = await currentAlertSubscription();
  const user = await getCurrentUser();
  const remembered = rememberedAlertDevice();
  let oldEndpoint: string | null =
    remembered?.userId === user?.id && remembered?.endpoint !== subscription?.endpoint
      ? (remembered?.endpoint ?? null)
      : null;
  if (subscription) {
    const state = await fetchAlertDeviceState(subscription.endpoint);
    if (state?.gone) {
      oldEndpoint = subscription.endpoint;
      await subscription.unsubscribe().catch(() => false);
      subscription = null;
    }
  }
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
  });
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error("PUSH_SUBSCRIPTION_INCOMPLETE");
  await giveSubscription(brandId, subscription, oldEndpoint, user?.id ?? null);
  return "on";
}

/** Gives the store this browser's subscription, under the person's alert choices so far. */
async function giveSubscription(
  brandId: string,
  subscription: PushSubscription,
  oldEndpoint: string | null,
  userId: string | null,
) {
  const { endpoint, keys } = subscription.toJSON();
  if (!endpoint || !keys?.p256dh || !keys.auth) throw new Error("PUSH_SUBSCRIPTION_INCOMPLETE");
  // The old subscription's choices, while the platform still has it.
  const choices = oldEndpoint ? await fetchAlertChoices(oldEndpoint) : null;
  await registerWebPushSubscription({
    brandId,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    deviceName: navigator.userAgent.slice(0, 180),
  });
  if (choices) {
    const kept = Object.fromEntries(
      Object.entries(choices).filter(
        (entry): entry is [string, boolean] => typeof entry[1] === "boolean",
      ),
    );
    if (Object.keys(kept).length) await saveAlertChoices(endpoint, kept);
  }
  if (oldEndpoint && oldEndpoint !== endpoint) {
    await removeWebPushSubscription(oldEndpoint).catch(() => undefined);
  }
  if (userId) rememberAlertDevice({ brandId, endpoint, userId });
}

/**
 * What the admin did for this device's alerts when it opened: nothing was needed, it repaired
 * them, or it could not and a tap is needed (an iPhone may let only a tap take a new subscription).
 */
export type AlertSyncResult =
  | { kind: "none" }
  | { kind: "repaired" }
  | { kind: "permission-blocked" }
  | { kind: "needs-tap"; brandId: string };

/**
 * When the admin opens (and when the worker says the browser renewed the subscription): keeps the
 * alerts this person turned on in this browser working (`alertSyncStep`). Quiet: a refusal (the
 * person lost the permission, the store is gone) leaves things as they are.
 */
let pendingSync: Promise<AlertSyncResult> | undefined;
let turningOff = false;

export function syncAlertDevice(): Promise<AlertSyncResult> {
  if (turningOff) return Promise.resolve({ kind: "none" });
  pendingSync ??= repairAlertDevice().finally(() => {
    pendingSync = undefined;
  });
  return pendingSync;
}

async function repairAlertDevice(): Promise<AlertSyncResult> {
  if (!browserOnline() || typeof window === "undefined" || !("Notification" in window))
    return { kind: "none" };
  let brandId: string | null = null;
  try {
    const remembered = rememberedAlertDevice();
    if (!remembered) return { kind: "none" };
    const user = await getCurrentUser();
    if (!user || remembered.userId !== user.id) return { kind: "none" };
    if (Notification.permission !== "granted") return { kind: "permission-blocked" };
    const subscription = await currentAlertSubscription();
    // Not knowing (no connection, the platform did not answer) changes nothing.
    const state: AlertDeviceState | null = subscription
      ? await fetchAlertDeviceState(subscription.endpoint)
      : null;
    const step = alertSyncStep({
      permission: Notification.permission,
      endpoint: subscription?.endpoint ?? null,
      remembered,
      known: state !== null,
      gone: state?.gone ?? false,
      userId: user.id,
    });
    if (step.kind === "none") return { kind: "none" };
    brandId = step.brandId;
    let current = subscription;
    if (step.kind === "renew" && current) {
      await current.unsubscribe().catch(() => false);
      current = null;
    }
    current ??= await (
      await activeRegistration()
    ).pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(VAPID_PUBLIC_KEY),
    });
    await giveSubscription(step.brandId, current, step.oldEndpoint, user.id);
    return { kind: "repaired" };
  } catch {
    // The admin asks for a tap (`AdminAppDevice`), and the alerts card offers it too.
    return brandId ? { kind: "needs-tap", brandId } : { kind: "none" };
  }
}

/** Turns alerts off for this device: the platform forgets it, then the browser does. */
export async function turnOffOrderAlerts(): Promise<void> {
  if (!browserOnline()) throw new Error("OFFLINE_WRITE");
  turningOff = true;
  try {
    await pendingSync;
    const subscription = await currentAlertSubscription();
    const remembered = rememberedAlertDevice();
    const user = await getCurrentUser();
    const previous = remembered?.userId === user?.id ? remembered?.endpoint : null;
    const endpoint = subscription?.endpoint ?? previous;
    if (endpoint) await removeWebPushSubscription(endpoint);
    // Once the platform accepts the removal, never auto-repair an explicitly disabled device.
    if (previous && previous !== endpoint) await removeWebPushSubscription(previous);
    forgetAlertDevice();
    await subscription?.unsubscribe();
  } finally {
    turningOff = false;
  }
}

/**
 * A real alert to this device, sent by the push sender through its push service (Apple's,
 * Google's…), so the whole way an order's alert takes is tried: answers what the service said.
 */
export async function sendDeviceTest(lang: "ar" | "en"): Promise<AlertTestAnswer> {
  const subscription = await currentAlertSubscription();
  if (!subscription) return { outcome: "unknown_device", status: null, reason: null };
  return sendAlertTest(subscription.endpoint, lang);
}

/** What the platform knows of this device's alerts, or null when it has no subscription for it. */
export async function deviceAlertState(): Promise<{
  endpoint: string;
  state: AlertDeviceState | null;
} | null> {
  const subscription = await currentAlertSubscription();
  if (!subscription) return null;
  return {
    endpoint: subscription.endpoint,
    state: await fetchAlertDeviceState(subscription.endpoint),
  };
}

/** This device's alert choices, or null when it takes no alerts. */
export async function deviceAlertChoices(): Promise<Record<string, unknown> | null> {
  const subscription = await currentAlertSubscription();
  return subscription ? fetchAlertChoices(subscription.endpoint) : null;
}

/** Turns one kind of alert on or off for this device; answers every choice as saved. */
export async function setDeviceAlertChoice(
  kind: string,
  on: boolean,
): Promise<Record<string, unknown>> {
  const subscription = await currentAlertSubscription();
  if (!subscription) throw new Error("NO_SUBSCRIPTION");
  return saveAlertChoices(subscription.endpoint, { [kind]: on });
}
