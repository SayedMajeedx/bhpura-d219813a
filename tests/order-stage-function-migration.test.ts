import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/20270104100000_order_stage_function.sql?raw";
import {
  stageMoveProblem,
  stageProblemOf,
  stageStatus,
  type StageMover,
  type StageOrder,
} from "../src/lib/order-stage-rules";

// One way to move an order's stage (migration 20270104100000), run in a real Postgres: the
// function's rules, the status it writes, the guard on the table, and the screens' twin
// (`stageMoveProblem`, `stageStatus`) against the function over many orders, people and stages.
vi.setConfig({ testTimeout: 180_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const OWNER = "00000000-0000-4000-8000-00000000a001";
const CLERK = "00000000-0000-4000-8000-00000000a002";
const COURIER = "00000000-0000-4000-8000-00000000a003";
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
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

    CREATE TABLE public.profiles (id uuid PRIMARY KEY, brand_id uuid, role text);
    INSERT INTO public.profiles VALUES
      ('${OWNER}', '${BRAND}', 'admin'),
      ('${CLERK}', '${BRAND}', 'staff'),
      ('${COURIER}', '${BRAND}', 'courier'),
      ('${STRANGER}', '${OTHER}', 'admin');

    CREATE FUNCTION public.can_access_brand(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND brand_id = _brand_id
                           AND role <> 'courier') $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') $$;
    CREATE FUNCTION public.has_permission(p text) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT current_setting('test.perm', true) = p $$;

    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid, status text, fulfillment_status text, fulfillment_method text,
      payment_method text, payment_status text, advance_paid numeric DEFAULT 0,
      total numeric DEFAULT 100, assigned_to uuid, delivery_notes text,
      delivered_at timestamptz, updated_at timestamptz, upfront_due numeric DEFAULT 0);
    CREATE TABLE public.bookings (order_id uuid, brand_id uuid, deposit_amount numeric);
    CREATE TABLE public.activity_logs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, brand_id uuid NOT NULL,
      order_id uuid, action text NOT NULL, message_en text NOT NULL, message_ar text NOT NULL,
      metadata jsonb NOT NULL DEFAULT '{}');
    CREATE FUNCTION public.order_advance_due(p_order_id uuid) RETURNS numeric LANGUAGE sql STABLE
      AS $$ SELECT upfront_due FROM public.orders WHERE id = p_order_id $$;
    GRANT ALL ON public.orders, public.profiles, public.bookings, public.activity_logs
      TO anon, authenticated, service_role;
  `);
  await db.exec(migration);
});

type Row = StageOrder & { assigned_to?: string | null; upfront_due?: number };

async function insert(row: Row): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO public.orders (brand_id, status, fulfillment_status, fulfillment_method,
       payment_method, payment_status, advance_paid, total, assigned_to, upfront_due)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [
      BRAND,
      row.status ?? null,
      row.fulfillment_status ?? null,
      row.fulfillment_method ?? "delivery",
      row.payment_method ?? null,
      row.payment_status ?? "unpaid",
      row.advance_paid ?? 0,
      row.total ?? 100,
      row.assigned_to ?? null,
      row.upfront_due ?? 0,
    ],
  );
  return rows[0].id;
}

/** Calls set_order_stage as a person; the refusal's message, or null with the row after. */
async function moveAs(
  uid: string,
  perm: string | null,
  id: string,
  stage: string,
  options: Record<string, unknown> = {},
): Promise<{ error: string | null; row: Record<string, any> }> {
  await db.exec(`SET test.uid = '${uid}'; SET test.perm = '${perm ?? ""}'; SET ROLE authenticated`);
  let error: string | null = null;
  try {
    await db.query(`SELECT public.set_order_stage($1, $2, $3::jsonb)`, [
      id,
      stage,
      JSON.stringify(options),
    ]);
  } catch (e) {
    error = String((e as Error).message);
  } finally {
    await db.exec(`RESET ROLE`);
  }
  const { rows } = await db.query<Record<string, any>>(
    `SELECT * FROM public.orders WHERE id = $1`,
    [id],
  );
  return { error, row: rows[0] };
}

const clerk = (id: string, stage: string, o?: Record<string, unknown>) =>
  moveAs(CLERK, "manage_orders", id, stage, o);
const owner = (id: string, stage: string, o?: Record<string, unknown>) =>
  moveAs(OWNER, null, id, stage, o);

describe("set_order_stage", () => {
  it("puts a paid order on hold and keeps it counted as sold", async () => {
    const id = await insert({
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
      payment_method: "card",
      payment_status: "paid",
      advance_paid: 100,
    });
    const { error, row } = await clerk(id, "ON_HOLD");
    expect(error).toBeNull();
    expect(row).toMatchObject({ fulfillment_status: "ON_HOLD", status: "confirmed" });
  });

  it("counts a cash delivery once it is with the courier, and assigns the courier", async () => {
    const id = await insert({
      status: "pending",
      fulfillment_status: "ON_HOLD",
      payment_method: "cod",
    });
    const { error, row } = await clerk(id, "ASSIGNED", {
      courier_id: COURIER,
      delivery_notes: "Gate 2",
    });
    expect(error).toBeNull();
    expect(row).toMatchObject({
      fulfillment_status: "ASSIGNED",
      status: "confirmed",
      assigned_to: COURIER,
      delivery_notes: "Gate 2",
    });
  });

  it("refuses to pack an unpaid transfer order, unless an admin overrides", async () => {
    const id = await insert({
      status: "pending",
      fulfillment_status: "ON_HOLD",
      payment_method: "benefit",
    });
    expect((await clerk(id, "PACKING")).error).toMatch(/ORDER_UNPAID/);
    expect((await clerk(id, "PACKING", { override: true })).error).toMatch(/ORDER_UNPAID/);
    const byOwner = await owner(id, "PACKING", { override: true });
    expect(byOwner.error).toBeNull();
    expect(byOwner.row.status).toBe("packing");
  });

  it("lets an order paid in part go ahead once its advance is in", async () => {
    const short = await insert({
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
      payment_method: "benefit",
      payment_status: "partially_paid",
      advance_paid: 20,
      upfront_due: 50,
    });
    expect((await clerk(short, "PACKING")).error).toMatch(/ORDER_UNPAID/);
    const met = await insert({
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
      payment_method: "benefit",
      payment_status: "partially_paid",
      advance_paid: 50,
      upfront_due: 50,
    });
    expect((await clerk(met, "PACKING")).error).toBeNull();
  });

  it("reads a booking's deposit when the order asks no advance", async () => {
    const id = await insert({
      status: "confirmed",
      fulfillment_status: "ON_HOLD",
      fulfillment_method: "pickup",
      payment_method: "card",
      payment_status: "partially_paid",
      advance_paid: 30,
    });
    await db.query(`INSERT INTO public.bookings VALUES ($1, $2, 30)`, [id, BRAND]);
    expect((await clerk(id, "READY_FOR_PICKUP")).error).toBeNull();
  });

  it("keeps a stage to its kind of order", async () => {
    const delivery = await insert({
      status: "pending",
      fulfillment_status: "ON_HOLD",
      payment_method: "cod",
    });
    expect((await clerk(delivery, "READY_FOR_PICKUP")).error).toMatch(/STAGE_NOT_FOR_ORDER/);
    const digital = await insert({
      status: "confirmed",
      fulfillment_status: "NEEDS_PACKING",
      fulfillment_method: "digital",
    });
    expect((await clerk(digital, "SHIPPED")).error).toMatch(/STAGE_NOT_FOR_ORDER/);
    const pickup = await insert({
      status: "pending",
      fulfillment_method: "pickup",
      payment_method: "cash",
    });
    expect((await clerk(pickup, "PACKING", { courier_id: COURIER })).error).toMatch(
      /COURIER_ONLY_FOR_DELIVERY/,
    );
    expect((await clerk(pickup, "NOWHERE")).error).toMatch(/UNKNOWN_STAGE/);
  });

  it("keeps a cancelled order closed, and lets an admin reopen it on hold with a reason", async () => {
    const id = await insert({
      status: "cancelled",
      fulfillment_status: "CANCELLED",
      payment_method: "cod",
    });
    expect((await clerk(id, "COMPLETED")).error).toMatch(/REOPEN_ON_HOLD/);
    expect((await clerk(id, "ON_HOLD", { reason: "Customer called back" })).error).toMatch(
      /ORDER_CLOSED/,
    );
    expect((await owner(id, "ON_HOLD")).error).toMatch(/REASON_REQUIRED/);
    const reopened = await owner(id, "ON_HOLD", { reason: "Customer called back" });
    expect(reopened.error).toBeNull();
    expect(reopened.row).toMatchObject({ fulfillment_status: "ON_HOLD", status: "pending" });
    const { rows } = await db.query(
      `SELECT action, message_en FROM public.activity_logs WHERE order_id = $1`,
      [id],
    );
    expect(rows).toEqual([
      { action: "order_reopened", message_en: "Order reopened: Customer called back" },
    ]);
  });

  it("never cancels a handed-over order", async () => {
    const id = await insert({
      status: "completed",
      fulfillment_status: "COMPLETED",
      payment_status: "paid",
      advance_paid: 100,
    });
    expect((await owner(id, "CANCELLED", { reason: "mistake" })).error).toMatch(
      /ORDER_HANDED_OVER/,
    );
    const back = await owner(id, "PACKING", { reason: "Pressed complete by mistake" });
    expect(back.error).toBeNull();
    expect(back.row).toMatchObject({ fulfillment_status: "PACKING", status: "packing" });
  });

  it("lets the assigned courier only mark the parcel on its way", async () => {
    const id = await insert({
      status: "confirmed",
      fulfillment_status: "ASSIGNED",
      payment_method: "cod",
      assigned_to: COURIER,
    });
    expect((await moveAs(COURIER, null, id, "CANCELLED")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await moveAs(COURIER, null, id, "COMPLETED")).error).toMatch(/NOT_AUTHORIZED/);
    const picked = await moveAs(COURIER, null, id, "SHIPPED");
    expect(picked.error).toBeNull();
    expect(picked.row).toMatchObject({ fulfillment_status: "SHIPPED", status: "shipped" });

    const notMine = await insert({
      status: "confirmed",
      fulfillment_status: "ASSIGNED",
      payment_method: "cod",
    });
    expect((await moveAs(COURIER, null, notMine, "SHIPPED")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await moveAs(STRANGER, null, notMine, "SHIPPED")).error).toMatch(/NOT_AUTHORIZED/);
    expect((await moveAs(CLERK, null, notMine, "SHIPPED")).error).toMatch(/NOT_AUTHORIZED/);
  });

  it("stamps the hand-over time once", async () => {
    const id = await insert({
      status: "shipped",
      fulfillment_status: "SHIPPED",
      payment_method: "cod",
    });
    const done = await clerk(id, "DELIVERED");
    expect(done.error).toBeNull();
    expect(done.row.fulfillment_status).toBe("COMPLETED");
    expect(done.row.delivered_at).not.toBeNull();
  });
});

describe("the guard on the table", () => {
  it("refuses a stage or status written by a person, and lets the rest through", async () => {
    const id = await insert({
      status: "pending",
      fulfillment_status: "ON_HOLD",
      payment_method: "cod",
    });
    await db.exec(`SET ROLE authenticated`);
    await expect(
      db.query(`UPDATE public.orders SET fulfillment_status = 'COMPLETED' WHERE id = $1`, [id]),
    ).rejects.toThrow(/ORDER_STAGE_THROUGH_FUNCTION/);
    await expect(
      db.query(`UPDATE public.orders SET status = 'cancelled' WHERE id = $1`, [id]),
    ).rejects.toThrow(/ORDER_STAGE_THROUGH_FUNCTION/);
    // Written unchanged (an editor's save) and other columns go through.
    await db.query(
      `UPDATE public.orders SET status = 'pending', fulfillment_status = 'ON_HOLD', delivery_notes = 'x' WHERE id = $1`,
      [id],
    );
    await db.exec(`RESET ROLE`);
    await db.exec(`SET ROLE service_role`);
    await db.query(`UPDATE public.orders SET fulfillment_status = 'PACKING' WHERE id = $1`, [id]);
    await db.exec(`RESET ROLE`);
  });
});

describe("the screens' twin", () => {
  const STAGES = [
    "ON_HOLD",
    "NEEDS_PACKING",
    "PACKING",
    "SENT_TO_TAILOR",
    "RECEIVED_FROM_TAILOR",
    "READY_FOR_PICKUP",
    "ASSIGNED",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "COMPLETED",
    "CANCELLED",
  ];
  const ORDERS: Row[] = [];
  for (const fulfillment_method of ["delivery", "pickup", "digital", "appointment"])
    for (const [status, fulfillment_status] of [
      ["draft", "ON_HOLD"],
      ["pending", "ON_HOLD"],
      ["confirmed", "NEEDS_PACKING"],
      ["packing", "PACKING"],
      ["shipped", "SHIPPED"],
      ["completed", "COMPLETED"],
      ["cancelled", "CANCELLED"],
    ])
      for (const [payment_method, payment_status, advance_paid] of [
        ["cod", "unpaid", 0],
        ["benefit", "unpaid", 0],
        ["card", "partially_paid", 40],
        ["card", "paid", 100],
      ] as const)
        ORDERS.push({
          fulfillment_method,
          status,
          fulfillment_status,
          payment_method,
          payment_status,
          advance_paid,
          upfront_due: 40,
        });

  const PEOPLE: Array<[string, string | null, StageMover]> = [
    [CLERK, "manage_orders", { staff: true, admin: false, courier: false }],
    [OWNER, null, { staff: true, admin: true, courier: false }],
  ];

  it("agrees with the function on every order, person, stage and reason", async () => {
    let compared = 0;
    for (const order of ORDERS)
      for (const [uid, perm, who] of PEOPLE)
        for (const stage of STAGES)
          for (const reason of [undefined, "Customer asked"]) {
            const id = await insert(order);
            const options = reason ? { reason } : {};
            const { error, row } = await moveAs(uid, perm, id, stage, options);
            const expected = stageMoveProblem(order, stage, who, { ...options, upfront: 40 });
            expect([stageProblemOf(error), order, stage, who.admin, reason]).toEqual([
              expected,
              order,
              stage,
              who.admin,
              reason,
            ]);
            if (!error && row.fulfillment_status !== order.fulfillment_status) {
              expect(row.status).toBe(
                stageStatus(stage, order.status, order.payment_status, order.advance_paid),
              );
            }
            compared++;
          }
    expect(compared).toBe(ORDERS.length * PEOPLE.length * STAGES.length * 2);
  });
});
