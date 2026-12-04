import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { alertChoice, pushOutcome, pushReason, webPushRequest } from "./web-push.ts";
import { alertIcon } from "./alert-icon.ts";
import {
  describeFailure,
  MAX_ATTEMPTS,
  PUSH_TIMEOUT_MS,
  runQueue,
  subscriptionPatch,
  testAlertMessage,
  type AlertMessage,
  type NativeDevice,
  type PushResult,
  type QueueDeps,
  type QueuedEvent,
  type WebTarget,
} from "./queue.ts";

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  {
    auth: { persistSession: false },
  },
);

// The platform's VAPID keys (secrets VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT); without
// them the installed admin gets no alerts and the merchant app goes on as before.
const vapid = (() => {
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const privateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: Deno.env.get("VAPID_SUBJECT") || "https://boutq.store" };
})();

// Each store's alert picture and address, read once a run.
const storeIcons = new Map<string, string | null>();
async function storeIcon(brandId: string): Promise<string | null> {
  if (storeIcons.has(brandId)) return storeIcons.get(brandId) ?? null;
  const { data } = await supabase
    .from("business_settings")
    .select("favicon_url, logo_url")
    .eq("brand_id", brandId)
    .maybeSingle();
  const icon = alertIcon(data);
  storeIcons.set(brandId, icon);
  return icon;
}
const storeBases = new Map<string, string | null>();
async function storeBase(brandId: string): Promise<string | null> {
  if (storeBases.has(brandId)) return storeBases.get(brandId) ?? null;
  const { data } = await supabase.from("brands").select("slug").eq("id", brandId).maybeSingle();
  const base = data?.slug ? `https://boutq.store/admin/b/${data.slug}` : null;
  storeBases.set(brandId, base);
  return base;
}

/** One message to one browser's push service; never throws, never waits past the timeout. */
async function sendWeb(target: WebTarget, message: AlertMessage): Promise<PushResult> {
  if (!vapid) return { outcome: "failed", status: null, reason: "VAPID keys not set" };
  try {
    const { url, init } = await webPushRequest(target, message, vapid);
    const response = await fetch(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    const outcome = pushOutcome(response.status);
    const reason =
      outcome === "sent"
        ? null
        : pushReason(response.status, await response.text().catch(() => ""));
    if (outcome === "sent") await response.body?.cancel().catch(() => undefined);
    return { outcome, status: response.status, reason };
  } catch (cause) {
    return { outcome: "failed", status: null, reason: describeFailure(cause) };
  }
}

async function markSubscription(id: string, result: PushResult) {
  await supabase
    .from("web_push_subscriptions")
    .update(subscriptionPatch(result, new Date().toISOString()))
    .eq("id", id);
}

const deps: QueueDeps = {
  now: () => Date.now(),
  async due(limit) {
    const { data, error } = await supabase
      .from("push_notification_events")
      .select("*")
      // `processing` with its lease run out: a run that stopped half way.
      .in("status", ["pending", "failed", "processing"])
      .lte("available_at", new Date().toISOString())
      .lt("attempts", MAX_ATTEMPTS)
      .order("created_at")
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as QueuedEvent[];
  },
  async claim(event, leaseUntil) {
    const { data } = await supabase
      .from("push_notification_events")
      .update({
        status: "processing",
        attempts: event.attempts + 1,
        last_error: null,
        available_at: new Date(leaseUntil).toISOString(),
      })
      .eq("id", event.id)
      .eq("attempts", event.attempts)
      .in("status", ["pending", "failed", "processing"])
      .select("id")
      .maybeSingle();
    return Boolean(data);
  },
  storeBase,
  web: vapid
    ? {
        async targets(event) {
          const { data, error } = await supabase.rpc("web_push_targets", {
            p_brand_id: event.brand_id,
            p_event_type: alertChoice(event),
          });
          if (error) throw error;
          return (data ?? []) as WebTarget[];
        },
        async done(eventId) {
          const { data, error } = await supabase
            .from("web_push_deliveries")
            .select("subscription_id")
            .eq("event_id", eventId)
            .in("status", ["sent", "gone"]);
          if (error) throw error;
          return new Set((data ?? []).map((row) => row.subscription_id as string));
        },
        icon: storeIcon,
        send: sendWeb,
        async record(event, target, result, attempt) {
          await supabase.from("web_push_deliveries").upsert(
            {
              event_id: event.id,
              subscription_id: target.id,
              status: result.outcome,
              attempts: attempt,
              last_status: result.status,
              last_error: result.reason?.slice(0, 300) ?? null,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "event_id,subscription_id" },
          );
          await markSubscription(target.id, result);
        },
      }
    : null,
  native: {
    async recipients(event) {
      const { data, error } = await supabase
        .from("push_devices")
        .select("id,expo_push_token,preferences")
        .eq("enabled", true)
        .or(`brand_id.eq.${event.brand_id},brand_id.is.null`);
      if (error) throw error;
      return (data ?? []).filter(
        (device) =>
          (device.preferences as Record<string, unknown> | null)?.[event.event_type] !== false,
      ) as NativeDevice[];
    },
    async done(eventId) {
      const { data, error } = await supabase
        .from("push_delivery_log")
        .select("device_id")
        .eq("event_id", eventId)
        .in("status", ["accepted", "disabled"]);
      if (error) throw error;
      return new Set((data ?? []).map((row) => row.device_id as string));
    },
    async send(event, devices, url) {
      const messages = devices.map((device) => ({
        to: device.expo_push_token,
        sound: "default",
        priority: "high",
        channelId: "boutq-updates",
        title: event.title,
        body: event.body,
        data: { ...(event.payload ?? {}), type: event.event_type, url },
      }));
      const response = await fetch("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(PUSH_TIMEOUT_MS * 2),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.errors?.[0]?.message ?? `Expo ${response.status}`);
      const tickets = Array.isArray(result.data) ? result.data : [result.data];
      for (let i = 0; i < devices.length; i += 1) {
        const ticket = tickets[i] ?? {};
        const device = devices[i];
        const disabled = ticket.details?.error === "DeviceNotRegistered";
        if (disabled)
          await supabase.from("push_devices").update({ enabled: false }).eq("id", device.id);
        await supabase.from("push_delivery_log").upsert(
          {
            event_id: event.id,
            device_id: device.id,
            status: disabled ? "disabled" : ticket.status === "ok" ? "accepted" : "failed",
            provider_ticket_id: ticket.id ?? null,
            error_message: ticket.message ?? null,
          },
          { onConflict: "event_id,device_id" },
        );
      }
    },
  },
  async finish(eventId) {
    await supabase
      .from("push_notification_events")
      .update({ status: "processed", processed_at: new Date().toISOString() })
      .eq("id", eventId);
  },
  async retry(eventId, error, at) {
    await supabase
      .from("push_notification_events")
      .update({ status: "failed", last_error: error, available_at: new Date(at).toISOString() })
      .eq("id", eventId);
  },
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

async function secretsEqual(left: string, right: string): Promise<boolean> {
  if (!left || !right) return false;
  const encoder = new TextEncoder();
  const [leftHash, rightHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(left)),
    crypto.subtle.digest("SHA-256", encoder.encode(right)),
  ]);
  const leftBytes = new Uint8Array(leftHash);
  const rightBytes = new Uint8Array(rightHash);
  let mismatch = 0;
  for (let index = 0; index < leftBytes.length; index += 1) {
    mismatch |= leftBytes[index] ^ rightBytes[index];
  }
  return mismatch === 0;
}

/**
 * A person's test from their device's alerts card: a real push through Apple's, Google's or
 * Mozilla's service to their own subscription, answered with what the push service said.
 */
async function testAlert(token: string, test: { endpoint?: unknown; lang?: unknown }) {
  const { data: auth } = await supabase.auth.getUser(token);
  if (!auth?.user) return json({ error: "Unauthorized" }, 401);
  if (!vapid) return json({ outcome: "not_configured", status: null, reason: null });
  const endpoint = typeof test.endpoint === "string" ? test.endpoint : "";
  const { data: target } = await supabase
    .from("web_push_subscriptions")
    .select("id,endpoint,p256dh,auth")
    .eq("endpoint", endpoint)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!target) return json({ outcome: "unknown_device", status: null, reason: null });
  const result = await sendWeb(target as WebTarget, testAlertMessage(test.lang));
  await markSubscription(target.id, result).catch(() => undefined);
  return json(result);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authz = req.headers.get("authorization") ?? "";
  const cronSecretHeader = req.headers.get("x-cron-secret") ?? "";
  const token = authz.toLowerCase().startsWith("bearer ") ? authz.slice(7).trim() : "";
  const request = (await req.json().catch(() => ({}))) as { test?: Record<string, unknown> };
  if (request?.test && typeof request.test === "object") return testAlert(token, request.test);

  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("CRON_SECRET") ?? "";

  const [isServiceRole, isCronSecret, isCronHeader] = await Promise.all([
    secretsEqual(token, serviceRoleKey),
    secretsEqual(token, cronSecret),
    secretsEqual(cronSecretHeader, cronSecret),
  ]);

  if (!isServiceRole && !isCronSecret && !isCronHeader) {
    return json({ error: "Unauthorized" }, 401);
  }

  // Materialize reminders whose three-day waiting period has elapsed.
  const { data: due } = await supabase
    .from("order_review_requests")
    .select("id,brand_id,order_id,orders(invoice_number)")
    .lte("eligible_at", new Date().toISOString())
    .in("status", ["scheduled", "ready"])
    .limit(50);
  for (const reminder of due ?? []) {
    const invoice = (reminder as any).orders?.invoice_number ?? "—";
    await supabase.from("push_notification_events").upsert(
      {
        brand_id: reminder.brand_id,
        event_type: "review_due",
        entity_type: "review_request",
        entity_id: reminder.id,
        dedupe_key: `review-due:${reminder.id}`,
        title: "حان موعد طلب التقييم",
        body: `الطلب #${invoice} جاهز لإرسال رابط التقييم`,
        target_url: "/reviews",
        payload: { request_id: reminder.id, order_id: reminder.order_id },
      },
      { onConflict: "brand_id,dedupe_key", ignoreDuplicates: true },
    );
  }

  try {
    const { events, sent } = await runQueue(deps);
    return json({ ok: true, events, sent });
  } catch (cause) {
    return json({ error: describeFailure(cause) }, 500);
  }
});
