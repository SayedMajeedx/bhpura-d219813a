import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import alerts from "../supabase/migrations/20261028100000_web_push_alerts.sql?raw";
import migration from "../supabase/migrations/20270103100000_web_push_reliability.sql?raw";

// Order alerts that are not lost (migration 20270103100000) in a real Postgres: a device its push
// service dropped is kept and marked, skipped by the sender and live again once given again; a
// device reads only its own state; and each event's delivery to each device is the sender's alone.

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OWNER = "00000000-0000-4000-8000-00000000000a";
const CLERK = "00000000-0000-4000-8000-00000000000c";
const EVENT = "00000000-0000-4000-8000-0000000000e1";

const KEY = "B".repeat(87);
const AUTH = "a".repeat(22);
const apple = (n: string) => `https://web.push.apple.com/${n}`;

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql
      AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
    CREATE TABLE public.brands (id uuid PRIMARY KEY);
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, brand_id uuid, role text, status text,
      permissions jsonb DEFAULT '{}');
    CREATE FUNCTION public.can_access_brand(b uuid) RETURNS boolean LANGUAGE sql AS $$
      SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'
        AND (role = 'super_admin' OR brand_id = b)) $$;
    CREATE FUNCTION public.has_permission(p text) RETURNS boolean LANGUAGE sql AS $$
      SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND status = 'active'
        AND (role IN ('admin', 'super_admin', 'brand_admin') OR jsonb_exists(permissions, p))) $$;
    -- The queue the merchant app and the installed admin read, reduced to what is used here.
    CREATE TABLE public.push_notification_events (id uuid PRIMARY KEY, brand_id uuid,
      event_type text, status text DEFAULT 'pending');
    INSERT INTO public.brands VALUES ('${BRAND}');
    INSERT INTO auth.users VALUES ('${OWNER}'), ('${CLERK}');
    INSERT INTO public.profiles VALUES
      ('${OWNER}', '${BRAND}', 'admin', 'active', '{}'),
      ('${CLERK}', '${BRAND}', 'staff', 'active', '{"manage_orders": true}');
    INSERT INTO public.push_notification_events (id, brand_id, event_type)
      VALUES ('${EVENT}', '${BRAND}', 'order_new');
  `);
  await db.exec(alerts);
  await db.exec(migration);
});

const as = (uid: string) => db.query("SELECT set_config('test.uid', $1, false)", [uid]);
const register = (endpoint: string) =>
  db.query("SELECT public.register_web_push_subscription($1, $2, $3, $4, 'iPhone')", [
    BRAND,
    endpoint,
    KEY,
    AUTH,
  ]);
const targets = async () =>
  (
    await db.query<{ endpoint: string }>(
      "SELECT endpoint FROM public.web_push_targets($1, 'order_new') ORDER BY endpoint",
      [BRAND],
    )
  ).rows.map((r) => r.endpoint);
const stateOf = async (endpoint: string) =>
  (
    await db.query<{ s: Record<string, unknown> | null }>(
      "SELECT public.web_push_device_state($1) AS s",
      [endpoint],
    )
  ).rows[0].s;
const subscriptionId = async (endpoint: string) =>
  (
    await db.query<{ id: string }>(
      "SELECT id FROM public.web_push_subscriptions WHERE endpoint = $1",
      [endpoint],
    )
  ).rows[0].id;

describe("a device its push service dropped", () => {
  it("is kept and marked, skipped by the sender, and live again once given again", async () => {
    await as(OWNER);
    await register(apple("owner-phone"));
    await register(apple("owner-laptop"));
    expect(await targets()).toEqual([apple("owner-laptop"), apple("owner-phone")]);

    // The sender heard 410 from Apple for the phone.
    await db.query(
      `UPDATE public.web_push_subscriptions SET gone_at = now(), last_failed_at = now(),
         last_error = '410 Unregistered' WHERE endpoint = $1`,
      [apple("owner-phone")],
    );
    expect(await targets()).toEqual([apple("owner-laptop")]);
    expect(await stateOf(apple("owner-phone"))).toMatchObject({
      gone: true,
      last_error: "410 Unregistered",
      choices: { order_new: true },
    });

    // The same subscription given again (a browser that kept it) is live again, its failure cleared.
    await register(apple("owner-phone"));
    expect(await targets()).toEqual([apple("owner-laptop"), apple("owner-phone")]);
    expect(await stateOf(apple("owner-phone"))).toMatchObject({
      gone: false,
      last_error: null,
      last_failed_at: null,
    });
  });
});

describe("a device's own state", () => {
  it("is read by the person whose device it is, and by no one else", async () => {
    await as(OWNER);
    await register(apple("owner-own"));
    await db.query(
      "UPDATE public.web_push_subscriptions SET last_sent_at = '2026-12-04T10:00:00Z' WHERE endpoint = $1",
      [apple("owner-own")],
    );
    expect(await stateOf(apple("owner-own"))).toMatchObject({
      gone: false,
      last_sent_at: expect.stringContaining("2026-12-04"),
    });
    await as(CLERK);
    expect(await stateOf(apple("owner-own"))).toBeNull();
    await as("");
    expect(await stateOf(apple("owner-own"))).toBeNull();
  });

  it("can be read from a browser by a signed-in person, never by a visitor", async () => {
    const grants = await db.query<{ anon: boolean; authed: boolean }>(`
      SELECT has_function_privilege('anon', 'public.web_push_device_state(text)', 'EXECUTE') AS anon,
             has_function_privilege('authenticated', 'public.web_push_device_state(text)', 'EXECUTE') AS authed`);
    expect(grants.rows[0]).toEqual({ anon: false, authed: true });
  });

  it("keeps a failure's words short", async () => {
    await expect(
      db.query("UPDATE public.web_push_subscriptions SET last_error = $1", ["x".repeat(301)]),
    ).rejects.toThrow(/last_error_length/);
  });
});

describe("each event's delivery to each device", () => {
  it("is one row per event and device, the sender's alone, gone with either", async () => {
    await as(CLERK);
    await register(apple("clerk-phone"));
    const sub = await subscriptionId(apple("clerk-phone"));
    await db.query(
      "INSERT INTO public.web_push_deliveries (event_id, subscription_id, status) VALUES ($1, $2, 'failed')",
      [EVENT, sub],
    );
    await expect(
      db.query(
        "INSERT INTO public.web_push_deliveries (event_id, subscription_id, status) VALUES ($1, $2, 'sent')",
        [EVENT, sub],
      ),
    ).rejects.toThrow(/duplicate key/);
    await expect(
      db.query("UPDATE public.web_push_deliveries SET status = 'lost' WHERE subscription_id = $1", [
        sub,
      ]),
    ).rejects.toThrow(/status_check/);

    const rights = await db.query<{ anon: boolean; authed: boolean; server: boolean }>(`
      SELECT has_table_privilege('anon', 'public.web_push_deliveries', 'SELECT') AS anon,
             has_table_privilege('authenticated', 'public.web_push_deliveries', 'SELECT') AS authed,
             has_table_privilege('service_role', 'public.web_push_deliveries', 'INSERT') AS server`);
    expect(rights.rows[0]).toEqual({ anon: false, authed: false, server: true });

    // Turning alerts off on the device takes its deliveries with it.
    await db.query("SELECT public.remove_web_push_subscription($1)", [apple("clerk-phone")]);
    const left = await db.query(
      "SELECT 1 FROM public.web_push_deliveries WHERE subscription_id = $1",
      [sub],
    );
    expect(left.rows).toHaveLength(0);
  });
});
