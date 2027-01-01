import returnIntegrityMigration from "../supabase/migrations/20270115100000_customer_return_integrity.sql?raw";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import stageMigration from "../supabase/migrations/20270104100000_order_stage_function.sql?raw";
import failedDeliveryMigration from "../supabase/migrations/20270105100000_failed_delivery.sql?raw";
import integrityMigration from "../supabase/migrations/20270114100000_order_parcel_integrity.sql?raw";
import trackingMigration from "../supabase/migrations/20270118100000_correct_parcel_tracking.sql?raw";
import migration from "../supabase/migrations/20270110100000_order_parcels_payment_link_returns.sql?raw";

// Parcels, the payment link and returns without an account (migration 20270110100000), run in a
// real Postgres as the people who call them: order staff, a clerk with no permission, a customer,
// a stranger and the server.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const OWNER = "00000000-0000-4000-8000-00000000a001";
const CLERK = "00000000-0000-4000-8000-00000000a002";
const STRANGER = "00000000-0000-4000-8000-00000000a004";
const SHOPPER = "00000000-0000-4000-8000-00000000a005";
const CUSTOMER = "00000000-0000-4000-8000-00000000c001";

let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
    CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE
      AS $$ SELECT NULLIF(current_setting('test.role', true), '') $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    CREATE TABLE public.brands (id uuid PRIMARY KEY);
    INSERT INTO public.brands VALUES ('${BRAND}'), ('${OTHER}');
    CREATE TABLE public.business_settings (brand_id uuid, benefit_enabled boolean);
    INSERT INTO public.business_settings VALUES ('${BRAND}', true), ('${OTHER}', false);
    CREATE TABLE public.profiles (id uuid PRIMARY KEY, brand_id uuid, role text);
    INSERT INTO public.profiles VALUES ('${OWNER}', '${BRAND}', 'admin'),
      ('${CLERK}', '${BRAND}', 'staff'), ('${STRANGER}', '${OTHER}', 'admin');
    CREATE FUNCTION public.can_access_brand(_brand_id uuid) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND brand_id = _brand_id) $$;
    CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin') $$;
    CREATE FUNCTION public.is_super_admin() RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
    CREATE FUNCTION public.staff_brand_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT brand_id FROM public.profiles WHERE id = auth.uid() $$;
    CREATE FUNCTION public.has_permission(p text) RETURNS boolean LANGUAGE sql STABLE
      AS $$ SELECT current_setting('test.perm', true) = p $$;
    CREATE TABLE public.customers (id uuid PRIMARY KEY, auth_user_id uuid);
    INSERT INTO public.customers VALUES ('${CUSTOMER}', '${SHOPPER}');
    CREATE FUNCTION public.storefront_user_owns_customer(p_customer uuid) RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER
      AS $$ SELECT EXISTS (SELECT 1 FROM public.customers WHERE id = p_customer AND auth_user_id = auth.uid()) $$;
    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid, customer_id uuid,
      invoice_number integer DEFAULT 1042, status text, payment_method text, payment_status text,
      fulfillment_method text DEFAULT 'delivery', fulfillment_status text DEFAULT 'PACKING',
      assigned_to uuid, delivery_notes text, subtotal numeric, discount numeric DEFAULT 0,
      tax_rate numeric DEFAULT 0, tax_amount numeric DEFAULT 0, total numeric,
      advance_paid numeric DEFAULT 0, gift_card_paid numeric DEFAULT 0, advance_due numeric,
      public_invoice_token uuid DEFAULT gen_random_uuid(), benefit_receipt_key text,
      benefit_receipt_url text, benefit_receipt_uploaded_at timestamptz,
      benefit_receipt_rejected_at timestamptz, benefit_receipt_rejection_reason text,
      delivered_at timestamptz, completed_at timestamptz,
      created_at timestamptz DEFAULT now(), updated_at timestamptz);
    CREATE TABLE public.order_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid,
      order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE, product_id uuid,
      variant_id uuid, quantity integer, unit_price numeric);
    CREATE TABLE public.bookings (order_id uuid, brand_id uuid, deposit_amount numeric);
    CREATE FUNCTION public.order_advance_due(p_order_id uuid) RETURNS numeric LANGUAGE sql STABLE
      AS $$ SELECT advance_due FROM public.orders WHERE id = p_order_id $$;
    CREATE TABLE public.pending_benefit_receipts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid, object_key text, public_url text, uploaded_at timestamptz,
      consumed_at timestamptz, expires_at timestamptz DEFAULT now() + interval '30 minutes');
    CREATE TABLE public.activity_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid,
      brand_id uuid, order_id uuid, action text, message_en text, message_ar text, metadata jsonb);
    CREATE TABLE public.brand_return_policies (brand_id uuid PRIMARY KEY,
      return_window_days integer DEFAULT 14, allow_discounted_items boolean DEFAULT true,
      excluded_product_ids uuid[] DEFAULT '{}', customer_shipping_fee_borne_by text DEFAULT 'brand',
      return_shipping_fee numeric DEFAULT 0, auto_approve_policy boolean DEFAULT false,
      allowed_compensation_methods text[] DEFAULT ARRAY['refund_original','store_credit','exchange'], require_images boolean DEFAULT false,
      allow_partial_returns boolean DEFAULT true, excluded_category_ids uuid[] DEFAULT '{}');
    INSERT INTO public.brand_return_policies (brand_id) VALUES ('${BRAND}');
    CREATE TABLE public.return_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid, order_id uuid, customer_id uuid, return_number text, status text, type text,
      requested_by text, requested_by_user_id uuid, reason text, reason_details text,
      preferred_compensation text, images text[], pickup_address jsonb, return_fee numeric,
      total_item_refund numeric, pro_rated_discount_deduction numeric, tax_refund numeric,
      net_refund_amount numeric);
    ALTER TABLE public.return_requests ENABLE ROW LEVEL SECURITY;
    GRANT INSERT ON public.return_requests TO authenticated;
    CREATE POLICY return_requests_customer_insert ON public.return_requests FOR INSERT TO authenticated WITH CHECK (true);
    CREATE TABLE public.return_items (brand_id uuid, return_id uuid, order_item_id uuid,
      product_id uuid, variant_id uuid, quantity integer, unit_price numeric, total_price numeric,
      reason text, action_type text, replacement_variant_id uuid);
  `);
  await db.exec("GRANT SELECT ON public.orders TO authenticated");
  await db.exec(stageMigration);
  // Load the production stage RPC's latest failed-delivery revision, without unrelated delivery tables.
  await db.exec(
    failedDeliveryMigration.slice(
      failedDeliveryMigration.indexOf("CREATE OR REPLACE FUNCTION public.set_order_stage("),
      failedDeliveryMigration.indexOf("-- Each delivery that could not be made."),
    ),
  );
  await db.exec(migration);
  await db.exec(integrityMigration);
  await db.exec(returnIntegrityMigration);
  await db.exec(trackingMigration);
});

async function order(row: Record<string, unknown> = {}) {
  const cols: Record<string, unknown> = {
    brand_id: BRAND,
    customer_id: CUSTOMER,
    status: "confirmed",
    payment_method: "cod",
    payment_status: "unpaid",
    subtotal: 60,
    total: 60,
    ...row,
  };
  const names = Object.keys(cols);
  const { rows } = await db.query<{ id: string; public_invoice_token: string }>(
    `INSERT INTO public.orders (${names.join(",")}) VALUES (${names.map((_, i) => `$${i + 1}`).join(",")})
     RETURNING id, public_invoice_token`,
    Object.values(cols),
  );
  const item = async (quantity: number, price: number) =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.order_items (brand_id, order_id, quantity, unit_price)
         VALUES ($1,$2,$3,$4) RETURNING id`,
        [cols.brand_id, rows[0].id, quantity, price],
      )
    ).rows[0].id;
  return {
    ...rows[0],
    token: rows[0].public_invoice_token,
    a: await item(2, 20),
    b: await item(1, 20),
  };
}

type Who = { uid?: string; perm?: string; role?: "anon" | "authenticated" | "service_role" };
const STAFF: Who = { uid: CLERK, perm: "manage_orders" };
const SERVER: Who = { role: "service_role" };

async function as<T = Record<string, unknown>>(who: Who, sql: string, params: unknown[] = []) {
  const role = who.role ?? "authenticated";
  await db.exec(`SET test.uid = '${who.uid ?? ""}'; SET test.perm = '${who.perm ?? ""}';
    SET test.role = '${role}'; SET ROLE ${role}`);
  try {
    return { error: null, rows: (await db.query<T>(sql, params)).rows };
  } catch (error) {
    return { error: (error as Error).message, rows: [] as T[] };
  } finally {
    await db.exec("RESET ROLE");
  }
}

const parcel = (who: Who, id: string, lines: unknown, extra: unknown[] = []) =>
  as<{ r: { parcel_id: string; number: number } }>(
    who,
    "SELECT public.record_order_parcel($1, $2::jsonb, $3, $4, $5, $6) AS r",
    [
      id,
      JSON.stringify(lines),
      extra[0] ?? null,
      extra[1] ?? null,
      extra[2] ?? null,
      extra[3] ?? null,
    ],
  );

describe("parcels", () => {
  it("sends an order in two parcels, never more of a line than is left", async () => {
    const o = await order();
    const first = await parcel(
      STAFF,
      o.id,
      [{ order_item_id: o.a, quantity: 1 }],
      ["Aramex", "AX123", "https://aramex.com/track/AX123"],
    );
    expect(first.rows[0].r.number).toBe(1);
    const tooMany = await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 2 }]);
    expect(tooMany.error).toContain("MORE_THAN_LEFT");
    const second = await parcel(STAFF, o.id, [
      { order_item_id: o.a, quantity: 1 },
      { order_item_id: o.b, quantity: 1 },
    ]);
    expect(second.rows[0].r.number).toBe(2);
    // The refused one left nothing behind, and the order's own state is not touched.
    const { rows } = await db.query("SELECT 1 FROM public.order_parcels WHERE order_id = $1", [
      o.id,
    ]);
    expect(rows).toHaveLength(2);
    const { rows: after } = await db.query<{ status: string }>(
      "SELECT status FROM public.orders WHERE id = $1",
      [o.id],
    );
    expect(after[0].status).toBe("confirmed");
  });

  it("one press is one parcel, and a parcel taken off leaves its pieces to send", async () => {
    const o = await order();
    const request = "00000000-0000-4000-8000-0000000000e1";
    const lines = [{ order_item_id: o.a, quantity: 2 }];
    const one = await parcel(STAFF, o.id, lines, [null, "T1", null, request]);
    const again = await parcel(STAFF, o.id, lines, [null, "T1", null, request]);
    expect(again.rows[0].r.parcel_id).toBe(one.rows[0].r.parcel_id);
    const removed = await as(STAFF, "SELECT public.remove_order_parcel($1)", [
      one.rows[0].r.parcel_id,
    ]);
    expect(removed.error).toBeNull();
    expect((await parcel(STAFF, o.id, lines)).error).toBeNull();
  });

  it("is for order staff of the store, on a delivery that still stands, with a safe link", async () => {
    const o = await order();
    const lines = [{ order_item_id: o.a, quantity: 1 }];
    expect((await parcel({ uid: CLERK }, o.id, lines)).error).toContain("NOT_AUTHORIZED");
    expect((await parcel({ uid: STRANGER }, o.id, lines)).error).toContain("NOT_AUTHORIZED");
    expect((await parcel({ role: "anon" }, o.id, lines)).error).toContain("permission denied");
    expect((await parcel(STAFF, o.id, [])).error).toContain("NOTHING_IN_PARCEL");
    expect((await parcel(STAFF, o.id, lines, [null, null, "javascript:alert(1)"])).error).toContain(
      "INVALID_LINK",
    );
    const pickup = await order({ fulfillment_method: "pickup" });
    expect(
      (await parcel(STAFF, pickup.id, [{ order_item_id: pickup.a, quantity: 1 }])).error,
    ).toContain("STAGE_NOT_FOR_ORDER");
    const gone = await order({ status: "cancelled" });
    expect(
      (await parcel(STAFF, gone.id, [{ order_item_id: gone.a, quantity: 1 }])).error,
    ).toContain("ORDER_CANCELLED");
    // Another order's line is not this order's.
    expect((await parcel(STAFF, o.id, [{ order_item_id: pickup.a, quantity: 1 }])).error).toContain(
      "ORDER_ITEM_NOT_FOUND",
    );
  });

  it("another store reads none, and nobody writes the table by hand", async () => {
    const o = await order();
    await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 1 }]);
    const mine = await as(STAFF, "SELECT * FROM public.order_parcels WHERE order_id = $1", [o.id]);
    expect(mine.rows).toHaveLength(1);
    expect(
      (await as(STAFF, "SELECT * FROM public.order_parcel_lines")).rows.length,
    ).toBeGreaterThan(0);
    // The order's own customer follows it from their account.
    const own = await as(
      { uid: SHOPPER },
      "SELECT * FROM public.order_parcels WHERE order_id = $1",
      [o.id],
    );
    expect(own.rows).toHaveLength(1);
    const theirs = { uid: STRANGER };
    expect((await as(theirs, "SELECT * FROM public.order_parcels")).rows).toHaveLength(0);
    expect((await as(theirs, "SELECT * FROM public.order_parcel_lines")).rows).toHaveLength(0);
    expect((await as(STAFF, "DELETE FROM public.order_parcels")).error).toContain(
      "permission denied",
    );
  });
});

describe("correcting a parcel's tracking", () => {
  const correct = (who: Who, id: string, carrier: unknown, number: unknown, url: unknown = null) =>
    as(who, "SELECT public.correct_order_parcel_tracking($1, $2, $3, $4)", [
      id,
      carrier,
      number,
      url,
    ]);
  const kept = async (id: string) =>
    (
      await db.query(
        `SELECT p.carrier, p.tracking_number, p.tracking_url,
           (SELECT sum(quantity)::int FROM public.order_parcel_lines WHERE parcel_id = p.id) AS pieces
         FROM public.order_parcels p WHERE id = $1`,
        [id],
      )
    ).rows[0];

  it("works once the order is on its way, keeps the pieces and what it was before", async () => {
    const o = await order();
    const sent = await parcel(
      STAFF,
      o.id,
      [
        { order_item_id: o.a, quantity: 2 },
        { order_item_id: o.b, quantity: 1 },
      ],
      ["Aramex", "AX12"],
    );
    const id = sent.rows[0].r.parcel_id;
    expect(
      (await as(STAFF, "SELECT public.advance_order_after_parcels($1, 'PACKING')", [o.id])).error,
    ).toBeNull();
    expect((await correct(STAFF, id, "DHL", " DH99 ")).error).toBeNull();
    expect(await kept(id)).toEqual({
      carrier: "DHL",
      tracking_number: "DH99",
      tracking_url: null,
      pieces: 3,
    });
    // The same again writes nothing more.
    await correct(STAFF, id, "DHL", "DH99");
    const logs = await db.query<{ metadata: { from: { tracking_number: string } } }>(
      "SELECT metadata FROM public.activity_logs WHERE order_id = $1 AND action = 'parcel_tracking_corrected'",
      [o.id],
    );
    expect(logs.rows).toHaveLength(1);
    expect(logs.rows[0].metadata.from.tracking_number).toBe("AX12");
    const { rows } = await db.query<{ fulfillment_status: string }>(
      "SELECT fulfillment_status FROM public.orders WHERE id = $1",
      [o.id],
    );
    expect(rows[0].fulfillment_status).toBe("SHIPPED");
  });

  it("is for the store's order staff, with a bounded number and a safe link", async () => {
    const o = await order();
    const sent = await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 1 }], ["DHL", "1"]);
    const id = sent.rows[0].r.parcel_id;
    expect((await correct({ uid: CLERK }, id, "DHL", "2")).error).toContain("NOT_AUTHORIZED");
    expect((await correct({ uid: STRANGER }, id, "DHL", "2")).error).toContain("NOT_AUTHORIZED");
    expect((await correct({ role: "anon" }, id, "DHL", "2")).error).toContain("permission denied");
    expect((await correct(STAFF, id, "DHL", "9".repeat(81))).error).toContain("VALUE_TOO_LONG");
    expect((await correct(STAFF, id, "DHL", "2", "javascript:alert(1)")).error).toContain(
      "INVALID_LINK",
    );
    expect((await correct(STAFF, crypto.randomUUID(), "DHL", "2")).error).toContain(
      "PARCEL_NOT_FOUND",
    );
    expect(await kept(id)).toMatchObject({ tracking_number: "1", tracking_url: null });
  });
});

describe("parcel integrity at the stage boundary", () => {
  const advance = (who: Who, id: string, stage = "PACKING") =>
    as(who, "SELECT public.advance_order_after_parcels($1, $2)", [id, stage]);
  const remove = (id: string) => as(STAFF, "SELECT public.remove_order_parcel($1)", [id]);
  const complete = (o: Awaited<ReturnType<typeof order>>) => [
    { order_item_id: o.a, quantity: 2 },
    { order_item_id: o.b, quantity: 1 },
  ];

  it("requires the current stage and exact parcel allocation, and locks dispatch history", async () => {
    const o = await order();
    expect((await advance(STAFF, o.id)).error).toContain("PARCEL_ALLOCATION_INCOMPLETE");
    const first = await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 2 }]);
    expect((await advance(STAFF, o.id)).error).toContain("PARCEL_ALLOCATION_INCOMPLETE");
    const second = await parcel(STAFF, o.id, [{ order_item_id: o.b, quantity: 1 }]);
    expect((await advance(STAFF, o.id, "ASSIGNED")).error).toContain("PARCEL_STAGE_CHANGED");
    expect((await advance({ uid: STRANGER }, o.id)).error).toContain("NOT_AUTHORIZED");
    expect((await advance({ uid: CLERK }, o.id)).error).toContain("NOT_AUTHORIZED");
    expect((await advance({ role: "anon" }, o.id)).error).toContain("permission denied");
    expect((await remove(second.rows[0].r.parcel_id)).error).toBeNull();
    expect((await advance(STAFF, o.id)).error).toContain("PARCEL_ALLOCATION_INCOMPLETE");
    await parcel(STAFF, o.id, [{ order_item_id: o.b, quantity: 1 }]);
    expect((await advance(STAFF, o.id)).error).toBeNull();
    expect((await remove(first.rows[0].r.parcel_id)).error).toContain("PARCEL_ORDER_DISPATCHED");
    expect((await advance(STAFF, o.id)).error).toContain("PARCEL_STAGE_CHANGED");
    expect(
      (
        await db.query(
          "SELECT status, fulfillment_status, delivered_at FROM public.orders WHERE id=$1",
          [o.id],
        )
      ).rows[0],
    ).toEqual({ status: "shipped", fulfillment_status: "SHIPPED", delivered_at: null });
  });

  it("delegates to the actual payment gate without moving the recorded parcel", async () => {
    const o = await order({ payment_method: "benefit", payment_status: "unpaid" });
    expect((await parcel(STAFF, o.id, complete(o))).error).toBeNull();
    expect((await advance(STAFF, o.id)).error).toContain("ORDER_UNPAID");
    expect(
      (await db.query("SELECT fulfillment_status FROM public.orders WHERE id=$1", [o.id])).rows[0],
    ).toEqual({ fulfillment_status: "PACKING" });
    expect(
      (await db.query("SELECT id FROM public.order_parcels WHERE order_id=$1", [o.id])).rows,
    ).toHaveLength(1);
    const local = await order();
    expect(
      (await as(STAFF, "SELECT public.set_order_stage($1, 'SHIPPED')", [local.id])).error,
    ).toBeNull();
  });

  it("rejects changed or removed requests and non-integer or duplicate lines", async () => {
    const o = await order();
    const request = crypto.randomUUID();
    const args = ["Aramex", "T2", null, request];
    const one = await parcel(STAFF, o.id, complete(o), args);
    const again = await parcel(STAFF, o.id, [...complete(o)].reverse(), args);
    expect(again.rows[0].r).toEqual(one.rows[0].r);
    expect(
      (await parcel(STAFF, o.id, complete(o), ["Aramex", "T3", null, request])).error,
    ).toContain("PARCEL_REQUEST_CONFLICT");
    expect((await remove(one.rows[0].r.parcel_id)).error).toBeNull();
    expect((await parcel(STAFF, o.id, complete(o), args)).error).toContain(
      "PARCEL_REQUEST_REMOVED",
    );
    expect((await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 1.5 }])).error).toContain(
      "INVALID_PARCEL_LINES",
    );
    expect((await parcel(STAFF, o.id, [complete(o)[0], complete(o)[0]])).error).toContain(
      "INVALID_PARCEL_LINES",
    );
  });

  it("returns an identical previously recorded request even after the order closes", async () => {
    const o = await order();
    const args = [null, null, null, crypto.randomUUID()];
    const first = await parcel(STAFF, o.id, complete(o), args);
    expect((await advance(STAFF, o.id)).error).toBeNull();
    expect(
      (await as(STAFF, "SELECT public.set_order_stage($1, 'COMPLETED')", [o.id])).error,
    ).toBeNull();
    expect((await parcel(STAFF, o.id, complete(o), args)).rows[0].r).toEqual(first.rows[0].r);
  });

  it("protects allocated items but allows unallocated edits and whole order deletion", async () => {
    const o = await order();
    await parcel(STAFF, o.id, [{ order_item_id: o.a, quantity: 2 }]);
    await expect(
      db.query("UPDATE public.order_items SET quantity=1 WHERE id=$1", [o.a]),
    ).rejects.toThrow("PARCEL_LINE_ALLOCATED");
    await expect(db.query("DELETE FROM public.order_items WHERE id=$1", [o.a])).rejects.toThrow(
      "PARCEL_LINE_ALLOCATED",
    );
    await expect(
      db.query("UPDATE public.order_items SET product_id=gen_random_uuid() WHERE id=$1", [o.a]),
    ).rejects.toThrow("PARCEL_LINE_ALLOCATED");
    await db.query("UPDATE public.order_items SET quantity=2 WHERE id=$1", [o.b]);
    await db.query("DELETE FROM public.orders WHERE id=$1", [o.id]);
    expect(
      (await db.query("SELECT id FROM public.order_items WHERE order_id=$1", [o.id])).rows,
    ).toHaveLength(0);
  });

  it("does not record new parcels against closed or draft orders", async () => {
    for (const state of [
      { status: "draft" },
      { status: "completed" },
      { fulfillment_status: "COMPLETED" },
    ]) {
      const o = await order(state);
      expect((await parcel(STAFF, o.id, complete(o))).error).toContain("ORDER_CLOSED");
    }
  });
});

describe("the payment link", () => {
  const due = async (id: string) =>
    (
      await as<{ r: Record<string, unknown> }>(
        SERVER,
        "SELECT public.order_payment_link_due($1) AS r",
        [id],
      )
    ).rows[0].r;
  const receipt = async (row: Record<string, unknown> = {}) =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO public.pending_benefit_receipts (brand_id, object_key, uploaded_at)
         VALUES ($1, 'brands/x/benefit-receipts/r.jpg', $2) RETURNING id`,
        [row.brand_id ?? BRAND, row.uploaded_at === undefined ? "2026-12-25" : row.uploaded_at],
      )
    ).rows[0].id;
  const attach = (who: Who, token: string, id: string) =>
    as(who, "SELECT public.attach_order_transfer_receipt($1, $2) AS r", [token, id]);

  it("asks for what approving the transfer records", async () => {
    expect(await due((await order()).id)).toMatchObject({ state: "open", due: 60, part: false });
    expect(await due((await order({ advance_due: 30 })).id)).toMatchObject({ due: 30, part: true });
    const gift = await order({
      gift_card_paid: 10,
      advance_paid: 10,
      payment_status: "partially_paid",
    });
    expect(await due(gift.id)).toMatchObject({ state: "open", due: 50 });
  });

  it("asks for nothing once paid, part paid, closed or waiting for a check", async () => {
    expect(await due((await order({ payment_status: "paid", advance_paid: 60 })).id)).toMatchObject(
      {
        state: "paid",
      },
    );
    const part = await order({ payment_status: "partially_paid", advance_paid: 30 });
    expect(await due(part.id)).toMatchObject({ state: "paid" });
    expect(await due((await order({ status: "cancelled" })).id)).toMatchObject({ state: "closed" });
    expect(await due((await order({ benefit_receipt_key: "k" })).id)).toMatchObject({
      state: "checking",
    });
  });

  it("puts the receipt on the order once, and records nothing as paid", async () => {
    const o = await order();
    const id = await receipt();
    expect((await attach(SERVER, o.token, id)).error).toBeNull();
    const { rows } = await db.query<Record<string, unknown>>(
      "SELECT payment_method, payment_status, status, benefit_receipt_key, advance_paid FROM public.orders WHERE id = $1",
      [o.id],
    );
    expect(rows[0]).toMatchObject({
      payment_method: "benefit",
      payment_status: "unpaid",
      status: "confirmed",
      benefit_receipt_key: "brands/x/benefit-receipts/r.jpg",
    });
    expect((await attach(SERVER, o.token, await receipt())).error).toContain(
      "NOTHING_TO_PAY:checking",
    );
    // The same receipt never pays for a second order.
    expect((await attach(SERVER, (await order()).token, id)).error).toContain(
      "BENEFIT_RECEIPT_INVALID",
    );
  });

  it("refuses another store's receipt, one never uploaded, a store without transfers, and a browser", async () => {
    const o = await order();
    expect((await attach(SERVER, o.token, await receipt({ brand_id: OTHER }))).error).toContain(
      "BENEFIT_RECEIPT_INVALID",
    );
    expect((await attach(SERVER, o.token, await receipt({ uploaded_at: null }))).error).toContain(
      "BENEFIT_RECEIPT_INVALID",
    );
    const other = await order({ brand_id: OTHER });
    expect((await attach(SERVER, other.token, await receipt({ brand_id: OTHER }))).error).toContain(
      "PAYMENT_METHOD_DISABLED",
    );
    expect((await attach({ role: "anon" }, o.token, await receipt())).error).toContain(
      "permission denied",
    );
  });
});

describe("asking for a return", () => {
  const ask = (
    who: Who,
    o: { id: string; a: string },
    items: unknown = [{ order_item_id: o.a, quantity: 1 }],
  ) =>
    as<{ r: { success: boolean; error?: string } }>(
      who,
      `SELECT public.rpc_create_return_request('${BRAND}', $1, 'customer', 'Size', NULL,
         'refund_original', $2::jsonb) AS r`,
      [o.id, JSON.stringify(items)],
    );
  const outcome = async (who: Who, o: { id: string; a: string }) => (await ask(who, o)).rows[0]?.r;

  it("is the order's own customer's, or the server's for a phone that matched", async () => {
    const o = await order({
      status: "completed",
      fulfillment_status: "COMPLETED",
      delivered_at: new Date(),
    });
    expect(await outcome({ uid: SHOPPER }, o)).toMatchObject({ success: true });
    expect(await outcome(SERVER, o)).toMatchObject({ success: true });
    // Any signed-in account could ask for one before.
    expect(await outcome({ uid: STRANGER }, o)).toMatchObject({ error: "NOT_AUTHORIZED_CUSTOMER" });
    const nobody = await order({
      status: "completed",
      fulfillment_status: "COMPLETED",
      customer_id: null,
      delivered_at: new Date(),
    });
    expect((await ask({ role: "anon" }, nobody)).error).toContain("permission denied");
    expect(await outcome({ uid: CLERK }, o)).toMatchObject({ error: "NOT_AUTHORIZED_CUSTOMER" });
  });

  it("counts its days from the hand-over, not from the order", async () => {
    const days = (n: number) => new Date(Date.now() - n * 86_400_000);
    const madeInThreeWeeks = await order({
      status: "completed",
      created_at: days(25),
      delivered_at: days(3),
    });
    expect(await outcome({ uid: SHOPPER }, madeInThreeWeeks)).toMatchObject({ success: true });
    const late = await order({ status: "completed", created_at: days(40), delivered_at: days(20) });
    expect(await outcome({ uid: SHOPPER }, late)).toMatchObject({ error: "RETURN_WINDOW_EXPIRED" });
  });
  it("rejects unfulfilled, cancelled, nonphysical and future handovers", async () => {
    for (const fields of [
      { status: "confirmed" },
      { status: "completed", delivered_at: null },
      { status: "completed", fulfillment_method: "digital", delivered_at: new Date() },
      { status: "cancelled", fulfillment_status: "COMPLETED", delivered_at: new Date() },
      { status: "completed", delivered_at: new Date(Date.now() + 86400000) },
    ]) {
      expect(await outcome(SERVER, await order(fields))).toMatchObject({
        error: "ORDER_NOT_HANDED_OVER",
      });
    }
  });
  it("rejects invalid and duplicate quantities and consumes only purchased pieces", async () => {
    const o = await order({ status: "completed", delivered_at: new Date() });
    for (const items of [
      [],
      [{ order_item_id: o.a, quantity: null }],
      [{ order_item_id: o.a, quantity: 1.5 }],
      [
        { order_item_id: o.a, quantity: 1 },
        { order_item_id: o.a, quantity: 1 },
      ],
    ]) {
      expect((await ask(SERVER, o, items)).rows[0]?.r).toMatchObject({ success: false });
    }
    expect(await outcome(SERVER, o)).toMatchObject({ success: true });
    expect(await outcome(SERVER, o)).toMatchObject({ success: true });
    expect((await ask(SERVER, o)).error).toContain("EXCEEDS_PURCHASED_QUANTITY");
  });
  it("prevents a direct insert bypass and respects staff-review policies", async () => {
    const o = await order({ status: "completed", delivered_at: new Date() });
    expect(
      (
        await as({ uid: SHOPPER }, "INSERT INTO public.return_requests (order_id) VALUES ($1)", [
          o.id,
        ])
      ).error,
    ).toContain("row-level security");
    await db.exec("UPDATE public.brand_return_policies SET allow_partial_returns=false");
    expect(await outcome(SERVER, o)).toMatchObject({ error: "RETURN_REQUIRES_STAFF_REVIEW" });
    await db.exec(
      "UPDATE public.brand_return_policies SET allow_partial_returns=true, require_images=true",
    );
    expect(await outcome(SERVER, o)).toMatchObject({ error: "RETURN_IMAGES_REQUIRED" });
    await db.exec("UPDATE public.brand_return_policies SET require_images=false");
  });
  it("does not create a policy for a shopper", async () => {
    await db.exec("DELETE FROM public.brand_return_policies");
    const o = await order({ status: "completed", delivered_at: new Date() });
    expect(await outcome(SERVER, o)).toMatchObject({ error: "RETURN_POLICY_UNAVAILABLE" });
    expect((await db.query("SELECT * FROM public.brand_return_policies")).rows).toHaveLength(0);
  });
});
