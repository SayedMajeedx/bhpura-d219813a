import { queryOptions, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { readDeviceState, type AlertDeviceState } from "@/lib/alert-device";

/**
 * Push notifications: a brand's customer app devices and marketing campaigns
 * (the Communications push centre), and the device registrations the native
 * app shells send on start-up.
 */

export const pushKeys = {
  all: (brandId: string) => ["push", brandId] as const,
  devices: (brandId: string) => [...pushKeys.all(brandId), "devices"] as const,
  campaigns: (brandId: string) => [...pushKeys.all(brandId), "campaigns"] as const,
};

/** The brand's customer devices that have notifications on. */
export async function fetchPushDevices(brandId: string) {
  const { data, error } = await supabase
    .from("customer_push_devices")
    .select("id,customer_id,enabled,marketing_enabled")
    .eq("brand_id", brandId)
    .eq("enabled", true);
  if (error) throw error;
  return data ?? [];
}

/** The brand's latest 30 marketing notifications with their delivery counts, newest first. */
export async function fetchPushCampaigns(brandId: string) {
  const { data, error } = await supabase
    .from("customer_push_events")
    .select(
      "id,title,body,status,customer_id,recipient_count,accepted_count,failed_count,created_at",
    )
    .eq("brand_id", brandId)
    .eq("event_type", "marketing")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw error;
  return data ?? [];
}

export const pushQueries = {
  devices: (brandId: string) =>
    queryOptions({
      queryKey: pushKeys.devices(brandId),
      queryFn: () => fetchPushDevices(brandId),
      enabled: Boolean(brandId),
    }),
  campaigns: (brandId: string) =>
    queryOptions({
      queryKey: pushKeys.campaigns(brandId),
      queryFn: () => fetchPushCampaigns(brandId),
      enabled: Boolean(brandId),
    }),
};

/** The brand's push lists are stale after a campaign is queued. */
export function invalidatePush(qc: QueryClient, brandId: string) {
  return qc.invalidateQueries({ queryKey: pushKeys.all(brandId) });
}

/**
 * Where a tapped campaign notification opens: the brand's own storefront, its
 * custom domain or else `https://<slug>.boutq.store`. Always absolute: the
 * customer's phone opens it (unlike `getStorefrontUrl`, which returns a
 * relative path on localhost).
 */
export function campaignTargetUrl(brand: { slug: string; custom_domain?: string | null }) {
  const domain = brand.custom_domain?.trim();
  if (domain) return `https://${domain}`;
  return `https://${brand.slug.trim().toLowerCase()}.boutq.store`;
}

/** The example shown in the campaign title box: the store's own name, never another store's. */
export function campaignTitleExample(
  brand: { name_en?: string | null; name_ar?: string | null },
  lang: "ar" | "en",
) {
  const en = brand.name_en?.trim();
  const ar = brand.name_ar?.trim();
  const name = lang === "ar" ? ar || en : en || ar;
  if (!name) return lang === "ar" ? "وصل الجديد" : "New arrivals";
  return lang === "ar" ? `وصل الجديد من ${name}` : `New at ${name}`;
}

/**
 * Queues a marketing notification to every subscribed customer of the brand,
 * or to one customer. A missing customer is omitted: the function defaults it
 * to NULL (everyone).
 */
export async function createPushCampaign(args: {
  brandId: string;
  title: string;
  body: string;
  customerId?: string | null;
  targetUrl: string;
}) {
  const { error } = await supabase.rpc("create_customer_push_campaign", {
    p_brand_id: args.brandId,
    p_title: args.title,
    p_body: args.body,
    p_customer_id: args.customerId ?? undefined,
    p_target_url: args.targetUrl,
  });
  if (error) throw error;
}

/**
 * An installed admin's browser subscription for order alerts (src/lib/web-push.ts): kept for the
 * store being looked at, by staff who handle its orders (`register_web_push_subscription`).
 */
export async function registerWebPushSubscription(sub: {
  brandId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceName: string;
}) {
  const { error } = await supabase.rpc("register_web_push_subscription", {
    p_brand_id: sub.brandId,
    p_endpoint: sub.endpoint,
    p_p256dh: sub.p256dh,
    p_auth: sub.auth,
    p_device_name: sub.deviceName,
  });
  if (error) throw error;
}

/** The alerts a device takes (its own subscription only), or null when it has none. */
export async function fetchAlertChoices(endpoint: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabase.rpc("web_push_alert_choices", { p_endpoint: endpoint });
  if (error) throw error;
  return (data as Record<string, unknown> | null) ?? null;
}

/**
 * What the platform knows of a device's alerts (its own subscription only): its choices, whether
 * its push service dropped it, its last delivery and its last failure. Null when it has none.
 */
export async function fetchAlertDeviceState(endpoint: string): Promise<AlertDeviceState | null> {
  const { data, error } = await supabase.rpc("web_push_device_state", { p_endpoint: endpoint });
  if (error) throw error;
  return readDeviceState(data);
}

/** What the push service answered a device's test alert (`send-mobile-push`, `testAlert`). */
export type AlertTestAnswer = {
  outcome: "sent" | "gone" | "failed" | "unknown_device" | "not_configured";
  status: number | null;
  reason: string | null;
};

/** A real alert to this device through its push service, sent by the push sender at once. */
export async function sendAlertTest(endpoint: string, lang: "ar" | "en"): Promise<AlertTestAnswer> {
  const { data, error } = await supabase.functions.invoke("send-mobile-push", {
    body: { test: { endpoint, lang } },
  });
  if (error) throw error;
  const answer = (data ?? {}) as Partial<AlertTestAnswer>;
  if (!answer.outcome) throw new Error("ALERT_TEST_NO_ANSWER");
  return { outcome: answer.outcome, status: answer.status ?? null, reason: answer.reason ?? null };
}

/** Saves some of a device's alert choices; the database keeps known kinds only, and answers all. */
export async function saveAlertChoices(
  endpoint: string,
  choices: Record<string, boolean>,
): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.rpc("set_web_push_alert_choices", {
    p_endpoint: endpoint,
    p_choices: choices,
  });
  if (error) throw error;
  return (data as Record<string, unknown>) ?? {};
}

/** This device stops receiving order alerts (the person's own subscription only). */
export async function removeWebPushSubscription(endpoint: string) {
  const { error } = await supabase.rpc("remove_web_push_subscription", { p_endpoint: endpoint });
  if (error) throw error;
}

/** The merchant app shell registers its device for staff notifications (best-effort). */
export async function registerMobilePushDevice(device: {
  token: string;
  enabled: boolean;
  platform: "ios" | "android";
  deviceName: string;
  preferences: Json;
}) {
  await supabase.rpc("register_mobile_push_device", {
    p_token: device.token,
    p_enabled: device.enabled,
    p_platform: device.platform,
    p_device_name: device.deviceName,
    p_preferences: device.preferences,
  });
}

/**
 * The storefront app shell registers a signed-in customer's device (best-effort:
 * it only succeeds once the customer is authenticated, and the shell repeats it
 * after each navigation).
 */
export async function registerCustomerPushDevice(device: {
  brandSlug: string;
  token: string;
  enabled: boolean;
  orderUpdates: boolean;
  marketing: boolean;
  platform: "ios" | "android";
  deviceName: string;
  tokenProvider: string;
}) {
  await supabase.rpc("register_customer_push_device", {
    p_brand_slug: device.brandSlug,
    p_token: device.token,
    p_enabled: device.enabled,
    p_order_updates: device.orderUpdates,
    p_marketing: device.marketing,
    p_platform: device.platform,
    p_device_name: device.deviceName,
    p_token_provider: device.tokenProvider,
  });
}
