import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/20270106100000_order_refunds.sql?raw";

// The money given back on a cancelled order (migration 20270106100000), run in a real Postgres:
// what may be refunded and by whom, a refund recorded by the store, a refund to the card held as
// pending while Tap is asked, and the order that follows its refunds.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const OWNER = "00000000-0000-4000-8000-00000000a001";
const CLERK = "00000000-0000-4000-8000-00000000a002";
const STRANGER = "00000000-0000-4000-8000-00000000a004";

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated, service_role;

    CREATE TABLE public.brands (id uuid PRIMARY KEY);
    INSERT INTO public.brands VALUES ('${BRAND}'), ('${OTHER}');
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, brand_id uuid, role text);
    INSERT INTO public.profiles VALUES
      ('${OWNER}', '${BRAND}', 'admin'), ('${CLERK}', '${BRAND}', 'staff'),
      ('${STRANGER}', '${OTHER}', 'admin');
    CREATE FUNCTION public.can_access_brand(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND brand_id = _brand_id) $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') $$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION public.staff_brand_id() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT brand_id FROM public.profiles WHERE id = auth.uid() $$;
    CREATE FUNCTION public.has_permission(p text) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT current_setting('test.perm', true) = p $$;

    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid,
      status text, fulfillment_status text, payment_method text, payment_status text,
      advance_paid numeric DEFAULT 0, total numeric DEFAULT 100, currency text DEFAULT 'BHD',
      payment_gateway_reference text);
    CREATE TABLE public.activity_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, brand_id uuid NOT NULL,
      order_id uuid, action text NOT NULL, message_en text NOT NULL, message_ar text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}');
    GRANT ALL ON public.orders, public.profiles, public.activity_logs TO anon, authenticated, service_role;
  `);
  await db.exec(migration);
});

async function insert(row: Record<string, unknown> = {}): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO public.orders (brand_id, status, fulfillment_status, payment_method,
       payment_status, advance_paid, total, payment_gateway_reference)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [
      row.brand_id ?? BRAND,
      row.status ?? "cancelled",
      row.fulfillment_status ?? "CANCELLED",
      row.payment_method ?? "benefit",
      row.payment_status ?? "paid",
      row.advance_paid ?? 100,
      row.total ?? 100,
      row.payment_gateway_reference ?? null,
    ],
  );
  return rows[0].id;
}

async function as<T = Record<string, any>>(
  who: { uid?: string; perm?: string; role?: string },
  sql: string,
  params: unknown[],
): Promise<{ error: string | null; rows: T[] }> {
  await db.exec(
    `SET test.uid = '${who.uid ?? ""}'; SET test.perm = '${who.perm ?? ""}';
     SET ROLE ${who.role ?? "authenticated"}`,
  );
  try {
    return { error: null, rows: (await db.query<T>(sql, params)).rows };
  } catch (e) {
    return { error: String((e as Error).message), rows: [] };
  } finally {
    await db.exec(`RESET ROLE`);
  }
}

const clerk = { uid: CLERK, perm: "manage_orders" };
const refund = (
  who: { uid?: string; perm?: string },
  id: string,
  amount: number,
  method = "benefit",
  request: string | null = null,
) =>
  as<{ r: any }>(
    who,
    `SELECT public.record_order_refund($1, $2, $3, 'BP-1', 'Customer cancelled', $4) AS r`,
    [id, amount, method, request],
  );
const order = async (id: string) =>
  (await db.query<Record<string, any>>(`SELECT * FROM public.orders WHERE id = $1`, [id])).rows[0];

describe("record_order_refund", () => {
  it("records what the store gave back, and a full refund reads refunded", async () => {
    const id = await insert();
    const first = await refund(clerk, id, 40);
    expect(first.error).toBeNull();
    expect(first.rows[0].r).toMatchObject({ status: "recorded", refunded_amount: 40 });
    expect(await order(id)).toMatchObject({ payment_status: "paid" });
    expect(Number((await order(id)).refunded_amount)).toBe(40);

    expect((await refund(clerk, id, 60.001)).error).toMatch(/REFUND_EXCEEDS_PAID/);
    expect((await refund(clerk, id, 60, "cash")).error).toBeNull();
    expect(await order(id)).toMatchObject({ payment_status: "refunded" });
    expect(Number((await order(id)).refunded_amount)).toBe(100);
    expect((await refund(clerk, id, 1)).error).toMatch(/REFUND_EXCEEDS_PAID/);

    const log = await db.query<{ action: string }>(
      `SELECT action FROM public.activity_logs WHERE order_id = $1`,
      [id],
    );
    expect(log.rows.map((r) => r.action)).toEqual(["order_refunded", "order_refunded"]);
  });

  it("writes once for one request", async () => {
    const id = await insert();
    const request = "00000000-0000-4000-8000-00000000r001".replace("r", "e");
    await refund(clerk, id, 30, "benefit", request);
    const again = await refund(clerk, id, 30, "benefit", request);
    expect(again.error).toBeNull();
    expect(Number((await order(id)).refunded_amount)).toBe(30);
  });

  it("refunds only a cancelled order, only what was collected", async () => {
    expect(
      (
        await refund(
          clerk,
          await insert({ status: "completed", fulfillment_status: "COMPLETED" }),
          10,
        )
      ).error,
    ).toMatch(/REFUND_ONLY_CANCELLED/);
    const half = await insert({ payment_status: "partially_paid", advance_paid: 50 });
    expect((await refund(clerk, half, 51)).error).toMatch(/REFUND_EXCEEDS_PAID/);
    expect((await refund(clerk, half, 0)).error).toMatch(/INVALID_REFUND_AMOUNT/);
    expect((await refund(clerk, half, 10, "tap")).error).toMatch(/INVALID_REFUND_METHOD/);
    expect((await refund(clerk, half, 50, "bank_transfer")).error).toBeNull();
    expect(await order(half)).toMatchObject({ payment_status: "refunded" });
  });

  it("is order staff's only", async () => {
    const id = await insert();
    expect((await refund({ uid: CLERK }, id, 10)).error).toMatch(/NOT_AUTHORIZED/);
    expect((await refund({ uid: STRANGER }, id, 10)).error).toMatch(/NOT_AUTHORIZED/);
    expect((await refund({}, id, 10)).error).toMatch(/NOT_AUTHORIZED/);
    expect((await refund({ uid: OWNER }, id, 10)).error).toBeNull();
  });
});

describe("a refund to the card through Tap", () => {
  const begin = (id: string, amount: number, request: string | null = null) =>
    as<{ r: any }>(clerk, `SELECT public.begin_order_tap_refund($1, $2, 'cancelled', $3) AS r`, [
      id,
      amount,
      request,
    ]);
  const finish = (refundId: string, ok: boolean) =>
    as<{ r: any }>(
      { role: "service_role" },
      `SELECT public.finish_order_tap_refund($1, $2, 're_123', $3, $4) AS r`,
      [refundId, ok, ok ? "REFUNDED" : "FAILED", ok ? null : "Card expired"],
    );

  it("holds the money as pending, then records it when Tap accepts", async () => {
    const id = await insert({ payment_method: "card", payment_gateway_reference: "chg_1" });
    const started = await begin(id, 100);
    expect(started.error).toBeNull();
    expect(started.rows[0].r).toMatchObject({
      status: "pending",
      charge_id: "chg_1",
      brand_id: BRAND,
    });
    // The pending refund holds the money: a second press cannot refund it twice.
    expect((await begin(id, 1)).error).toMatch(/REFUND_EXCEEDS_PAID/);
    expect(Number((await order(id)).refunded_amount)).toBe(0);

    const done = await finish(started.rows[0].r.refund_id, true);
    expect(done.rows[0].r).toMatchObject({ status: "recorded" });
    expect(await order(id)).toMatchObject({ payment_status: "refunded" });
    const row = await db.query<Record<string, any>>(
      `SELECT method, provider_refund_id, reference FROM public.order_refunds WHERE id = $1`,
      [started.rows[0].r.refund_id],
    );
    expect(row.rows[0]).toMatchObject({
      method: "tap",
      provider_refund_id: "re_123",
      reference: "re_123",
    });
  });

  it("frees the money again when Tap refuses", async () => {
    const id = await insert({ payment_method: "card", payment_gateway_reference: "chg_2" });
    const started = await begin(id, 100);
    expect((await finish(started.rows[0].r.refund_id, false)).rows[0].r).toMatchObject({
      status: "failed",
    });
    expect(await order(id)).toMatchObject({ payment_status: "paid" });
    expect((await begin(id, 100)).error).toBeNull();
  });

  it("an admin settles a refund left pending, once", async () => {
    const id = await insert({ payment_method: "card", payment_gateway_reference: "chg_4" });
    const started = await begin(id, 100);
    const resolve = (uid: string, refunded: boolean) =>
      as({ uid }, `SELECT public.resolve_pending_order_refund($1, $2, 're_dash')`, [
        started.rows[0].r.refund_id,
        refunded,
      ]);
    expect((await resolve(CLERK, true)).error).toMatch(/NOT_AUTHORIZED/);
    expect((await resolve(OWNER, true)).error).toBeNull();
    expect(await order(id)).toMatchObject({ payment_status: "refunded" });
    expect((await resolve(OWNER, false)).error).toMatch(/REFUND_NOT_PENDING/);
  });

  it("needs a card charge, and only the server finishes it", async () => {
    expect((await begin(await insert({ payment_method: "benefit" }), 10)).error).toMatch(
      /NO_CARD_CHARGE/,
    );
    const id = await insert({ payment_method: "card", payment_gateway_reference: "chg_3" });
    const started = await begin(id, 10);
    expect(
      (
        await as(clerk, `SELECT public.finish_order_tap_refund($1, true)`, [
          started.rows[0].r.refund_id,
        ])
      ).error,
    ).toMatch(/permission denied/);
  });
});

describe("what was refunded is the database's", () => {
  it("ignores a refunded amount written by a person, and keeps refunds out of their reach", async () => {
    const id = await insert();
    await as(clerk, `UPDATE public.orders SET refunded_amount = 100 WHERE id = $1`, [id]);
    expect(Number((await order(id)).refunded_amount)).toBe(0);
    expect(
      (
        await as(
          clerk,
          `INSERT INTO public.order_refunds (brand_id, order_id, amount, method) VALUES ($1, $2, 5, 'cash')`,
          [BRAND, id],
        )
      ).error,
    ).toMatch(/permission denied/);
    await refund(clerk, id, 5);
    const read = (uid: string) =>
      as<{ n: number }>(
        { uid },
        `SELECT count(*)::int AS n FROM public.order_refunds WHERE order_id = $1`,
        [id],
      );
    expect((await read(CLERK)).rows[0].n).toBe(1);
    expect((await read(STRANGER)).rows[0].n).toBe(0);
  });
});
