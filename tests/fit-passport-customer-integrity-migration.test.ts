import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import initial from "../supabase/migrations/20260903180000_pura_fit_passports.sql?raw";
import access from "../supabase/migrations/20260903220000_storefront_fit_passport_access.sql?raw";
import integrity from "../supabase/migrations/20270117100000_fit_passport_customer_integrity.sql?raw";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [brand, otherBrand, customer, otherCustomer, shopper, otherShopper, staff] = [
  1, 2, 3, 4, 5, 6, 7,
].map(uuid);
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.actor',true),'')::uuid $$;
    CREATE FUNCTION public.can_access_brand(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT auth.uid() = '${staff}'::uuid AND $1 = '${brand}'::uuid $$;
    CREATE TABLE brands(id uuid PRIMARY KEY);
    CREATE TABLE customers(id uuid PRIMARY KEY, brand_id uuid, auth_user_id uuid);
    INSERT INTO auth.users VALUES ('${shopper}'),('${otherShopper}'),('${staff}');
    INSERT INTO brands VALUES ('${brand}'),('${otherBrand}');
    INSERT INTO customers VALUES ('${customer}','${brand}','${shopper}'),('${otherCustomer}','${otherBrand}','${otherShopper}');
    GRANT USAGE ON SCHEMA public,auth TO authenticated;
    GRANT SELECT ON customers TO authenticated;`);
  await db.exec(initial);
  await db.exec(access);
  await db.exec(integrity);
  await db.exec(
    `GRANT SELECT, INSERT, UPDATE ON customer_fit_passports TO authenticated; SET ROLE authenticated; SET app.actor = '${shopper}';`,
  );
});
afterAll(async () => db?.close());

describe("Fit Passport actual PostgreSQL permissions and writes", () => {
  it("inserts and upserts using the customer record, not the auth user's ID", async () => {
    await db.query(
      `INSERT INTO customer_fit_passports(brand_id, customer_id, measurements, consent_to_store, verified_at, version)
      VALUES ($1,$2,'{"abaya":{"length":54}}',true,now(),99)
      ON CONFLICT(brand_id,customer_id) DO UPDATE SET measurements=excluded.measurements`,
      [brand, customer],
    );
    expect(
      (
        await db.query(
          `SELECT customer_id, measurements, verified_at, version FROM customer_fit_passports`,
        )
      ).rows,
    ).toEqual([
      {
        customer_id: customer,
        measurements: { abaya: { length: 54 } },
        verified_at: null,
        version: 1,
      },
    ]);
    await db.query(
      `INSERT INTO customer_fit_passports(brand_id,customer_id,measurements) VALUES ($1,$2,'{"abaya":{"length":55}}') ON CONFLICT(brand_id,customer_id) DO UPDATE SET measurements=excluded.measurements`,
      [brand, customer],
    );
    expect((await db.query(`SELECT version FROM customer_fit_passports`)).rows).toEqual([
      { version: 2 },
    ]);
    await expect(
      db.query(`INSERT INTO customer_fit_passports(brand_id,customer_id) VALUES ($1,$2)`, [
        otherBrand,
        customer,
      ]),
    ).rejects.toThrow(/row-level security/);
    await expect(
      db.query(`INSERT INTO customer_fit_passports(brand_id,customer_id) VALUES ($1,$2)`, [
        otherBrand,
        otherCustomer,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
  it("allows staff verification but prevents a shopper from forging or retaining it after editing", async () => {
    await db.exec(
      `SET app.actor = '${staff}'; UPDATE customer_fit_passports SET verified_at=now();`,
    );
    expect(
      (await db.query(`SELECT verified_at,verified_by FROM customer_fit_passports`)).rows[0],
    ).toMatchObject({ verified_at: expect.any(Date), verified_by: staff });
    await db.exec(
      `SET app.actor = '${shopper}'; UPDATE customer_fit_passports SET verified_by='${shopper}',version=99;`,
    );
    expect(
      (await db.query(`SELECT verified_by,version FROM customer_fit_passports`)).rows[0],
    ).toEqual({ verified_by: staff, version: 3 });
    await db.exec(
      `UPDATE customer_fit_passports SET measurements='{"abaya":{"length":56}}',verified_at=now();`,
    );
    expect(
      (await db.query(`SELECT verified_at,verified_by,version FROM customer_fit_passports`))
        .rows[0],
    ).toEqual({ verified_at: null, verified_by: null, version: 4 });
    await db.exec(`SET app.actor = '${otherShopper}';`);
    expect((await db.query(`SELECT * FROM customer_fit_passports`)).rows).toEqual([]);
    expect(
      (await db.query(`UPDATE customer_fit_passports SET measurements='{}' RETURNING id`)).rows,
    ).toEqual([]);
  });
});
