import { beforeAll, describe, expect, it, vi } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/20270109100000_customer_identity_and_home_country.sql?raw";
import previousBuilder from "../supabase/migrations/20261227100000_loyalty_tier_discount.sql?raw";
import giftBuilder from "../supabase/migrations/20261202100000_gift_orders.sql?raw";
import { phoneDigits } from "../src/lib/phone";
import { BRAND, loyaltyDatabase } from "./helpers/loyalty-db";

// Migration 20270109100000 run in a real Postgres over the real loyalty engine: one form for a
// phone (its twin in src/lib/phone.ts run beside it), two records of one customer made one with
// everything each held, a shopper's yes to offers kept on the customer, and the store's own
// country read as "local".
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const id = (n: string) => `00000000-0000-4000-8000-${n.padStart(12, "0")}`;
const KUWAIT = id("b2");
const STAFF = id("5a");
const ACCOUNT = id("ac");

let db: PGlite;
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) =>
  (await db.query<T>(sql, params)).rows[0];
const value = async (sql: string, params: unknown[] = []) =>
  Object.values((await one(sql, params)) ?? {})[0];

const builderOf = (sql: string) => {
  const start = sql.indexOf(
    "CREATE OR REPLACE FUNCTION public.place_storefront_order(p_brand_slug text",
  );
  const open = sql.indexOf("$function$", start);
  const end = sql.indexOf("$function$", open + 1);
  return start < 0 ? "" : sql.slice(start, end + "$function$".length);
};
const squash = (sql: string) => sql.replace(/\s+/g, " ").trim();

beforeAll(async () => {
  // Every column the storefront's settings view reads, so the view is made as it is live.
  const viewed = [
    ...migration.slice(migration.indexOf("CREATE OR REPLACE VIEW")).matchAll(/bs\.(\w+)/g),
  ]
    .map((m) => m[1])
    .filter((name) => name !== "brand_id" && name !== "store_country");
  db = await loyaltyDatabase([]);
  await db.exec(`
    ALTER TABLE public.business_settings
      ADD COLUMN IF NOT EXISTS delivery_fee numeric, ADD COLUMN IF NOT EXISTS shipping_zones jsonb;
    ${[...new Set(viewed)]
      .map((c) => `ALTER TABLE public.business_settings ADD COLUMN IF NOT EXISTS ${c} text;`)
      .join("\n")}
    INSERT INTO public.brands (id, slug, name_ar) VALUES ('${KUWAIT}', 'kuwait', 'الكويت');
    INSERT INTO public.business_settings (brand_id) VALUES ('${KUWAIT}');
    UPDATE public.business_settings SET delivery_fee = 2,
      shipping_zones = '[{"id":"gulf","fee":5,"countries":["SA","BH"]}]';
    ALTER TABLE public.customers
      ADD COLUMN user_id uuid, ADD COLUMN notes text, ADD COLUMN region text, ADD COLUMN block text,
      ADD COLUMN road text, ADD COLUMN house text, ADD COLUMN flat text,
      ADD COLUMN marketing_consent boolean NOT NULL DEFAULT false, ADD COLUMN opted_out_at timestamptz,
      ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN updated_at timestamptz;
    CREATE UNIQUE INDEX ON public.customers (brand_id, lower(email)) WHERE email IS NOT NULL;
    CREATE UNIQUE INDEX ON public.customers (brand_id, auth_user_id) WHERE auth_user_id IS NOT NULL;
    CREATE FUNCTION public.normalize_customer_email(text) RETURNS text LANGUAGE sql IMMUTABLE
      AS $$ SELECT nullif(lower(btrim($1)), '') $$;
    CREATE FUNCTION public.normalize_customer_identity_row() RETURNS trigger LANGUAGE plpgsql
      AS $$ BEGIN RETURN NEW; END $$;
    CREATE TRIGGER normalize_customer_identity_before_write BEFORE INSERT OR UPDATE ON public.customers
      FOR EACH ROW EXECUTE FUNCTION public.normalize_customer_identity_row();
    CREATE TABLE public.customer_addresses (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, region text,
      block text, road text, house text, flat text, is_default boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE UNIQUE INDEX ON public.customer_addresses (customer_id) WHERE is_default;
    ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shipping_address_id uuid,
      ADD COLUMN IF NOT EXISTS channel text, ADD COLUMN IF NOT EXISTS destination_country text;
    CREATE TABLE public.abandoned_carts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid,
      customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL, guest_phone text,
      marketing_consent boolean, recovered_order_id uuid);
    CREATE TABLE public.bookings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid);
    CREATE TABLE public.return_requests (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid);
    CREATE TABLE public.store_credits (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, amount numeric);
    CREATE TABLE public.customer_push_devices (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid);
    CREATE TABLE public.customer_push_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid);
    CREATE TABLE public.customer_fit_passports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      brand_id uuid, customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
      measurements jsonb, fit_preference text, preferred_length_unit text, tailoring_notes text,
      consent_to_store boolean, verified_at timestamptz, updated_at timestamptz, UNIQUE (brand_id, customer_id));
    CREATE TABLE public.customer_fit_passport_history (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      passport_id uuid NOT NULL REFERENCES public.customer_fit_passports(id) ON DELETE CASCADE,
      customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE, snapshot jsonb);
    CREATE TABLE public.loyalty_referral_codes (brand_id uuid, customer_id uuid, code text,
      PRIMARY KEY (brand_id, customer_id));
    CREATE TABLE public.loyalty_referrals (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid,
      referrer_customer_id uuid, referred_customer_id uuid, UNIQUE (brand_id, referred_customer_id));
    CREATE TABLE public.pending_benefit_receipts (id uuid PRIMARY KEY, brand_id uuid);
    CREATE TABLE public.idempotency_claims (id uuid PRIMARY KEY, brand_id uuid);
    CREATE TABLE public.activity_logs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid,
      brand_id uuid, action text, message_en text, message_ar text, metadata jsonb);
    CREATE OR REPLACE FUNCTION public.can_access_brand(uuid) RETURNS boolean LANGUAGE sql
      AS $$ SELECT current_setting('test.staff', true) IS DISTINCT FROM 'no' $$;
    CREATE OR REPLACE FUNCTION public.has_permission(text) RETURNS boolean LANGUAGE sql
      AS $$ SELECT current_setting('test.staff', true) IS DISTINCT FROM 'no' $$;

    -- Kept as they were typed before the migration.
    INSERT INTO public.customers (id, brand_id, name, phone, opted_out_at) VALUES
      ('${id("1")}', '${BRAND}', 'Old local', '39955508', NULL),
      ('${id("2")}', '${BRAND}', 'Old stopped', '+973 3300 0000', now());
    INSERT INTO public.orders (id, brand_id, customer_id, status, payment_status) VALUES
      ('${id("a1")}', '${BRAND}', '${id("1")}', 'confirmed', 'unpaid'),
      ('${id("a2")}', '${BRAND}', '${id("2")}', 'confirmed', 'unpaid');
    INSERT INTO public.abandoned_carts (brand_id, guest_phone, marketing_consent, recovered_order_id) VALUES
      ('${BRAND}', '3995 5508', true, '${id("a1")}'), ('${BRAND}', '33000000', true, '${id("a2")}');
  `);
  await db.exec(migration);
  await db.exec(
    `UPDATE public.business_settings SET store_country = 'KW' WHERE brand_id = '${KUWAIT}'`,
  );
});

describe("a phone's one form", () => {
  const TYPED = [
    "39955508",
    "3995 5508",
    "+973 3995 5508",
    "0097339955508",
    "97339955508",
    "039955508",
    "٣٩٩٥٥٥٠٨",
    "+٩٧٣ ٣٩٩٥٥٥٠٨",
    "0512345678",
    "512345678",
    "966512345678",
    "+966 0512345678",
    "00966 512345678",
    "501234567",
    "+971501234567",
    "+1 (415) 555-0100",
    "+44 07700 900123",
    "+39 0612345678",
    "12",
    "",
    "   ",
    "abc",
    "+",
    "999",
    "123456789012345",
    "5551234567",
  ];
  it("is the same in the database and in the app, for every home country", async () => {
    for (const home of ["BH", "SA", "AE", "KW", "EG", "US", "DE", "ZZ"]) {
      for (const typed of TYPED) {
        expect(
          (await value("SELECT public.canonical_phone($1, $2)", [typed, home])) ?? "",
          `${typed} in ${home}`,
        ).toBe(phoneDigits(typed, home));
      }
    }
  });

  it("is one number however a Bahraini types it, and keeps another country's code", () => {
    const spellings = TYPED.slice(0, 8).map((typed) => phoneDigits(typed));
    expect(new Set(spellings)).toEqual(new Set(["97339955508"]));
    expect(phoneDigits("0512345678")).toBe("966512345678");
    expect(phoneDigits("99887766", "KW")).toBe("96599887766");
  });

  it("was put on the customers and carts already kept", async () => {
    expect(await value("SELECT phone FROM customers WHERE id = $1", [id("1")])).toBe("97339955508");
    expect(await value("SELECT phone FROM customers WHERE id = $1", [id("2")])).toBe("97333000000");
    const carts = await db.query<{ guest_phone: string }>(
      "SELECT guest_phone FROM abandoned_carts ORDER BY 1",
    );
    expect(carts.rows.map((c) => c.guest_phone)).toEqual(["97333000000", "97339955508"]);
  });

  it("takes the store's own country for a number typed with no code", async () => {
    await db.query(
      "INSERT INTO customers (id, brand_id, name, phone) VALUES ($1, $2, 'K', '9988 7766')",
      [id("3"), KUWAIT],
    );
    expect(await value("SELECT phone FROM customers WHERE id = $1", [id("3")])).toBe("96599887766");
  });
});

describe("a shopper's yes to offers", () => {
  it("that was given on a cart that became an order is on the customer, unless they stopped", async () => {
    const consent = (n: string) =>
      value("SELECT marketing_consent FROM customers WHERE id = $1", [id(n)]);
    expect(await consent("1")).toBe(true);
    expect(await consent("2")).toBe(false);
  });

  it("is kept from a storefront order, only when it is a yes", async () => {
    await db.exec(`
      INSERT INTO customers (id, brand_id, name, opted_out_at) VALUES ('${id("4")}', '${BRAND}', 'New', now());
      INSERT INTO orders (id, brand_id, customer_id, status, payment_status, channel) VALUES
        ('${id("a4")}', '${BRAND}', '${id("4")}', 'pending', 'unpaid', 'storefront')`);
    const read = () =>
      one("SELECT marketing_consent AS yes, opted_out_at AS stopped FROM customers WHERE id = $1", [
        id("4"),
      ]);
    for (const answer of [null, "", "false"]) {
      await db.query("SELECT record_order_marketing_consent($1, $2)", [id("a4"), answer]);
      expect((await read()).yes).toBe(false);
    }
    await db.query("SELECT record_order_marketing_consent($1, 'true')", [id("a4")]);
    expect(await read()).toEqual({ yes: true, stopped: null });
  });
});

describe("two records of one customer", () => {
  const KEEP = id("11");
  const GONE = id("12");
  beforeAll(async () => {
    await db.exec(`
      INSERT INTO customers (id, brand_id, name, phone, email, marketing_consent, notes) VALUES
        ('${KEEP}', '${BRAND}', 'Sara', '36000001', NULL, false, 'VIP');
      INSERT INTO customers (id, brand_id, name, phone, email, auth_user_id, marketing_consent, notes, region, block, created_at) VALUES
        ('${GONE}', '${BRAND}', 'Sara A', '36000001', 'sara@example.com', '${ACCOUNT}', true, 'Size 56', 'Sitra', '601', '2025-01-01');
      INSERT INTO customer_addresses (id, customer_id, region, block, is_default) VALUES
        ('${id("d1")}', '${KEEP}', 'Sitra', '601', true), ('${id("d2")}', '${GONE}', 'Sitra', '601', true),
        ('${id("d3")}', '${GONE}', 'Riffa', '905', false);
      -- An old order from before the programme earned: a merge gives it nothing.
      INSERT INTO orders (id, brand_id, customer_id, status, payment_status, total, shipping_address_id) VALUES
        ('${id("a5")}', '${BRAND}', '${GONE}', 'pending', 'unpaid', 50, '${id("d2")}');
      ALTER TABLE orders DISABLE TRIGGER USER;
      UPDATE orders SET status = 'completed', payment_status = 'paid' WHERE id = '${id("a5")}';
      ALTER TABLE orders ENABLE TRIGGER USER;
      INSERT INTO loyalty_accounts (id, brand_id, customer_id, active_points, pending_points, lifetime_points, current_tier_key) VALUES
        ('${id("e1")}', '${BRAND}', '${KEEP}', 10, 0, 10, 'bronze'), ('${id("e2")}', '${BRAND}', '${GONE}', 30, 5, 40, 'bronze');
      INSERT INTO loyalty_ledger (brand_id, customer_id, account_id, event_type, points, points_status, idempotency_key, balance_after)
        VALUES ('${BRAND}', '${GONE}', '${id("e2")}', 'earn_order', 30, 'active', 'x1', 30);
      INSERT INTO customer_fit_passports (id, brand_id, customer_id, measurements, updated_at) VALUES
        ('${id("f1")}', '${BRAND}', '${KEEP}', '{"length": 54}', '2026-01-01'), ('${id("f2")}', '${BRAND}', '${GONE}', '{"length": 56}', '2026-06-01');
      INSERT INTO customer_fit_passport_history (passport_id, customer_id, snapshot) VALUES
        ('${id("f1")}', '${KEEP}', '{}'), ('${id("f2")}', '${GONE}', '{}');
      INSERT INTO store_credits (customer_id, amount) VALUES ('${GONE}', 7);
      INSERT INTO loyalty_referral_codes VALUES ('${BRAND}', '${GONE}', 'SARA1');
      INSERT INTO loyalty_referrals (brand_id, referrer_customer_id, referred_customer_id) VALUES ('${BRAND}', '${GONE}', '${KEEP}');
    `);
  });

  it("are merged only by staff who manage customers of the store", async () => {
    await db.exec("SET test.staff = 'no'");
    await expect(db.query("SELECT merge_customers($1, $2)", [KEEP, GONE])).rejects.toThrow(
      "NOT_ALLOWED",
    );
    await db.exec("SET test.staff = 'yes'");
    await expect(db.query("SELECT merge_customers($1, $1)", [KEEP])).rejects.toThrow(
      "MERGE_NEEDS_TWO",
    );
    await expect(db.query("SELECT merge_customers($1, $2)", [KEEP, id("3")])).rejects.toThrow(
      "CUSTOMER_NOT_FOUND",
    );
    const rights =
      await one(`SELECT has_function_privilege('anon', 'merge_customers(uuid, uuid)', 'EXECUTE') AS anon,
      has_function_privilege('authenticated', 'record_order_marketing_consent(uuid, text)', 'EXECUTE') AS consent`);
    expect(rights).toEqual({ anon: false, consent: false });
  });

  it("become one with everything each held", async () => {
    await db.exec(`SET test.uid = '${STAFF}'`);
    const result = (await value("SELECT merge_customers($1, $2)", [KEEP, GONE])) as {
      orders_moved: number;
    };
    expect(result.orders_moved).toBe(1);
    expect(await value("SELECT count(*)::int FROM customers WHERE id = $1", [GONE])).toBe(0);
    const kept = await one("SELECT * FROM customers WHERE id = $1", [KEEP]);
    expect(kept).toMatchObject({
      name: "Sara",
      phone: "97336000001",
      email: "sara@example.com",
      auth_user_id: ACCOUNT,
      marketing_consent: true,
      notes: "VIP\nSize 56",
      region: "Sitra",
      block: "601",
    });
    // The same address once, the order pointing at it, and the other one kept too.
    expect(
      await value("SELECT count(*)::int FROM customer_addresses WHERE customer_id = $1", [KEEP]),
    ).toBe(2);
    expect(
      await one("SELECT customer_id, shipping_address_id FROM orders WHERE id = $1", [id("a5")]),
    ).toEqual({
      customer_id: KEEP,
      shipping_address_id: id("d1"),
    });
    // The points of both, and none for an old order that only changed hands.
    expect(
      await one(
        "SELECT active_points a, pending_points p, lifetime_points l FROM loyalty_accounts WHERE customer_id = $1",
        [KEEP],
      ),
    ).toEqual({ a: 40, p: 5, l: 50 });
    expect(
      await value("SELECT count(*)::int FROM loyalty_ledger WHERE customer_id = $1", [KEEP]),
    ).toBe(1);
    // The newer measurements, with both histories.
    expect(
      await value("SELECT measurements FROM customer_fit_passports WHERE customer_id = $1", [KEEP]),
    ).toEqual({ length: 56 });
    expect(
      await value(
        "SELECT count(*)::int FROM customer_fit_passport_history WHERE customer_id = $1",
        [KEEP],
      ),
    ).toBe(2);
    expect(
      await value("SELECT amount::int FROM store_credits WHERE customer_id = $1", [KEEP]),
    ).toBe(7);
    expect(
      await value("SELECT code FROM loyalty_referral_codes WHERE customer_id = $1", [KEEP]),
    ).toBe("SARA1");
    expect(await value("SELECT count(*)::int FROM loyalty_referrals")).toBe(0);
    expect(
      await value(
        "SELECT metadata ->> 'removed' FROM activity_logs WHERE action = 'customers_merged'",
      ),
    ).toBe(GONE);
  });

  it("are left alone when each has an account of its own", async () => {
    await db.exec(`INSERT INTO customers (id, brand_id, name, auth_user_id) VALUES
      ('${id("13")}', '${BRAND}', 'Other', '${id("ad")}')`);
    await expect(db.query("SELECT merge_customers($1, $2)", [KEEP, id("13")])).rejects.toThrow(
      "BOTH_HAVE_ACCOUNTS",
    );
  });

  it("never writes to someone who asked to stop", async () => {
    await db.exec(
      `INSERT INTO customers (id, brand_id, name, opted_out_at) VALUES ('${id("14")}', '${BRAND}', 'Stopped', now())`,
    );
    await db.query("SELECT merge_customers($1, $2)", [KEEP, id("14")]);
    expect(
      await one(
        "SELECT marketing_consent AS yes, opted_out_at IS NOT NULL AS stopped FROM customers WHERE id = $1",
        [KEEP],
      ),
    ).toEqual({ yes: false, stopped: true });
  });
});

describe("the store's own country", () => {
  it("is what counts as local for the delivery fee and the offers", async () => {
    const fee = (brand: string, country: string) =>
      value("SELECT storefront_delivery_fee($1, NULL, $2, 1)::int", [brand, country]);
    expect(await fee(BRAND, "BH")).toBe(2);
    expect(await fee(BRAND, "SA")).toBe(5);
    expect(await fee(KUWAIT, "KW")).toBe(2);
    expect(await fee(KUWAIT, "BH")).toBe(5);
    const country = (brand: string, code: string | null) =>
      value("SELECT offer_country($1, $2)", [brand, code]);
    expect(await country(BRAND, "bh")).toBeNull();
    expect(await country(BRAND, null)).toBeNull();
    expect(await country(BRAND, "SA")).toBe("SA");
    expect(await country(KUWAIT, "KW")).toBeNull();
    expect(await country(KUWAIT, "BH")).toBe("ABROAD");
  });

  it("is a real country code", async () => {
    await expect(
      db.query("UPDATE business_settings SET store_country = 'Bahrain'"),
    ).rejects.toThrow();
  });
});

describe("the order builder", () => {
  it("is the live one with the phone, the offers' country and the shopper's yes", () => {
    const live = squash(builderOf(giftBuilder) || builderOf(previousBuilder));
    const now = squash(builderOf(migration));
    expect(live).not.toBe("");
    const without = now
      .replace(
        /-- ADDED \(20270109100000\): the phone in its one form.*?store_home_country\(v_brand_id\)\)\); /,
        "",
      )
      .replace(
        /-- CHANGED \(20270109100000\): an offer's "local" is the store's own country\. public\.offer_country\(v_brand_id, p_customer ->> 'country_code'\)/,
        "NULLIF(upper(btrim(COALESCE(p_customer ->> 'country_code', ''))), '')",
      )
      .replace(/-- ADDED \(20270109100000\): the shopper ticked.*?'marketing_consent'\); /, "");
    expect(without).toBe(live);
  });
});
