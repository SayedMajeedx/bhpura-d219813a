import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import storeOffers from "../supabase/migrations/20261027100000_store_offers.sql?raw";
import area from "../supabase/migrations/20261205100000_free_delivery_by_area.sql?raw";
import byKind from "../supabase/migrations/20261208100000_offers_by_kind_of_piece.sql?raw";
import wording from "../supabase/migrations/20261209100000_offer_own_wording.sql?raw";
import migration from "../supabase/migrations/20270107100000_bundle_price_offers.sql?raw";

// "Any N pieces for a set price" (migration 20270107100000), in a real Postgres over the offers
// engine: the dearest pieces make the sets, a set that saves nothing is not taken, leftover pieces
// pay their price, max_sets caps it; it stands alone against the pieces' percentages and the
// shopper gets whichever saves more, never both; the order builder's step and the checkout's
// preview give it as they give every offer, and a visitor reads its set.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const ABAYA = "00000000-0000-4000-8000-00000000a001";
const ABAYA_2 = "00000000-0000-4000-8000-00000000a002";
const DRESS = "00000000-0000-4000-8000-00000000d001";
const SCARF = "00000000-0000-4000-8000-00000000f001";
const FOREIGN = "00000000-0000-4000-8000-00000000e001";
const variantOf = (product: string) => product.replace(/(.{8})$/, (tail) => `9${tail.slice(1)}`);

let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT NULL::uuid $$;
    CREATE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
    CREATE FUNCTION public.can_access_brand(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE FUNCTION public.has_permission(text) RETURNS boolean LANGUAGE sql AS $$ SELECT true $$;
    CREATE TABLE public.brands (id uuid PRIMARY KEY, slug text, is_active boolean);
    INSERT INTO public.brands VALUES ('${BRAND}', 'store', true), ('${OTHER}', 'other', true);
    CREATE TABLE public.business_settings (brand_id uuid PRIMARY KEY,
      default_tax_rate numeric(5,2) NOT NULL DEFAULT 10, vat_inclusive boolean DEFAULT false,
      advance_allow_full_payment boolean DEFAULT true);
    INSERT INTO public.business_settings (brand_id) VALUES ('${BRAND}'), ('${OTHER}');
    CREATE TABLE public.products (id uuid PRIMARY KEY, brand_id uuid, category text,
      is_made_to_order boolean NOT NULL DEFAULT false);
    INSERT INTO public.products VALUES ('${ABAYA}', '${BRAND}', 'abayas', true),
      ('${ABAYA_2}', '${BRAND}', 'abayas', true), ('${DRESS}', '${BRAND}', 'dresses', false),
      ('${SCARF}', '${BRAND}', NULL, false), ('${FOREIGN}', '${OTHER}', 'abayas', false);
    CREATE TABLE public.product_variants (id uuid PRIMARY KEY, brand_id uuid, product_id uuid,
      selling_price numeric(14,3), original_price numeric(14,3));
    INSERT INTO public.product_variants VALUES
      ('${variantOf(ABAYA)}', '${BRAND}', '${ABAYA}', 35, NULL),
      ('${variantOf(ABAYA_2)}', '${BRAND}', '${ABAYA_2}', 33, NULL),
      ('${variantOf(DRESS)}', '${BRAND}', '${DRESS}', 8, NULL),
      ('${variantOf(SCARF)}', '${BRAND}', '${SCARF}', 5, NULL),
      ('${variantOf(FOREIGN)}', '${OTHER}', '${FOREIGN}', 99, NULL);
    CREATE TABLE public.pending_benefit_receipts (id uuid PRIMARY KEY, brand_id uuid,
      uploaded_at timestamptz, consumed_at timestamptz, expires_at timestamptz,
      public_url text, object_key text);
    CREATE TABLE public.idempotency_claims (brand_id uuid, idempotency_key text,
      request_hash text, order_id uuid, UNIQUE (brand_id, idempotency_key));
    CREATE TABLE public.orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid, customer_id uuid,
      invoice_number integer, status text DEFAULT 'pending', payment_status text DEFAULT 'unpaid',
      subtotal numeric(14,3) NOT NULL DEFAULT 0, discount numeric(14,3) NOT NULL DEFAULT 0,
      shipping numeric(14,3) NOT NULL DEFAULT 0, tax_rate numeric(5,2) NOT NULL DEFAULT 0,
      tax_amount numeric(14,3) NOT NULL DEFAULT 0, total numeric(14,3) NOT NULL DEFAULT 0,
      promo_code text, promo_code_id uuid, idempotency_key text, request_hash text,
      advance_rules jsonb, destination_country text, delivery_address_snapshot jsonb,
      benefit_receipt_url text, benefit_receipt_key text,
      confirmation_email_token uuid DEFAULT gen_random_uuid());
    CREATE TABLE public.order_items (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id uuid REFERENCES public.orders(id), product_id uuid, variant_id uuid,
      quantity integer NOT NULL DEFAULT 1, line_total numeric(14,3) NOT NULL DEFAULT 0,
      location text);
    CREATE TABLE public.customers (id uuid PRIMARY KEY, auth_user_id uuid);
    CREATE TABLE public.loyalty_accounts (brand_id uuid, customer_id uuid, current_tier_key text);
    CREATE TABLE public.brand_loyalty_tiers (brand_id uuid, tier_key text, free_shipping boolean);
    CREATE TABLE public.brand_loyalty_programs (brand_id uuid, is_enabled boolean);
    CREATE FUNCTION public.advance_full_payment_rules() RETURNS jsonb LANGUAGE sql
      AS $$ SELECT '[]'::jsonb $$;
    CREATE FUNCTION public.assign_order_pickup_partner(uuid, uuid) RETURNS void LANGUAGE sql
      AS $$ SELECT $$;
    CREATE FUNCTION public.set_order_requested_time(uuid, text, text) RETURNS void LANGUAGE sql
      AS $$ SELECT $$;
    -- The store's delivery fee: 2.000 wherever it goes.
    CREATE FUNCTION public.storefront_delivery_fee(uuid, text, text, integer) RETURNS numeric
      LANGUAGE sql AS $$ SELECT 2::numeric $$;
    -- A promo code is worth what the test says ('code_discount' in the customer).
    CREATE FUNCTION public.validate_promo_code(p_brand_slug text, p_code text, p_subtotal numeric,
      p_items jsonb DEFAULT NULL, p_customer_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql
      AS $$ SELECT CASE WHEN upper(p_code) = 'BAD' THEN jsonb_build_object('valid', false)
        ELSE jsonb_build_object('valid', true, 'discount_amount',
          least(p_subtotal, substring(p_code from '[0-9.]+')::numeric)) END $$;
    -- The order and its lines as the core builder leaves them: lines priced by the test, the
    -- promo code's discount applied.
    CREATE FUNCTION public.place_storefront_order_core(p_brand_slug text, p_customer jsonb,
      p_items jsonb, p_payment_method text, p_notes text, p_fulfillment text, p_branch_id uuid,
      p_digital_channel text, p_digital_contact text, p_promo_code text)
    RETURNS jsonb LANGUAGE plpgsql AS $$
    DECLARE v_id uuid; v_sub numeric; v_code numeric := 0;
    BEGIN
      SELECT COALESCE(sum((i->>'line_total')::numeric), 0) INTO v_sub
        FROM jsonb_array_elements(p_items) i;
      IF p_promo_code IS NOT NULL THEN
        v_code := (public.validate_promo_code(p_brand_slug, p_promo_code, v_sub) ->> 'discount_amount')::numeric;
      END IF;
      -- The address as the snapshot trigger copies it onto the order: its area.
      INSERT INTO public.orders (brand_id, subtotal, discount, promo_code, promo_code_id, total,
        delivery_address_snapshot)
      VALUES ('${BRAND}', v_sub, v_code, p_promo_code,
        CASE WHEN p_promo_code IS NULL THEN NULL ELSE gen_random_uuid() END, v_sub - v_code,
        CASE WHEN p_customer ? 'region' THEN jsonb_build_object('region', p_customer ->> 'region') END)
      RETURNING id INTO v_id;
      INSERT INTO public.order_items (order_id, product_id, variant_id, quantity, line_total)
      SELECT v_id, (i->>'product_id')::uuid, (i->>'variant_id')::uuid, (i->>'quantity')::int,
             (i->>'line_total')::numeric
        FROM jsonb_array_elements(p_items) i;
      RETURN jsonb_build_object('success', true, 'order_id', v_id, 'discount', v_code);
    END $$;
  `);
  await db.exec(storeOffers);
  await db.exec(area);
  await db.exec(byKind);
  await db.exec(wording);
  await db.exec(migration);
});

type Offer = Record<string, unknown>;
type Applied = { id: string; kind: string; name_en: string; amount: number };
type Outcome = { offer_discount: number; code_kept: boolean; applied: Applied[] };

async function setOffers(offers: Offer[]) {
  await db.query("DELETE FROM public.store_offers");
  let at = 0;
  for (const offer of offers) {
    at += 1;
    const columns = Object.keys(offer);
    await db.query(
      `INSERT INTO public.store_offers (brand_id, created_at, ${columns.join(", ")})
       VALUES ($1, now() - interval '${100 - at} minutes', ${columns.map((_, i) => `$${i + 2}`).join(", ")})`,
      [BRAND, ...columns.map((c) => offer[c])],
    );
  }
}

type Line = { product?: string; price: number; quantity?: number; madeToOrder?: boolean };
const lines = (list: Line[]) =>
  JSON.stringify(
    list.map((l) => ({
      product_id: l.product ?? ABAYA,
      category: l.product === DRESS ? "dresses" : "abayas",
      quantity: l.quantity ?? 1,
      line_total: l.price * (l.quantity ?? 1),
      on_sale: false,
      made_to_order: l.madeToOrder ?? false,
    })),
  );

async function outcome(list: Line[], code = 0) {
  const r = await db.query<{ r: Outcome }>(
    `SELECT public.store_offers_outcome(public.store_offers_live($1), $2::jsonb, 'best', $3,
       'pickup', 'BH') AS r`,
    [BRAND, lines(list), code],
  );
  const out = r.rows[0].r;
  return {
    ...out,
    offer_discount: Number(out.offer_discount),
    applied: out.applied.map((a) => [a.name_en, Number(a.amount)] as const),
  };
}

const pair: Offer = {
  kind: "bundle_price",
  name_en: "Any two for 41",
  bundle_quantity: 2,
  bundle_price: 41,
  category_slugs: ["abayas"],
  pieces: "ready",
};
const thirty: Offer = {
  kind: "discount",
  name_en: "30% off",
  discount_type: "percentage",
  discount_value: 30,
  category_slugs: ["abayas"],
  pieces: "ready",
};

describe("any two for 41", () => {
  it("takes a pair down to 41", async () => {
    await setOffers([pair]);
    expect(await outcome([{ price: 35 }, { price: 33 }])).toMatchObject({
      offer_discount: 27,
      applied: [["Any two for 41", 27]],
    });
  });

  it("makes the sets of the dearest pieces and lets a leftover pay its price", async () => {
    await setOffers([pair]);
    // 35 + 33 is a set (27 off); 22 is left over.
    expect((await outcome([{ price: 22 }, { price: 35 }, { price: 33 }])).offer_discount).toBe(27);
    // Four pieces: (35 + 33) saves 27 and (24 + 22) saves 5.
    const four = [{ price: 35 }, { price: 33 }, { price: 24 }, { price: 22 }];
    expect((await outcome(four)).offer_discount).toBe(32);
    // Two of one line are a set too.
    expect((await outcome([{ price: 35, quantity: 2 }])).offer_discount).toBe(29);
  });

  it("never takes a set that costs no more than its pieces", async () => {
    await setOffers([pair]);
    expect(await outcome([{ price: 20 }, { price: 21 }])).toMatchObject({
      offer_discount: 0,
      applied: [],
    });
    // The second pair (20 + 19) would cost more as a set: only the first is taken.
    const cart = [{ price: 35 }, { price: 33 }, { price: 20 }, { price: 19 }];
    expect((await outcome(cart)).offer_discount).toBe(27);
  });

  it("is taken as many times as it may", async () => {
    await setOffers([{ ...pair, max_sets: 1 }]);
    const four = [{ price: 35 }, { price: 33 }, { price: 24 }, { price: 22 }];
    expect((await outcome(four)).offer_discount).toBe(27);
  });

  it("counts only the pieces it reaches", async () => {
    await setOffers([pair]);
    // A tailored abaya and a dress are not in it: one ready abaya alone makes no set.
    const cart = [{ price: 35 }, { price: 33, madeToOrder: true }, { product: DRESS, price: 8 }];
    expect((await outcome(cart)).offer_discount).toBe(0);
  });

  it("works with sets of three", async () => {
    await setOffers([{ ...pair, name_en: "Three for 60", bundle_quantity: 3, bundle_price: 60 }]);
    expect((await outcome([{ price: 35 }, { price: 33 }, { price: 22 }])).offer_discount).toBe(30);
    expect((await outcome([{ price: 35 }, { price: 33 }])).offer_discount).toBe(0);
  });
});

describe("against the store's 30%", () => {
  it("gives the shopper whichever saves more, never both", async () => {
    await setOffers([thirty, pair]);
    // 35 + 33: the pair saves 27, 30% saves 20.4.
    expect(await outcome([{ price: 35 }, { price: 33 }])).toMatchObject({
      offer_discount: 27,
      applied: [["Any two for 41", 27]],
    });
    // 22 + 22: the pair saves 3, 30% saves 13.2.
    expect(await outcome([{ price: 22 }, { price: 22 }])).toMatchObject({
      offer_discount: 13.2,
      applied: [["30% off", 13.2]],
    });
    // One piece: no pair, so 30%.
    expect((await outcome([{ price: 35 }])).offer_discount).toBe(10.5);
  });

  it("is weighed against a typed code like any offer", async () => {
    await setOffers([pair]);
    expect(await outcome([{ price: 35 }, { price: 33 }], 30)).toMatchObject({
      offer_discount: 0,
      code_kept: true,
    });
  });
});

describe("the table", () => {
  it("refuses a bundle with no set, a set of one, or no price", async () => {
    await expect(setOffers([{ ...pair, bundle_price: null }])).rejects.toThrow();
    await expect(setOffers([{ ...pair, bundle_quantity: null }])).rejects.toThrow();
    await expect(setOffers([{ ...pair, bundle_quantity: 1 }])).rejects.toThrow();
    await expect(setOffers([{ ...pair, bundle_price: 0 }])).rejects.toThrow();
    await expect(setOffers([{ ...pair, kind: "two_for_one" }])).rejects.toThrow();
  });

  it("keeps the kinds it had", async () => {
    await setOffers([
      thirty,
      { kind: "free_delivery" },
      { kind: "buy_x_get_y", buy_quantity: 2, get_quantity: 1, get_percent: 100 },
    ]);
    const r = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM public.store_offers");
    expect(r.rows[0].n).toBe(3);
  });
});

describe("the order builder's step, the checkout's preview and what a visitor reads", () => {
  it("gives an order the pair", async () => {
    await setOffers([thirty, pair]);
    const order = await db.query<{ id: string }>(
      "INSERT INTO public.orders (brand_id, subtotal, total) VALUES ($1, 68, 68) RETURNING id",
      [BRAND],
    );
    const id = order.rows[0].id;
    await db.query(
      `INSERT INTO public.order_items (order_id, product_id, variant_id, quantity, line_total, location)
       VALUES ($1, $2, $3, 1, 35, 'main'), ($1, $4, $5, 1, 33, 'main')`,
      [id, ABAYA, variantOf(ABAYA), ABAYA_2, variantOf(ABAYA_2)],
    );
    await db.query("SELECT public.apply_store_offers($1, 'pickup', 'BH')", [id]);
    const row = await db.query<{
      discount: string;
      offer_discount: string;
      applied_offers: Applied[];
    }>("SELECT discount, offer_discount, applied_offers FROM public.orders WHERE id = $1", [id]);
    expect(Number(row.rows[0].offer_discount)).toBe(27);
    expect(Number(row.rows[0].discount)).toBe(27);
    expect(row.rows[0].applied_offers).toEqual([
      expect.objectContaining({ kind: "bundle_price", name_en: "Any two for 41" }),
    ]);
  });

  it("previews it for a cart of ready sizes", async () => {
    await setOffers([pair]);
    const r = await db.query<{ r: Outcome }>(
      "SELECT public.storefront_offers_preview('store', $1::jsonb, NULL, 'pickup', 'BH', NULL) AS r",
      [
        JSON.stringify([
          { variant_id: variantOf(ABAYA), quantity: 1, line_total: 35, tailored: false },
          { variant_id: variantOf(ABAYA_2), quantity: 1, line_total: 33, tailored: false },
        ]),
      ],
    );
    expect(Number(r.rows[0].r.offer_discount)).toBe(27);
  });

  it("tells a visitor the set", async () => {
    await setOffers([pair]);
    const r = await db.query<{
      r: Array<{ kind: string; bundle_quantity: number; bundle_price: string }>;
    }>("SELECT public.storefront_active_offers('store') AS r");
    expect(r.rows[0].r[0]).toMatchObject({ kind: "bundle_price", bundle_quantity: 2 });
    expect(Number(r.rows[0].r[0].bundle_price)).toBe(41);
  });
});
