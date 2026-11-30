import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import migration from "../supabase/migrations/20270101100000_partner_numbered_codes.sql?raw";
import dashMigration from "../supabase/migrations/20270102100000_partner_code_dash.sql?raw";

// A partner shop's own numbering (migration 20270101100000, the owner's request of 2026-11-29):
// RA Boutique's system asks every piece as PL00156, three digits for the model and two for the
// size. Run in a real Postgres (PGlite) with RA's own pieces of that day.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const BRAND = "00000000-0000-4000-8000-0000000000b1";

let db: PGlite;
let ra: string;
let lulwa: string;

const SCHEMA = `
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
  CREATE TABLE public.products (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL,
    name text, name_ar text, name_en text);
  CREATE TABLE public.product_variants (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid REFERENCES public.products(id), brand_id uuid, size text, color text, sku text);
  CREATE TABLE public.incubators (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL,
    name text);
  CREATE TABLE public.incubator_inventory (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), brand_id uuid NOT NULL,
    incubator_id uuid NOT NULL REFERENCES public.incubators(id) ON DELETE CASCADE,
    variant_id uuid NOT NULL REFERENCES public.product_variants(id), external_code text,
    quantity integer NOT NULL DEFAULT 0, UNIQUE (incubator_id, variant_id));
`;

// RA Boutique's 22 pieces on 2026-11-29: Arabic name, size, colour, our code.
const RA_PIECES: Array<[string, string, string | null, string]> = [
  ["عباية | أثر", "53", null, "4046"],
  ["عباية | أثر", "54", null, "4047"],
  ["عباية | أثر", "55", null, "4044"],
  ["عباية | أثر", "56", null, "4045"],
  ["عباية | بليزر 2", "56", null, "4036"],
  ["عباية | نص بشت", "55", "Burgundy", "4032"],
  ["عباية | نص بشت", "56", "Blue", "4033"],
  ["عباية | مَرجان", "56", null, "4035"],
  ["عباية | نَسَق", "55", null, "4040"],
  ["عباية | نَسَق", "56", null, "4041"],
  ["عباية | بنفسج", "56", null, "4031"],
  ["عباية | سَبيكة", "52", null, "4003"],
  ["عباية | سَبيكة", "54", null, "4004"],
  ["عباية | ربطة", "52", null, "4039"],
  ["عباية | ربطة", "56", null, "4038"],
  ["عباية | لونين", "56", null, "4034"],
  ["عباية | وتر", "54", null, "4043"],
  ["عباية | ياقوت", "54", "بنفسجي", "4022"],
  ["عباية | ياقوت", "55", "اسود", "4019"],
  ["فستان - جديد", "56", null, "4027"],
  ["فستان | طَيف", "53", "بني", "4016"],
  ["فستان | طَيف", "54", "بني", "4017"],
];

const products = new Map<string, string>();
const variants = new Map<string, string>(); // our code -> variant id

async function product(name: string) {
  if (!products.has(name)) {
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO public.products (brand_id, name, name_ar) VALUES ($1, $2, $2) RETURNING id`,
      [BRAND, name],
    );
    products.set(name, rows[0].id);
  }
  return products.get(name)!;
}

async function variant(name: string, size: string | null, color: string | null, sku: string) {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO public.product_variants (product_id, brand_id, size, color, sku)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [await product(name), BRAND, size, color, sku],
  );
  variants.set(sku, rows[0].id);
  return rows[0].id;
}

/** A piece reaching a partner as the send and the move write it: an upsert with a code sent. */
async function send(incubator: string, sku: string, code: string | null) {
  await db.query(
    `INSERT INTO public.incubator_inventory (brand_id, incubator_id, variant_id, external_code, quantity)
     VALUES ($1, $2, $3, $4, 1)
     ON CONFLICT (incubator_id, variant_id) DO UPDATE SET
       quantity = incubator_inventory.quantity + EXCLUDED.quantity,
       external_code = COALESCE(EXCLUDED.external_code, incubator_inventory.external_code)`,
    [BRAND, incubator, variants.get(sku), code],
  );
}

async function codeOf(incubator: string, sku: string) {
  const { rows } = await db.query<{ external_code: string | null }>(
    `SELECT external_code FROM public.incubator_inventory WHERE incubator_id = $1 AND variant_id = $2`,
    [incubator, variants.get(sku)],
  );
  return rows[0]?.external_code ?? null;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SCHEMA);
  await db.exec(migration);
  const made = await db.query<{ id: string; name: string }>(
    `INSERT INTO public.incubators (brand_id, name) VALUES ($1, 'RA Boutique'), ($1, 'Dar Lulwa')
     RETURNING id, name`,
    [BRAND],
  );
  ra = made.rows.find((r) => r.name === "RA Boutique")!.id;
  lulwa = made.rows.find((r) => r.name === "Dar Lulwa")!.id;
  for (const [name, size, color, sku] of RA_PIECES) {
    await variant(name, size, color, sku);
    await send(ra, sku, sku); // as today: the partner's code is our code
  }
});

describe("a partner that keeps the codes it is given", () => {
  it("keeps our code until a prefix is set", async () => {
    expect(await codeOf(ra, "4046")).toBe("4046");
  });
});

describe("setting RA Boutique's prefix", () => {
  beforeAll(async () => {
    await db.query(`UPDATE public.incubators SET code_prefix = 'PL' WHERE id = $1`, [ra]);
  });

  it("numbers every model by its name, diacritics aside, each colour its own number", async () => {
    const { rows } = await db.query<{ serial: number; name: string; color_key: string }>(
      `SELECT m.serial, p.name, m.color_key FROM public.incubator_code_models m
       JOIN public.products p ON p.id = m.product_id WHERE m.incubator_id = $1 ORDER BY m.serial`,
      [ra],
    );
    // 13 products, two of them in two colours: 15 models.
    expect(rows).toHaveLength(15);
    expect(rows.map((r) => r.serial)).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(rows[0].name).toBe("عباية | أثر");
    // مَرجان sorts as مرجان, between لونين and نسق.
    const order = rows.map((r) => r.name);
    expect(order.indexOf("عباية | مَرجان")).toBe(order.indexOf("عباية | لونين") + 1);
    expect(order.indexOf("عباية | نَسَق")).toBe(order.indexOf("عباية | مَرجان") + 1);
    expect(order.slice(-2)).toEqual(["فستان - جديد", "فستان | طَيف"]);
    expect(rows.filter((r) => r.name === "عباية | ياقوت").map((r) => r.color_key)).toEqual([
      "اسود",
      "بنفسجي",
    ]);
  });

  it("recodes every piece the partner holds as prefix, model and size", async () => {
    expect(await codeOf(ra, "4046")).toBe("PL00153");
    expect(await codeOf(ra, "4045")).toBe("PL00156");
    const { rows } = await db.query<{ external_code: string }>(
      `SELECT external_code FROM public.incubator_inventory WHERE incubator_id = $1`,
      [ra],
    );
    expect(rows).toHaveLength(22);
    expect(rows.every((r) => /^PL\d{3}\d{2}$/.test(r.external_code))).toBe(true);
    expect(new Set(rows.map((r) => r.external_code)).size).toBe(22);
    // The two colours of Yaqoot have two numbers.
    const black = await codeOf(ra, "4019");
    const purple = await codeOf(ra, "4022");
    expect(black!.slice(2, 5)).not.toBe(purple!.slice(2, 5));
  });

  it("keeps our own code on the size", async () => {
    const { rows } = await db.query<{ sku: string }>(
      `SELECT sku FROM public.product_variants WHERE id = $1`,
      [variants.get("4045")],
    );
    expect(rows[0].sku).toBe("4045");
  });

  it("codes a new size of a model it has with the model's number, whatever a screen sends", async () => {
    await variant("عباية | أثر", "52", null, "4048");
    await send(ra, "4048", "4048");
    expect(await codeOf(ra, "4048")).toBe("PL00152");
  });

  it("gives a new model the next number", async () => {
    await variant("عباية | غُصن", "54", null, "4060");
    await send(ra, "4060", null);
    expect(await codeOf(ra, "4060")).toBe("PL01654");
  });

  it("keeps a model's number when its piece leaves and comes back", async () => {
    await db.query(
      `DELETE FROM public.incubator_inventory WHERE incubator_id = $1 AND variant_id = $2`,
      [ra, variants.get("4060")],
    );
    await send(ra, "4060", "anything");
    expect(await codeOf(ra, "4060")).toBe("PL01654");
  });

  it("refuses a size it cannot write in two digits", async () => {
    await variant("عباية | غُصن", "Tall 140", null, "4061");
    await expect(send(ra, "4061", null)).rejects.toThrow(/PARTNER_CODE_SIZE/);
  });

  it("leaves every other partner as it was", async () => {
    await send(lulwa, "4046", "LULWA-1");
    expect(await codeOf(lulwa, "4046")).toBe("LULWA-1");
  });

  it("accepts only letters and digits as a prefix", async () => {
    await expect(
      db.query(`UPDATE public.incubators SET code_prefix = 'pl-1' WHERE id = $1`, [lulwa]),
    ).rejects.toThrow(/incubators_code_prefix_shape/);
  });
});

describe("a size in two digits", () => {
  it("writes numbers, letter sizes and no size", async () => {
    const size = async (value: string | null) =>
      (await db.query<{ c: string | null }>(`SELECT public.incubator_code_size($1) AS c`, [value]))
        .rows[0].c;
    expect(await size("56")).toBe("56");
    expect(await size("8")).toBe("08");
    expect(await size(null)).toBe("00");
    expect(await size("قياسي")).toBe("00");
    expect(await size(" m ")).toBe("03");
    expect(await size("XXL")).toBe("06");
    expect(await size("140")).toBeNull();
  });
});

// RA Boutique's word of 2026-11-30 (migration 20270102100000): its system asks a piece as
// PL001-56, with a dash before the size. Applied over the pieces coded above.
describe("a dash before the size", () => {
  let before: Map<string, string>;
  beforeAll(async () => {
    const { rows } = await db.query<{ variant_id: string; external_code: string }>(
      `SELECT variant_id, external_code FROM public.incubator_inventory WHERE incubator_id = $1`,
      [ra],
    );
    before = new Map(rows.map((r) => [r.variant_id, r.external_code]));
    await db.exec(dashMigration);
  });

  it("writes every piece a numbering partner holds again, with its model and size kept", async () => {
    expect(await codeOf(ra, "4046")).toBe("PL001-53");
    expect(await codeOf(ra, "4045")).toBe("PL001-56");
    expect(await codeOf(ra, "4060")).toBe("PL016-54");
    const { rows } = await db.query<{ variant_id: string; external_code: string }>(
      `SELECT variant_id, external_code FROM public.incubator_inventory WHERE incubator_id = $1`,
      [ra],
    );
    expect(rows).toHaveLength(before.size);
    for (const row of rows) {
      expect(row.external_code).toMatch(/^PL\d{3}-\d{2}$/);
      const old = before.get(row.variant_id)!;
      expect(row.external_code).toBe(`${old.slice(0, 5)}-${old.slice(5)}`);
    }
  });

  it("codes a piece that arrives after it in the new shape, whatever a screen sends", async () => {
    await variant("عباية | أثر", "57", null, "4049");
    await send(ra, "4049", "PL00157");
    expect(await codeOf(ra, "4049")).toBe("PL001-57");
  });

  it("leaves a partner that keeps its own codes as it was", async () => {
    expect(await codeOf(lulwa, "4046")).toBe("LULWA-1");
  });

  it("stays the server's alone", async () => {
    const { rows } = await db.query<{ ok: boolean }>(
      `SELECT has_function_privilege('authenticated', 'public.incubator_piece_code(uuid, uuid)', 'EXECUTE') AS ok`,
    );
    expect(rows[0].ok).toBe(false);
  });
});
