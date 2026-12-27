import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it, vi } from "vitest";
import migration from "../supabase/migrations/20270111100000_checkout_payment_boundary.sql?raw";
import deploymentProbe from "../scripts/database/checkout-payment-boundary-probe.sql?raw";

vi.setConfig({ testTimeout: 60_000 });
const legacy = [...migration.matchAll(/REVOKE EXECUTE ON FUNCTION public\.(\w+)\(([^)]*)\)/g)].map(
  ([, name, args]) => name + "(" + args + ")",
);
const current =
  "place_storefront_order(text,jsonb,jsonb,text,text,text,uuid,text,text,text,uuid,numeric,text,text)";
const charge = "reconcile_verified_tap_order(uuid,uuid,text,text,numeric,text)";

describe("checkout and Tap database boundaries", () => {
  it("revokes legacy entry points and settles only the matching charge under the order lock", async () => {
    const db = new PGlite();
    try {
      await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
        CREATE TABLE orders (id uuid PRIMARY KEY, brand_id uuid, payment_gateway_reference text,
          payment_method text, payment_status text, status text, total numeric, currency text,
          gift_card_paid numeric, advance_paid numeric, advance_due numeric, created_at timestamptz DEFAULT now());
        CREATE TABLE bookings (order_id uuid, brand_id uuid, deposit_amount numeric);
        CREATE FUNCTION order_advance_due(uuid) RETURNS numeric LANGUAGE sql AS $$ SELECT advance_due FROM orders WHERE id = $1 $$;
        ${[...legacy, current].map((sig) => `CREATE FUNCTION public.${sig} RETURNS void LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN END $$;`).join("\n")}
      `);
      await db.exec(migration);
      await db.exec(`
        CREATE SCHEMA supabase_migrations;
        CREATE TABLE supabase_migrations.schema_migrations (version text PRIMARY KEY);
        INSERT INTO supabase_migrations.schema_migrations VALUES ('20270111100000');
      `);
      expect((await db.query(deploymentProbe)).rows[0]).toEqual({
        migration_applied: true,
        terminal_failure_column_present: true,
        private_functions_present: true,
        private_functions_blocked_for_browsers: true,
        payment_functions_available_to_server: true,
        current_checkout_available_to_browsers: true,
      });
      await db.exec(`GRANT EXECUTE ON FUNCTION public.${legacy[0]} TO anon`);
      expect((await db.query(deploymentProbe)).rows[0]).toMatchObject({
        private_functions_blocked_for_browsers: false,
      });
      await db.exec(`REVOKE EXECUTE ON FUNCTION public.${legacy[0]} FROM anon`);
      for (const role of ["anon", "authenticated"]) {
        for (const sig of [...legacy, charge]) {
          expect(
            (
              await db.query<{ ok: boolean }>(
                "SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok",
                [role, sig],
              )
            ).rows[0].ok,
          ).toBe(false);
        }
        expect(
          (
            await db.query<{ ok: boolean }>(
              "SELECT has_function_privilege($1, $2, 'EXECUTE') AS ok",
              [role, current],
            )
          ).rows[0].ok,
        ).toBe(true);
      }
      const id = "00000000-0000-4000-8000-000000000001";
      const brand = "00000000-0000-4000-8000-000000000002";
      await db.query(
        "INSERT INTO orders (id,brand_id,payment_gateway_reference,payment_method,payment_status,status,total,currency,gift_card_paid,advance_paid,advance_due) VALUES ($1,$2,'ch','card','partially_paid','pending_payment',100,'BHD',5,5,30)",
        [id, brand],
      );
      const verify = async (
        amount: number | null,
        status = "CAPTURED",
        reference = "ch",
        currency = "BHD",
      ) =>
        (
          await db.query<{ ok: boolean }>(
            "SELECT reconcile_verified_tap_order($1,$2,$3,$4,$5,$6) AS ok",
            [id, brand, reference, status, amount, currency],
          )
        ).rows[0].ok;
      expect(await verify(100)).toBe(false);
      expect(await verify(null)).toBe(false);
      expect(await verify(25, "CAPTURED", "wrong")).toBe(false);
      expect(await verify(25, "CAPTURED", "ch", "USD")).toBe(false);
      expect(await verify(25, "FAILED")).toBe(true);
      expect(await verify(25, "FAILED")).toBe(false);
      expect(
        (
          await db.query(
            "SELECT list_tap_reconciliation_candidates(now() + interval '1 hour', 50) AS candidates",
          )
        ).rows[0],
      ).toEqual({ candidates: [] });
      expect(await verify(25)).toBe(true);
      expect(await verify(25)).toBe(false);
      expect(await verify(25, "FAILED")).toBe(false);
      expect(
        (await db.query("SELECT payment_status,status,advance_paid::float AS paid FROM orders"))
          .rows[0],
      ).toEqual({ payment_status: "partially_paid", status: "confirmed", paid: 30 });
      await db.exec(
        "UPDATE orders SET status='cancelled',payment_status='unpaid',gift_card_paid=0,advance_paid=0,advance_due=NULL",
      );
      expect(await verify(100)).toBe(false);
      await db.exec("UPDATE orders SET status='shipped'");
      expect(await verify(100)).toBe(true);
      expect((await db.query("SELECT status,payment_status FROM orders")).rows[0]).toEqual({
        status: "shipped",
        payment_status: "paid",
      });
    } finally {
      await db.close();
    }
  });
});
