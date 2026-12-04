import { describe, expect, it, vi } from "vitest";
import {
  ADMIN_HOME,
  LEASE_MS,
  MAX_ATTEMPTS,
  RUN_BUDGET_MS,
  alertMessage,
  retryAt,
  runQueue,
  subscriptionPatch,
  testAlertMessage,
  type NativeDevice,
  type PushResult,
  type QueueDeps,
  type QueuedEvent,
  type WebTarget,
} from "../supabase/functions/send-mobile-push/queue";
import { pushReason } from "../supabase/functions/send-mobile-push/web-push";
import { answer, preflight } from "../supabase/functions/send-mobile-push/http";

// The push sender's queue (the owner's request of 2026-12-04: an alert must always arrive), run
// over an in-memory queue with the same rules as the database's, and push services that answer as
// told. Before it, the installed admins were sent each event on its first attempt only: a push
// service that failed that minute lost the alert, and a run that stopped half way left its events
// claimed for good.

type Row = QueuedEvent & { status: string; available_at: number; last_error: string | null };

const phone: WebTarget = {
  id: "phone",
  endpoint: "https://web.push.apple.com/p",
  p256dh: "k",
  auth: "a",
};
const laptop: WebTarget = {
  id: "laptop",
  endpoint: "https://fcm.googleapis.com/l",
  p256dh: "k",
  auth: "a",
};
const app: NativeDevice = { id: "app-1", expo_push_token: "ExponentPushToken[x]" };

const sent = (): PushResult => ({ outcome: "sent", status: 201, reason: null });
const failed = (reason = "503 busy"): PushResult => ({ outcome: "failed", status: 503, reason });
const gone = (): PushResult => ({ outcome: "gone", status: 410, reason: "410 Unregistered" });

function queue(options: {
  web?: WebTarget[];
  native?: NativeDevice[];
  answers?: Record<string, Array<PushResult | Error>>;
  nativeFails?: number;
  webTargetsFail?: number;
  noWeb?: boolean;
  slowSend?: number;
}) {
  let clock = Date.UTC(2026, 11, 4, 10);
  const rows: Row[] = [];
  const webDone = new Map<string, Map<string, string>>();
  const nativeDone = new Map<string, Set<string>>();
  const pushes: Array<{ device: string; event: string; url: string }> = [];
  const patches: Array<{ device: string; patch: Record<string, string | null> }> = [];
  let nativeFails = options.nativeFails ?? 0;
  let webTargetsFail = options.webTargetsFail ?? 0;

  const deps: QueueDeps = {
    now: () => clock,
    // The database's rule: pending, failed or a lease run out; under the attempt limit; oldest first.
    due: async (limit) =>
      rows
        .filter(
          (r) =>
            ["pending", "failed", "processing"].includes(r.status) &&
            r.available_at <= clock &&
            r.attempts < MAX_ATTEMPTS,
        )
        .slice(0, limit)
        .map((r) => ({ ...r })),
    claim: async (event, leaseUntil) => {
      const row = rows.find((r) => r.id === event.id)!;
      if (row.attempts !== event.attempts) return false;
      Object.assign(row, {
        status: "processing",
        attempts: row.attempts + 1,
        available_at: leaseUntil,
      });
      return true;
    },
    storeBase: async () => "https://boutq.store/admin/b/pura",
    web: options.noWeb
      ? null
      : {
          targets: async () => {
            if (webTargetsFail > 0) {
              webTargetsFail -= 1;
              throw new Error("connection reset");
            }
            return options.web ?? [];
          },
          done: async (eventId) =>
            new Set(
              [...(webDone.get(eventId) ?? new Map())]
                .filter(([, status]) => status !== "failed")
                .map(([id]) => id),
            ),
          icon: async () => null,
          send: async (target, message) => {
            if (options.slowSend) clock += options.slowSend;
            pushes.push({ device: target.id, event: message.tag, url: message.url });
            const next = options.answers?.[target.id]?.shift() ?? sent();
            if (next instanceof Error) throw next;
            return next;
          },
          record: async (event, target, result) => {
            const map = webDone.get(event.id) ?? new Map();
            map.set(target.id, result.outcome);
            webDone.set(event.id, map);
            patches.push({ device: target.id, patch: subscriptionPatch(result, "now") });
          },
        },
    native: {
      recipients: async () => options.native ?? [],
      done: async (eventId) => nativeDone.get(eventId) ?? new Set(),
      send: async (event, devices) => {
        if (nativeFails > 0) {
          nativeFails -= 1;
          throw new Error("Expo 502");
        }
        for (const d of devices) {
          pushes.push({ device: d.id, event: event.id, url: "" });
          nativeDone.set(event.id, new Set([...(nativeDone.get(event.id) ?? []), d.id]));
        }
      },
    },
    finish: async (id) => {
      Object.assign(
        rows.find((r) => r.id === id)!,
        { status: "processed" },
      );
    },
    retry: async (id, error, at) => {
      Object.assign(
        rows.find((r) => r.id === id)!,
        { status: "failed", last_error: error, available_at: at },
      );
    },
  };

  const add = (id: string) =>
    rows.push({
      id,
      brand_id: "pura",
      event_type: "order_new",
      entity_id: `order-${id}`,
      title: "طلب جديد #1042",
      body: "Sara — 25.000",
      target_url: `/orders/order-${id}`,
      payload: { channel: "storefront" },
      attempts: 0,
      status: "pending",
      available_at: clock,
      last_error: null,
    });
  const later = (ms: number) => (clock += ms);
  const row = (id: string) => rows.find((r) => r.id === id)!;
  const to = (device: string) => pushes.filter((p) => p.device === device);
  return { deps, add, later, row, pushes, to, patches };
}

describe("an event's alert to the installed admins", () => {
  it("goes to every device that wants it, once, and opens the order", async () => {
    const q = queue({ web: [phone, laptop], native: [app] });
    q.add("e1");
    expect(await runQueue(q.deps)).toMatchObject({ events: 1, processed: 1, sent: 3 });
    expect(q.row("e1").status).toBe("processed");
    expect(q.to("phone")).toEqual([
      {
        device: "phone",
        event: "order_new-order-e1",
        url: "https://boutq.store/admin/b/pura/orders/order-e1",
      },
    ]);
    // Nothing is due any more: a later run sends nothing again.
    q.later(60_000);
    expect(await runQueue(q.deps)).toMatchObject({ events: 0, sent: 0 });
    expect(q.pushes).toHaveLength(3);
  });

  it("is sent again to the device whose push service failed, and only to it", async () => {
    const q = queue({ web: [phone, laptop], native: [app], answers: { phone: [failed()] } });
    q.add("e1");
    await runQueue(q.deps);
    expect(q.row("e1")).toMatchObject({ status: "failed", attempts: 1 });
    expect(q.row("e1").last_error).toContain("503 busy");

    // Not before its time (2 minutes after the first attempt).
    q.later(60_000);
    expect(await runQueue(q.deps)).toMatchObject({ events: 0 });
    q.later(60_000);
    await runQueue(q.deps);
    expect(q.row("e1")).toMatchObject({ status: "processed", attempts: 2 });
    expect(q.to("phone")).toHaveLength(2);
    expect(q.to("laptop")).toHaveLength(1);
    expect(q.to("app-1")).toHaveLength(1);
  });

  it("tries a push service that does not answer again, as a failure, never stopping the run", async () => {
    const timeout = Object.assign(new Error("signal timed out"), { name: "TimeoutError" });
    const q = queue({ web: [phone], answers: { phone: [timeout] } });
    q.add("e1");
    q.add("e2");
    await runQueue(q.deps);
    expect(q.row("e1").last_error).toContain("no answer in time");
    expect(q.row("e2").status).toBe("processed");
  });

  it("never sends again to a device its push service dropped, and says so on the device", async () => {
    const q = queue({ web: [phone, laptop], answers: { phone: [gone()], laptop: [failed()] } });
    q.add("e1");
    await runQueue(q.deps);
    expect(q.patches.find((p) => p.device === "phone")?.patch).toMatchObject({
      gone_at: "now",
      last_error: "410 Unregistered",
    });
    q.later(2 * 60_000);
    await runQueue(q.deps);
    expect(q.to("phone")).toHaveLength(1);
    expect(q.to("laptop")).toHaveLength(2);
  });

  it("is tried again when the devices could not be read, the merchant app's devices not twice", async () => {
    const q = queue({ web: [phone], native: [app], webTargetsFail: 1 });
    q.add("e1");
    await runQueue(q.deps);
    expect(q.row("e1").status).toBe("failed");
    expect(q.to("app-1")).toHaveLength(1);
    q.later(2 * 60_000);
    await runQueue(q.deps);
    expect(q.row("e1").status).toBe("processed");
    expect(q.to("phone")).toHaveLength(1);
    expect(q.to("app-1")).toHaveLength(1);
  });

  it("reaches the installed admins when the merchant app's service is down, and only them once", async () => {
    const q = queue({ web: [phone], native: [app], nativeFails: 1 });
    q.add("e1");
    await runQueue(q.deps);
    expect(q.to("phone")).toHaveLength(1);
    expect(q.row("e1").last_error).toContain("app: Expo 502");
    q.later(2 * 60_000);
    await runQueue(q.deps);
    expect(q.to("phone")).toHaveLength(1);
    expect(q.to("app-1")).toHaveLength(1);
    expect(q.row("e1").status).toBe("processed");
  });

  it("stops after its last attempt, keeping why", async () => {
    const q = queue({
      web: [phone],
      answers: { phone: Array.from({ length: 9 }, () => failed("403 BadJwtToken")) },
    });
    q.add("e1");
    for (let run = 0; run < 8; run += 1) {
      await runQueue(q.deps);
      q.later(31 * 60_000);
    }
    expect(q.row("e1")).toMatchObject({ status: "failed", attempts: MAX_ATTEMPTS });
    expect(q.row("e1").last_error).toContain("403 BadJwtToken");
    expect(q.to("phone")).toHaveLength(MAX_ATTEMPTS);
  });
});

describe("a run that stopped half way", () => {
  it("leaves its event to a later run once the lease has run out", async () => {
    const q = queue({ web: [phone] });
    q.add("e1");
    // A run claimed it and was killed before sending.
    await q.deps.claim(q.row("e1"), q.deps.now() + LEASE_MS);
    expect(await runQueue(q.deps)).toMatchObject({ events: 0 });
    q.later(LEASE_MS);
    await runQueue(q.deps);
    expect(q.row("e1")).toMatchObject({ status: "processed", attempts: 2 });
    expect(q.to("phone")).toHaveLength(1);
  });

  it("is never two runs sending the same event", async () => {
    const q = queue({ web: [phone] });
    q.add("e1");
    await Promise.all([runQueue(q.deps), runQueue(q.deps)]);
    expect(q.to("phone")).toHaveLength(1);
  });

  it("stops taking new events inside the function's time limit", async () => {
    const q = queue({ web: [phone], slowSend: 40_000 });
    for (const id of ["e1", "e2", "e3", "e4"]) q.add(id);
    const result = await runQueue(q.deps);
    expect(result.processed).toBeLessThan(4);
    expect(result.processed * 40_000).toBeLessThanOrEqual(RUN_BUDGET_MS + 40_000);
    // The rest are still due for the next run.
    expect(q.row("e4").status).toBe("pending");
  });
});

describe("the words and addresses of an alert", () => {
  it("opens the admin when the store is not known, never another store", () => {
    const event = {
      id: "e",
      brand_id: "b",
      event_type: "order_new",
      title: "t",
      body: "b",
      attempts: 0,
      target_url: "/orders/1",
    };
    expect(alertMessage(event, null, null).url).toBe(ADMIN_HOME);
    expect(alertMessage(event, "https://boutq.store/admin/b/zh", null)).toMatchObject({
      url: "https://boutq.store/admin/b/zh/orders/1",
      tag: "order_new-e",
    });
  });

  it("waits 2, 4, 8 and 16 minutes between attempts, never more than half an hour", () => {
    expect([1, 2, 3, 4, 6].map((a) => retryAt(a, 0) / 60_000)).toEqual([2, 4, 8, 16, 30]);
  });

  it("writes a delivery's answer on the device", () => {
    expect(subscriptionPatch(sent(), "t")).toEqual({ last_sent_at: "t" });
    expect(subscriptionPatch(failed("429 slow down"), "t")).toEqual({
      last_failed_at: "t",
      last_error: "429 slow down",
    });
    expect(subscriptionPatch(gone(), "t")).toMatchObject({ gone_at: "t", last_failed_at: "t" });
  });

  it("tests a device in the person's language", () => {
    expect(testAlertMessage("en").body).toMatch(/^Test alert/);
    expect(testAlertMessage("ar").body).toMatch(/^تنبيه تجريبي/);
    expect(testAlertMessage(undefined).tag).toBe("boutq-test");
  });

  it("keeps a push service's refusal in a few words", () => {
    expect(pushReason(403, '{"reason":"BadJwtToken"}')).toBe("403 BadJwtToken");
    expect(pushReason(410, '{"code":410,"errno":106,"message":"Request did not validate"}')).toBe(
      "410 Request did not validate",
    );
    expect(pushReason(400, "<html><body><h1>Bad   Request</h1></body></html>")).toBe(
      "400 Bad Request",
    );
    expect(pushReason(null, "")).toBe("no answer");
    expect(pushReason(500, "x".repeat(900)).length).toBeLessThanOrEqual(300);
  });
});

it("is quiet while there is nothing to send", async () => {
  const q = queue({ noWeb: true });
  const due = vi.spyOn(q.deps, "due");
  expect(await runQueue(q.deps)).toEqual({ events: 0, processed: 0, sent: 0 });
  expect(due).toHaveBeenCalledTimes(1);
});

// The alerts card asks the sender from the admin's page, on another origin: the push went out and
// the card still said the sender could not be reached, as the browser hid the answer from it.
describe("the sender's answers to the admin's page", () => {
  const FUNCTION = "https://project.supabase.co/functions/v1/send-mobile-push";

  it("answers the browser's question before a test, running nothing", async () => {
    const asked = new Request(FUNCTION, {
      method: "OPTIONS",
      headers: {
        Origin: "https://boutq.store",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization, apikey, content-type, x-client-info",
      },
    });
    const reply = preflight(asked)!;
    expect(reply.status).toBe(204);
    expect(reply.headers.get("access-control-allow-origin")).toBe("*");
    expect(reply.headers.get("access-control-allow-methods")).toContain("POST");
    expect(reply.headers.get("access-control-allow-headers")).toBe(
      "authorization, apikey, content-type, x-client-info",
    );
    expect(await reply.text()).toBe("");
  });

  it("leaves every other request to the sender", () => {
    expect(preflight(new Request(FUNCTION, { method: "POST", body: "{}" }))).toBeNull();
  });

  it("lets the page read a test's answer, and a refusal", async () => {
    const answers: [unknown, number][] = [
      [{ outcome: "sent", status: 201, reason: null }, 200],
      [{ error: "Unauthorized" }, 401],
    ];
    for (const [body, status] of answers) {
      const reply = answer(body, status);
      expect(reply.status).toBe(status);
      expect(reply.headers.get("access-control-allow-origin")).toBe("*");
      expect(reply.headers.get("content-type")).toBe("application/json");
      expect(await reply.json()).toEqual(body);
    }
  });
});
