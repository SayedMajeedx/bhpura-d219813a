import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import stageMigration from "../supabase/migrations/20270104100000_order_stage_function.sql?raw";
import migration from "../supabase/migrations/20270105100000_failed_delivery.sql?raw";

// When a delivery goes wrong (migration 20270105100000), run in a real Postgres: the courier's
// "couldn't deliver", the ways on from it through set_order_stage, the store's public API as the
// service role, and a cancelled order that the courier can no longer complete.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const OWNER = "00000000-0000-4000-8000-00000000a001";
const CLERK = "00000000-0000-4000-8000-00000000a002";
const COURIER = "00000000-0000-4000-8000-00000000a003";
const STRANGER = "00000000-0000-4000-8000-00000000a004";
const COURIER2 = "00000000-0000-4000-8000-00000000a005";

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.role', true), '') $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

    CREATE TABLE public.brands (id uuid PRIMARY KEY);
    INSERT INTO public.brands VALUES ('${BRAND}'), ('${OTHER}');
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, brand_id uuid, role text,
      full_name text, email text);
    INSERT INTO public.profiles (id, brand_id, role) VALUES
      ('${OWNER}', '${BRAND}', 'admin'),
      ('${CLERK}', '${BRAND}', 'staff'),
      ('${COURIER}', '${BRAND}', 'courier'),
      ('${COURIER2}', '${BRAND}', 'courier'),
      ('${STRANGER}', '${OTHER}', 'admin');

    CREATE FUNCTION public.can_access_brand(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND brand_id = _brand_id
                           AND role <> 'courier') $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') $$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION public.staff_brand_id() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT brand_id FROM public.profiles WHERE id = auth.uid() AND role <> 'courier' $$;
    CREATE FUNCTION public.has_permission(p text) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT current_setting('test.perm', true) = p $$;

    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid, status text, fulfillment_status text, fulfillment_method text,
      payment_method text, payment_status text, advance_paid numeric DEFAULT 0,
      total numeric DEFAULT 100, assigned_to uuid, delivery_notes text,
      delivered_at timestamptz, updated_at timestamptz, upfront_due numeric DEFAULT 0,
      cod_collected_amount numeric, cod_collected_at timestamptz, cod_collected_by uuid);
    CREATE TABLE public.bookings (order_id uuid, brand_id uuid, deposit_amount numeric);
    CREATE TABLE public.activity_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, brand_id uuid NOT NULL,
      order_id uuid, action text NOT NULL, message_en text NOT NULL, message_ar text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}');
    CREATE FUNCTION public.order_advance_due(p_order_id uuid) RETURNS numeric LANGUAGE sql STABLE
      AS $$ SELECT upfront_due FROM public.orders WHERE id = p_order_id $$;
    CREATE FUNCTION public.courier_complete_delivery(p_order_id uuid,
      p_collected_amount numeric DEFAULT 0, p_notes text DEFAULT NULL) RETURNS jsonb
      LANGUAGE sql AS $$ SELECT '{}'::jsonb $$;
    GRANT ALL ON public.orders, public.profiles, public.bookings, public.activity_logs
      TO anon, authenticated, service_role;
  `);
  await db.exec(stageMigration);
  await db.exec(migration);
});

async function insert(row: Record<string, unknown> = {}): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO public.orders (brand_id, status, fulfillment_status, fulfillment_method,
       payment_method, payment_status, advance_paid, total, assigned_to)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
    [
      row.brand_id ?? BRAND,
      row.status ?? "shipped",
      row.fulfillment_status ?? "OUT_FOR_DELIVERY",
      row.fulfillment_method ?? "delivery",
      row.payment_method ?? "cod",
      row.payment_status ?? "unpaid",
      row.advance_paid ?? 0,
      row.total ?? 100,
      row.assigned_to === undefined ? COURIER : row.assigned_to,
    ],
  );
  return rows[0].id;
}

async function as<T>(
  who: { uid?: string; perm?: string; role?: string },
  sql: string,
  params: unknown[],
): Promise<{ error: string | null; rows: T[] }> {
  await db.exec(
    `SET test.uid = '${who.uid ?? ""}'; SET test.perm = '${who.perm ?? ""}';
     SET test.role = '${who.role ?? ""}'; SET ROLE ${who.role === "service_role" ? "service_role" : "authenticated"}`,
  );
  try {
    const { rows } = await db.query<T>(sql, params);
    return { error: null, rows };
  } catch (e) {
    return { error: String((e as Error).message), rows: [] };
  } finally {
    await db.exec(`RESET ROLE`);
  }
}

const fail = (who: { uid?: string; perm?: string }, id: string, reason: string, note?: string) =>
  as<{ r: Record<string, unknown> }>(who, `SELECT public.record_failed_delivery($1, $2, $3) AS r`, [
    id,
    reason,
    note ?? null,
  ]);
const move = (
  who: { uid?: string; perm?: string; role?: string },
  id: string,
  stage: string,
  options: Record<string, unknown> = {},
) =>
  as(who, `SELECT public.set_order_stage($1, $2, $3::jsonb)`, [id, stage, JSON.stringify(options)]);
const row = async (id: string) =>
  (await db.query<Record<string, any>>(`SELECT * FROM public.orders WHERE id = $1`, [id])).rows[0];

const courier = { uid: COURIER };
const clerk = { uid: CLERK, perm: "manage_orders" };

describe("record_failed_delivery", () => {
  it("the courier records why, the order waits on the team, its stock still held", async () => {
    const id = await insert();
    const { error, rows } = await fail(courier, id, "not_home");
    expect(error).toBeNull();
    expect(rows[0].r).toMatchObject({ fulfillment_status: "DELIVERY_FAILED", attempt: 1 });
    expect(await row(id)).toMatchObject({
      fulfillment_status: "DELIVERY_FAILED",
      status: "shipped",
    });
    const attempts = await db.query<Record<string, any>>(
      `SELECT * FROM public.order_delivery_attempts WHERE order_id = $1`,
      [id],
    );
    expect(attempts.rows).toEqual([
      expect.objectContaining({ reason: "not_home", courier_id: COURIER, recorded_by: COURIER }),
    ]);
    const log = await db.query<Record<string, any>>(
      `SELECT action, metadata FROM public.activity_logs WHERE order_id = $1`,
      [id],
    );
    expect(log.rows[0]).toMatchObject({ action: "delivery_failed" });
  });

  it("goes out again and counts the second attempt", async () => {
    const id = await insert();
    await fail(courier, id, "not_home");
    expect((await move(courier, id, "OUT_FOR_DELIVERY")).error).toBeNull();
    const { rows } = await fail(courier, id, "refused");
    expect(rows[0].r).toMatchObject({ attempt: 2 });
  });

  it("staff take it back to the store and off the courier, or cancel it", async () => {
    const back = await insert();
    await fail(clerk, back, "wrong_address");
    expect((await move(clerk, back, "NEEDS_PACKING", { courier_id: null })).error).toBeNull();
    expect(await row(back)).toMatchObject({
      fulfillment_status: "NEEDS_PACKING",
      status: "confirmed",
      assigned_to: null,
    });

    const cancel = await insert();
    await fail(clerk, cancel, "refused");
    expect((await move(clerk, cancel, "CANCELLED")).error).toBeNull();
    expect(await row(cancel)).toMatchObject({ status: "cancelled" });
  });

  it("is refused outside a delivery on its way, and asks for a reason", async () => {
    expect(
      (await fail(courier, await insert({ fulfillment_status: "ASSIGNED" }), "not_home")).error,
    ).toMatch(/NOT_OUT_FOR_DELIVERY/);
    expect(
      (
        await fail(
          clerk,
          await insert({ fulfillment_method: "pickup", fulfillment_status: "READY_FOR_PICKUP" }),
          "not_home",
        )
      ).error,
    ).toMatch(/STAGE_NOT_FOR_ORDER/);
    expect((await fail(clerk, await insert({ status: "cancelled" }), "not_home")).error).toMatch(
      /NOT_OUT_FOR_DELIVERY/,
    );
    expect((await fail(courier, await insert(), "lost")).error).toMatch(/INVALID_REASON/);
    expect((await fail(courier, await insert(), "other", "  ")).error).toMatch(/NOTE_REQUIRED/);
    expect((await fail(courier, await insert(), "other", "Gate locked")).error).toBeNull();
  });

  it("is refused to anyone but the order's courier and its order staff", async () => {
    const id = await insert();
    expect((await fail({ uid: COURIER2 }, id, "not_home")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await fail({ uid: CLERK }, id, "not_home")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await fail({ uid: STRANGER }, id, "not_home")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await fail({}, id, "not_home")).error).toMatch(/NOT_AUTHORIZED/);
  });

  it("lets staff and the courier read the attempts, never another store", async () => {
    const id = await insert();
    await fail(courier, id, "postponed");
    const read = (who: { uid: string }) =>
      as<{ n: number }>(
        who,
        `SELECT count(*)::int AS n FROM public.order_delivery_attempts WHERE order_id = $1`,
        [id],
      );
    expect((await read({ uid: CLERK })).rows[0].n).toBe(1);
    expect((await read(courier)).rows[0].n).toBe(1);
    expect((await read({ uid: STRANGER })).rows[0].n).toBe(0);
    expect(
      (
        await as(
          clerk,
          `INSERT INTO public.order_delivery_attempts (brand_id, order_id, reason) VALUES ($1, $2, 'other')`,
          [BRAND, id],
        )
      ).error,
    ).toMatch(/permission denied/);
  });
});

describe("the store's public API moves a stage by the same rules", () => {
  const api = { role: "service_role" };

  it("moves an order of the store it names", async () => {
    const id = await insert({
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
      assigned_to: null,
    });
    expect((await move(api, id, "PACKING", { brand_id: BRAND })).error).toBeNull();
    expect(await row(id)).toMatchObject({ fulfillment_status: "PACKING", status: "packing" });
  });

  it("never reaches another store's order, nor one it does not name", async () => {
    const id = await insert({
      brand_id: OTHER,
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
    });
    expect((await move(api, id, "PACKING", { brand_id: BRAND })).error).toMatch(/ORDER_NOT_FOUND/);
    expect((await move(api, id, "PACKING")).error).toMatch(/ORDER_NOT_FOUND/);
  });

  it("is never an admin: no override, no reopening", async () => {
    const unpaid = await insert({
      status: "pending",
      fulfillment_status: "ON_HOLD",
      payment_method: "card",
      assigned_to: null,
    });
    expect((await move(api, unpaid, "PACKING", { brand_id: BRAND, override: true })).error).toMatch(
      /ORDER_UNPAID/,
    );
    const done = await insert({ status: "completed", fulfillment_status: "COMPLETED" });
    expect(
      (await move(api, done, "PACKING", { brand_id: BRAND, reason: "API asked" })).error,
    ).toMatch(/ORDER_CLOSED/);
  });

  it("asks a signed-out caller who is not the server for nothing", async () => {
    const id = await insert({ status: "confirmed", fulfillment_status: "NEEDS_PACKING" });
    expect((await move({}, id, "PACKING", { brand_id: BRAND })).error).toMatch(/NOT_AUTHORIZED/);
  });
});

describe("courier_complete_delivery", () => {
  it("refuses a cancelled order and still completes one on its way", async () => {
    const cancelled = await insert({ status: "cancelled", fulfillment_status: "CANCELLED" });
    const done = (id: string) =>
      as(courier, `SELECT public.courier_complete_delivery($1, $2, NULL)`, [id, 100]);
    expect((await done(cancelled)).error).toMatch(/ORDER_CANCELLED/);
    expect(await row(cancelled)).toMatchObject({ status: "cancelled", payment_status: "unpaid" });

    const live = await insert();
    expect((await done(live)).error).toBeNull();
    expect(await row(live)).toMatchObject({
      status: "completed",
      fulfillment_status: "COMPLETED",
      payment_status: "paid",
    });
  });
});
