/**
 * The push sender's queue (`index.ts`), with the database and the push services passed in, so the
 * tests run it as it runs (the owner's request of 2026-12-04: an alert must always arrive).
 *
 * Each run takes the events that are due, one at a time: a claimed event is the run's for a lease
 * (`LEASE_MS`), so one a run left half done (killed, timed out) is taken up again by a later run.
 * An event goes to every installed admin that wants it and to the merchant app's devices; each
 * device's delivery is remembered, so a delivery that failed is sent again on the event's next
 * attempt (after 2, 4, 8 and 16 minutes) and a delivered one never twice. A push service that does
 * not answer is given up on for that attempt (`PUSH_TIMEOUT_MS`), and a run stops taking new events
 * well inside the function's own time limit (`RUN_BUDGET_MS`).
 */

export const MAX_ATTEMPTS = 5;
export const LEASE_MS = 5 * 60_000;
export const PUSH_TIMEOUT_MS = 10_000;
export const RUN_BUDGET_MS = 90_000;
export const EVENTS_PER_RUN = 25;
/** Where an alert opens when its store is not known: the admin, which finds the person's store. */
export const ADMIN_HOME = "https://boutq.store/admin";

export type QueuedEvent = {
  id: string;
  brand_id: string;
  event_type: string;
  entity_id?: string | null;
  title: string;
  body: string;
  target_url?: string | null;
  payload?: Record<string, unknown> | null;
  attempts: number;
};
export type WebTarget = { id: string; endpoint: string; p256dh: string; auth: string };
export type NativeDevice = { id: string; expo_push_token: string };
export type PushResult = {
  outcome: "sent" | "gone" | "failed";
  status: number | null;
  reason: string | null;
};
export type AlertMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
  icon?: string | null;
};

export type QueueDeps = {
  now: () => number;
  /** Events due now: pending, failed or with a lease run out, under `MAX_ATTEMPTS`, oldest first. */
  due: (limit: number) => Promise<QueuedEvent[]>;
  /** Takes the event for this run (false when another run took it first). */
  claim: (event: QueuedEvent, leaseUntil: number) => Promise<boolean>;
  /** The store's admin address (`https://boutq.store/admin/b/<slug>`), or null when unknown. */
  storeBase: (brandId: string) => Promise<string | null>;
  /** The installed admins (Web Push); null while the VAPID keys are not set. */
  web: null | {
    targets: (event: QueuedEvent) => Promise<WebTarget[]>;
    /** The devices this event already reached, or that their push service dropped. */
    done: (eventId: string) => Promise<Set<string>>;
    icon: (brandId: string) => Promise<string | null>;
    send: (target: WebTarget, message: AlertMessage) => Promise<PushResult>;
    record: (
      event: QueuedEvent,
      target: WebTarget,
      result: PushResult,
      attempt: number,
    ) => Promise<void>;
  };
  /** The merchant app's devices (Expo). */
  native: {
    recipients: (event: QueuedEvent) => Promise<NativeDevice[]>;
    /** The devices this event already reached, or that are switched off. */
    done: (eventId: string) => Promise<Set<string>>;
    /** Sends to the devices and records each one; throws when the whole send failed. */
    send: (event: QueuedEvent, devices: NativeDevice[], url: string) => Promise<void>;
  };
  finish: (eventId: string) => Promise<void>;
  retry: (eventId: string, error: string, at: number) => Promise<void>;
};

export function describeFailure(cause: unknown): string {
  if (cause instanceof Error) {
    if (cause.name === "TimeoutError" || cause.name === "AbortError") return "no answer in time";
    return cause.message.slice(0, 200) || cause.name;
  }
  return String(cause).slice(0, 200);
}

/** When a failed attempt is tried again: 2, 4, 8, 16 minutes, never more than half an hour. */
export function retryAt(attempt: number, now: number): number {
  return now + 60_000 * Math.min(30, 2 ** attempt);
}

/** Where an event's alert opens. */
export function alertUrl(event: Pick<QueuedEvent, "target_url">, base: string | null): string {
  return base ? `${base}${event.target_url ?? ""}` : ADMIN_HOME;
}

export function alertMessage(
  event: QueuedEvent,
  base: string | null,
  icon: string | null,
): AlertMessage {
  return {
    title: event.title,
    body: event.body,
    url: alertUrl(event, base),
    tag: `${event.event_type}-${event.entity_id ?? event.id}`,
    icon,
  };
}

/** What a delivery's answer writes on the device. */
export function subscriptionPatch(result: PushResult, at: string): Record<string, string | null> {
  if (result.outcome === "sent") return { last_sent_at: at };
  const failure = { last_failed_at: at, last_error: (result.reason ?? "no answer").slice(0, 300) };
  return result.outcome === "gone" ? { ...failure, gone_at: at } : failure;
}

/**
 * One attempt at one event: every device that has not had it yet. Answers what was sent and what
 * is still to do (null when nothing is).
 */
export async function processEvent(
  event: QueuedEvent,
  attempt: number,
  deps: QueueDeps,
): Promise<{ sent: number; problem: string | null }> {
  const problems: string[] = [];
  let sent = 0;
  const base = await deps.storeBase(event.brand_id).catch(() => null);

  const web = deps.web;
  if (web) {
    try {
      const targets = await web.targets(event);
      // Not knowing what was delivered sends again: two alerts are better than none.
      const done = targets.length
        ? await web.done(event.id).catch(() => new Set<string>())
        : new Set<string>();
      const todo = targets.filter((target) => !done.has(target.id));
      if (todo.length) {
        const icon = await web.icon(event.brand_id).catch(() => null);
        const message = alertMessage(event, base, icon);
        const results = await Promise.all(
          todo.map(async (target) => {
            const result = await web.send(target, message).catch((cause): PushResult => ({
              outcome: "failed",
              status: null,
              reason: describeFailure(cause),
            }));
            await web.record(event, target, result, attempt).catch(() => undefined);
            return result;
          }),
        );
        sent += results.filter((result) => result.outcome === "sent").length;
        const failed = results.filter((result) => result.outcome === "failed");
        if (failed.length) {
          problems.push(
            `web ${failed.length}/${todo.length}: ${failed[0].reason ?? failed[0].status ?? "no answer"}`,
          );
        }
      }
    } catch (cause) {
      problems.push(`web: ${describeFailure(cause)}`);
    }
  }

  try {
    const recipients = await deps.native.recipients(event);
    const done = recipients.length
      ? await deps.native.done(event.id).catch(() => new Set<string>())
      : new Set<string>();
    const todo = recipients.filter((device) => !done.has(device.id));
    if (todo.length) {
      await deps.native.send(event, todo, alertUrl(event, base));
      sent += todo.length;
    }
  } catch (cause) {
    problems.push(`app: ${describeFailure(cause)}`);
  }

  return { sent, problem: problems.length ? problems.join("; ").slice(0, 800) : null };
}

/** One run of the sender: the events due, each claimed, sent and finished or put back for later. */
export async function runQueue(
  deps: QueueDeps,
): Promise<{ events: number; processed: number; sent: number }> {
  const started = deps.now();
  const events = await deps.due(EVENTS_PER_RUN);
  let processed = 0;
  let sent = 0;
  for (const event of events) {
    if (deps.now() - started > RUN_BUDGET_MS) break;
    const attempt = event.attempts + 1;
    if (!(await deps.claim(event, deps.now() + LEASE_MS))) continue;
    const result = await processEvent(event, attempt, deps);
    processed += 1;
    sent += result.sent;
    if (result.problem) await deps.retry(event.id, result.problem, retryAt(attempt, deps.now()));
    else await deps.finish(event.id);
  }
  return { events: events.length, processed, sent };
}

/** The test alert a person sends their own device from its alerts card, in their language. */
export function testAlertMessage(lang: unknown): AlertMessage {
  const en = lang === "en";
  return {
    title: "Boutq",
    body: en
      ? "Test alert: order alerts reach this device."
      : "تنبيه تجريبي: تنبيهات الطلبات تصل إلى هذا الجهاز.",
    url: ADMIN_HOME,
    tag: "boutq-test",
  };
}
