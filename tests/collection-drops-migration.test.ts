import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import stockSync from "../supabase/migrations/20261010100000_made_to_order_is_not_auto_hidden.sql?raw";
import migration from "../supabase/migrations/20270116100000_collection_drops.sql?raw";
import { dropCountdown } from "../src/features/collection-drops/lib/drops";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const p = "00000000-0000-4000-8000-000000000011";
const other = "00000000-0000-4000-8000-000000000012";
const p2 = "00000000-0000-4000-8000-000000000013";
const live = "00000000-0000-4000-8000-000000000014";
let db: PGlite;
let id: string;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
  CREATE SCHEMA auth;
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.actor',true),'')::uuid $$;
  CREATE FUNCTION public.can_access_brand(uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT $1 = nullif(current_setting('app.brand',true),'')::uuid $$;
  CREATE FUNCTION public.has_permission(text) RETURNS boolean LANGUAGE sql AS $$ SELECT CASE WHEN $1 = 'manage_inventory' THEN current_setting('app.inventory',true) = 'yes' WHEN $1 = 'manage_customers' THEN current_setting('app.customers',true) = 'yes' ELSE false END $$;
  CREATE TABLE brands(id uuid PRIMARY KEY,slug text,is_active boolean);
  CREATE TABLE products(id uuid PRIMARY KEY,brand_id uuid,is_active boolean,archived_at timestamptz,item_kind text,is_package boolean,image_url text,name text,name_ar text,name_en text,is_made_to_order boolean,auto_deactivated_out_of_stock boolean NOT NULL DEFAULT false);
  CREATE TABLE product_variants(product_id uuid,stock_main numeric,stock_incubator numeric);
  CREATE TABLE orders(id uuid PRIMARY KEY,brand_id uuid,created_at timestamptz,status text);
  CREATE TABLE order_items(order_id uuid,brand_id uuid,product_id uuid,created_at timestamptz);
  INSERT INTO brands VALUES ('${a}','pura',true), ('${b}','other',true);
  INSERT INTO products(id,brand_id,is_active,archived_at,item_kind,is_package,image_url,name,name_ar,name_en) VALUES ('${p}','${a}',false,null,'product',false,'https://example.com/photo.jpg','one',null,'One'), ('${other}','${b}',false,null,'product',false,null,'other',null,null), ('${p2}','${a}',false,null,'product',false,null,'two',null,null), ('${live}','${a}',true,null,'product',false,null,'active',null,null);
  SET app.actor = '${a}'; SET app.brand = '${a}'; SET app.inventory = 'yes'; SET app.customers = 'no';`);
  await db.exec(stockSync);
  await db.exec(`DROP TRIGGER IF EXISTS test_stock_sync ON product_variants;
    CREATE TRIGGER test_stock_sync AFTER INSERT OR UPDATE OR DELETE ON product_variants
      FOR EACH ROW EXECUTE FUNCTION sync_product_active_on_variant_stock();`);
  await db.exec(migration);
});
afterAll(async () => {
  await db?.close();
});
const schedule = async (brand: string, products: string[]) =>
  (
    await db.query<{ id: string }>(
      `SELECT schedule_collection_drop($1,'مجموعة','Collection',now()+interval '1 hour',$2::uuid[],null) AS id`,
      [brand, products],
    )
  ).rows[0].id;
const publicDrops = async (slug = "pura") =>
  (
    await db.query<{ data: Array<Record<string, unknown>> }>(
      `SELECT storefront_collection_drops($1) AS data`,
      [slug],
    )
  ).rows[0].data;
const adminDrops = async () =>
  (
    await db.query<{ data: Array<Record<string, unknown>> }>(
      `SELECT admin_collection_drops($1) AS data`,
      [a],
    )
  ).rows[0].data;
const active = async (product: string) =>
  (await db.query<{ is_active: boolean }>(`SELECT is_active FROM products WHERE id=$1`, [product]))
    .rows[0].is_active;
describe("collection drops on real PostgreSQL", () => {
  it("denies cross-brand, visible, duplicate and unauthorized products", async () => {
    await expect(schedule(b, [other])).rejects.toThrow("FORBIDDEN");
    await expect(schedule(a, [other])).rejects.toThrow("DROP_HIDDEN_PRODUCTS_ONLY");
    await expect(schedule(a, [live])).rejects.toThrow("DROP_HIDDEN_PRODUCTS_ONLY");
    await expect(schedule(a, [p, p])).rejects.toThrow("DROP_HIDDEN_PRODUCTS_ONLY");
    await db.exec("SET app.inventory = 'no'");
    await expect(schedule(a, [p])).rejects.toThrow("FORBIDDEN");
    await db.exec("SET app.inventory = 'yes'");
    id = await schedule(a, [p]);
    await expect(schedule(a, [p])).rejects.toThrow("DROP_ALREADY_SCHEDULED");
  });
  it("keeps the products secret and prevents manual early publication", async () => {
    expect(await publicDrops("other")).toEqual([]);
    expect(await publicDrops()).toMatchObject([{ id, products: [], published_at: null }]);
    expect(JSON.stringify(await publicDrops())).not.toContain(p);
    await expect(db.query("UPDATE products SET is_active=true WHERE id=$1", [p])).rejects.toThrow(
      "DROP_PRODUCT_SCHEDULED",
    );
    await db.exec("SELECT release_collection_drops()");
    expect(await active(p)).toBe(false);
    expect(
      (await db.query<{ ok: boolean }>("SELECT publish_due_collection_drop($1,$2) AS ok", [a, id]))
        .rows[0].ok,
    ).toBe(false);
  });
  it("deduplicates opt-ins, prevents cross-brand joins and restricts contact access", async () => {
    const join = async (slug: string) =>
      (
        await db.query<{ ok: boolean }>(
          "SELECT join_collection_drop($1,$2,'97339950016','ar') AS ok",
          [slug, id],
        )
      ).rows[0].ok;
    expect(await join("other")).toBe(false);
    expect(await join("pura")).toBe(true);
    expect(await join("pura")).toBe(true);
    expect(await adminDrops()).toMatchObject([{ waitlist_count: 1 }]);
    expect(JSON.stringify(await adminDrops())).not.toContain("97339950016");
    await expect(
      db.query("SELECT admin_collection_drop_contacts($1,$2,0)", [a, id]),
    ).rejects.toThrow("FORBIDDEN");
    await db.exec("SET app.customers='yes'");
    expect(
      (
        await db.query<{ data: unknown }>(
          "SELECT admin_collection_drop_contacts($1,$2,0) AS data",
          [a, id],
        )
      ).rows[0].data,
    ).toMatchObject([{ phone: "97339950016" }]);
    await expect(
      db.query("SELECT admin_collection_drop_contacts($1,$2,0)", [b, id]),
    ).rejects.toThrow("FORBIDDEN");
    expect(JSON.stringify(await publicDrops())).not.toContain("97339950016");
    const rights = await db.query<{ allowed: boolean }>(
      "SELECT has_function_privilege('anon','join_collection_drop(text,uuid,text,text)','execute') AS allowed",
    );
    expect(rights.rows[0].allowed).toBe(false);
  });
  it("launches due drops once, leaves cancelled products hidden and shows only active pieces", async () => {
    const cancelled = await schedule(a, [p2]);
    await db.query("SELECT cancel_collection_drop($1,$2)", [a, cancelled]);
    await db.exec("UPDATE collection_drops SET launch_at=now()-interval '1 minute'");
    expect(
      (await db.query<{ n: number }>("SELECT release_collection_drops() AS n")).rows[0].n,
    ).toBe(1);
    expect(
      (await db.query<{ n: number }>("SELECT release_collection_drops() AS n")).rows[0].n,
    ).toBe(0);
    expect(await active(p)).toBe(true);
    expect(await active(p2)).toBe(false);
    expect(await publicDrops()).toMatchObject([{ id, products: [{ id: p }] }]);
    await db.query("UPDATE products SET is_active=false WHERE id=$1", [p]);
    expect(await publicDrops()).toMatchObject([{ id, products: [] }]);
  });
  it("lets stock arrive for a sold-out product that waits for its launch", async () => {
    const soldOut = "00000000-0000-4000-8000-000000000015";
    await db.exec(`INSERT INTO products(id,brand_id,is_active,item_kind,is_package,name) VALUES ('${soldOut}','${a}',true,'product',false,'sold out');
      INSERT INTO product_variants VALUES ('${soldOut}',1,0);
      UPDATE product_variants SET stock_main=0 WHERE product_id='${soldOut}';`);
    expect(await active(soldOut)).toBe(false);
    const drop = await schedule(a, [soldOut]);
    await db.query("UPDATE product_variants SET stock_main=5 WHERE product_id=$1", [soldOut]);
    expect(await active(soldOut)).toBe(false);
    await db.query("UPDATE collection_drops SET launch_at=now()-interval '1 minute' WHERE id=$1", [
      drop,
    ]);
    await db.exec("SELECT release_collection_drops()");
    expect(await active(soldOut)).toBe(true);
  });
  it("never displays negative countdown or treats a client timer as publication", () => {
    expect(dropCountdown("2027-01-01T00:00:00Z", Date.parse("2026-12-31T22:58:59Z"))).toEqual({
      days: 0,
      hours: 1,
      minutes: 1,
      seconds: 1,
      due: false,
    });
    expect(dropCountdown("2027-01-01T00:00:00Z", Date.parse("2027-01-02T00:00:00Z"))).toEqual({
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      due: true,
    });
  });
});
