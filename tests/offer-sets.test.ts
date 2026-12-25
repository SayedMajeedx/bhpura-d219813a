import { beforeAll, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import byKind from "../supabase/migrations/20261208100000_offers_by_kind_of_piece.sql?raw";
import bundle from "../supabase/migrations/20270107100000_bundle_price_offers.sql?raw";
import withPercent from "../supabase/migrations/20270108100000_bundle_offer_with_percentages.sql?raw";
import {
  offerGap,
  pieceOnPage,
  piecesOfCart,
  type ChosenPieces,
  type SetProduct,
} from "../src/features/product-page/lib/offer-sets";
import { pageSet } from "../src/features/product-page/lib/page-set";
import type { StoreOffer } from "../src/lib/offers";

// Which pieces complete a live offer of several pieces, whatever its kind and numbers: the product
// page suggests them and the bag asks for them. What it says is run against the database's own
// rule (`store_offers_outcome`): adding what it asks for must bring the offer, and so save money.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const offer = (patch: Partial<StoreOffer>): StoreOffer => ({
  id: "o1",
  kind: "bundle_price",
  name_ar: "",
  name_en: "",
  ends_at: null,
  min_subtotal: null,
  min_items: null,
  product_ids: [],
  category_slugs: [],
  exclude_sale_items: false,
  discount_type: null,
  discount_value: null,
  max_discount: null,
  buy_quantity: null,
  get_quantity: null,
  get_product_ids: [],
  get_category_slugs: [],
  get_percent: null,
  max_sets: null,
  local_only: true,
  pieces: "any",
  ...patch,
});

const product = (
  id: string,
  price: number,
  sizes: string[] = ["54", "56"],
  extra: Partial<SetProduct> = {},
): SetProduct => ({
  id,
  category: "abayas",
  is_made_to_order: true,
  custom_fields: [{ key: "fit_length", required: true }],
  product_variants: sizes.map((size) => ({
    id: `${id}-${size}`,
    size,
    selling_price: price,
    original_price: null,
    stock_main: 1,
    stock_incubator: 0,
  })),
  ...extra,
});

const catalogue = [
  product("najm", 33, ["56"]),
  product("wtar", 33),
  product("athar", 35),
  product("nasaq", 32),
  product("thahab", 32, ["56"]),
  product("tie", 22, ["52", "56"]),
  product("tayf", 8, ["54"], { category: "dresses", is_made_to_order: false, custom_fields: [] }),
  product("gone", 40, []),
];
const abayas = ["najm", "wtar", "athar", "nasaq", "thahab", "tie", "gone"];

const line = (id: string, size: string, qty = 1, tailored = false) => ({
  product_id: id,
  price: Number(
    catalogue.find((p) => p.id === id)!.product_variants!.find((v) => v.size === size)!
      .selling_price,
  ),
  original_price: null,
  qty,
  size,
  tailored,
});
const gapOf = (offers: StoreOffer[], cart: ReturnType<typeof line>[], products = catalogue) =>
  offerGap({
    offers,
    chosen: piecesOfCart(cart, products),
    products,
    madeToOrderModule: true,
    limit: 9,
  });
const ids = (gap: ReturnType<typeof gapOf>) => gap?.pieces.map((p) => p.product.id);

// Pura's offers at the end of 2026: 30% off ready pieces, and any two of them for 41.
const thirty = offer({
  id: "o30",
  kind: "discount",
  discount_type: "percentage",
  discount_value: 30,
  product_ids: abayas,
  pieces: "ready",
});
const twoFor41 = offer({
  id: "o41",
  bundle_quantity: 2,
  bundle_price: 41,
  product_ids: abayas,
  pieces: "ready",
  exclude_sale_items: true,
});

describe("any two for 41 beside 30% off", () => {
  it("asks for one more, in the shopper's size, leaving out what would save nothing", () => {
    const gap = gapOf([thirty, twoFor41], [line("najm", "56")]);
    expect(gap).toMatchObject({ offer: { id: "o41" }, missing: 1 });
    // The tie abaya at 30% off beside this one is already under 41; the dress is not in the offer.
    expect(ids(gap)).toEqual(["wtar", "athar", "nasaq", "thahab"]);
    expect(gap!.pieces.every((p) => p.variant.size === "56")).toBe(true);
  });

  it("offers another size only when nothing is left in the shopper's", () => {
    const small = [catalogue[0], product("wtar", 33, ["54"])];
    const gap = gapOf([thirty, twoFor41], [line("najm", "56")], small);
    expect(gap!.pieces.map((p) => p.variant.id)).toEqual(["wtar-54"]);
  });

  it("says nothing once the pair is in the bag, and asks again after a third", () => {
    const pair = [line("najm", "56"), line("athar", "56")];
    expect(gapOf([thirty, twoFor41], pair)).toBeNull();
    expect(gapOf([thirty, twoFor41], [...pair, line("wtar", "56")])?.missing).toBe(1);
    expect(
      gapOf([thirty, offer({ ...twoFor41, max_sets: 1 })], [...pair, line("wtar", "56")]),
    ).toBeNull();
  });

  it("is not for a piece being tailored, nor one outside the offer", () => {
    expect(gapOf([thirty, twoFor41], [line("najm", "56", 1, true)])).toBeNull();
    expect(gapOf([thirty, twoFor41], [line("tayf", "54")])).toBeNull();
  });

  it("reads the piece on its page before a size is chosen", () => {
    const main = pieceOnPage(catalogue[2], null, true)!;
    expect(main).toMatchObject({ productId: "athar", price: 35, size: null, madeToOrder: false });
    const chosen: ChosenPieces[] = [main];
    const gap = offerGap({
      offers: [twoFor41],
      chosen,
      products: catalogue,
      madeToOrderModule: true,
    });
    expect(gap?.pieces).toHaveLength(3);
    // A piece with nothing ready is not in a ready-pieces offer.
    expect(pieceOnPage(catalogue[7], null, true)).toBeNull();
  });
});

describe("offers a store has not made yet", () => {
  it("reads any number of pieces", () => {
    const three = offer({ bundle_quantity: 3, bundle_price: 60, category_slugs: ["abayas"] });
    expect(gapOf([three], [line("najm", "56")])?.missing).toBe(2);
    expect(gapOf([three], [line("najm", "56"), line("athar", "56")])?.missing).toBe(1);
  });

  it("reads buy X get Y, whose free piece may be another kind", () => {
    const own = offer({ kind: "buy_x_get_y", buy_quantity: 2, get_quantity: 1, get_percent: 100 });
    expect(gapOf([own], [line("najm", "56", 2)])?.missing).toBe(1);
    const dress = offer({
      ...own,
      buy_quantity: 1,
      category_slugs: ["abayas"],
      get_category_slugs: ["dresses"],
    });
    expect(ids(gapOf([dress], [line("wtar", "54")]))).toEqual(["tayf"]);
    // The dress alone waits for the abaya that brings it.
    expect(ids(gapOf([dress], [line("tayf", "54")]))).toContain("athar");
  });

  it("reads a discount from so many pieces up, never one that also needs a bigger amount", () => {
    const from3 = offer({
      kind: "discount",
      discount_type: "percentage",
      discount_value: 20,
      min_items: 3,
    });
    expect(gapOf([from3], [line("najm", "56")])?.missing).toBe(2);
    expect(gapOf([from3], [line("najm", "56", 3)])).toBeNull();
    expect(gapOf([offer({ ...from3, min_subtotal: 500 })], [line("najm", "56")])).toBeNull();
  });

  it("leaves alone offers that need no second piece, and names the nearest of several", () => {
    const free = offer({ kind: "free_delivery", min_subtotal: 100 });
    expect(gapOf([thirty, free], [line("najm", "56")])).toBeNull();
    const three = offer({ id: "o3", bundle_quantity: 3, bundle_price: 60 });
    expect(gapOf([three, twoFor41], [line("najm", "56")])?.offer.id).toBe("o41");
  });
});

describe("the product page, for what is in the bag", () => {
  const bagLine = (id: string, size: string, tailored = false) => ({
    ...line(id, size, 1, tailored),
    variant_id: `${id}-${size}`,
  });
  const setOf = (
    id: string,
    size: string | null,
    cart: ReturnType<typeof bagLine>[],
    offers: StoreOffer[] = [thirty, twoFor41],
  ) => {
    const main = catalogue.find((p) => p.id === id)!;
    const others = catalogue.filter((p) => p.id !== id);
    const set = pageSet({
      offers,
      cart,
      product: main,
      variant: main.product_variants!.find((v) => v.size === size),
      products: others,
      related: others.slice(0, 5),
      madeToOrderModule: true,
    });
    return {
      items: set.items.map((p) => p.id),
      offer: set.offer?.id ?? null,
      alone: set.alone,
      inBag: set.inBag?.variant_id ?? null,
    };
  };

  it("is the piece alone when it completes the bag's offer", () => {
    expect(setOf("wtar", "56", [bagLine("najm", "56")])).toEqual({
      items: [],
      offer: "o41",
      alone: true,
      inBag: null,
    });
    // The tie abaya beside this one is already under 41 at 30% off.
    expect(setOf("tie", "56", [bagLine("najm", "56")]).alone).toBe(false);
  });

  it("starts a new set once the bag's is complete, never with a piece it holds", () => {
    const set = setOf("athar", "56", [bagLine("najm", "56"), bagLine("wtar", "56")]);
    expect(set).toMatchObject({ offer: "o41", alone: false });
    expect(set.items).toEqual(["nasaq", "thahab"]);
  });

  it("knows the page's own piece in the bag, before its size is chosen again", () => {
    const set = setOf("wtar", null, [bagLine("wtar", "56")]);
    expect(set).toMatchObject({ offer: "o41", alone: false, inBag: "wtar-56" });
    expect(set.items).toEqual(["najm", "athar", "nasaq"]);
    // In another size, or being tailored, it is not the piece on the page.
    expect(setOf("wtar", "54", [bagLine("wtar", "56")]).inBag).toBeNull();
    expect(setOf("wtar", "56", [bagLine("wtar", "56", true)]).inBag).toBeNull();
  });

  it("leaves the bag's offer alone on the page of a piece outside it", () => {
    const set = setOf("tayf", "54", [bagLine("najm", "56")]);
    expect(set).toMatchObject({ offer: null, alone: false });
    expect(set.items).not.toContain("najm");
  });

  it("follows offers of other sizes and kinds", () => {
    const three = [offer({ id: "o3", bundle_quantity: 3, bundle_price: 60 })];
    const bag = [bagLine("najm", "56"), bagLine("athar", "56")];
    expect(setOf("wtar", "56", bag, three).alone).toBe(true);
    expect(setOf("wtar", "56", bag.slice(1), three)).toMatchObject({ offer: "o3", alone: false });
    const gift = [
      offer({
        id: "og",
        kind: "buy_x_get_y",
        buy_quantity: 1,
        get_quantity: 1,
        get_percent: 100,
        category_slugs: ["abayas"],
        get_category_slugs: ["dresses"],
      }),
    ];
    expect(setOf("tayf", "54", [bagLine("najm", "56")], gift).alone).toBe(true);
  });
});

describe("against the database's own rule", () => {
  let db: PGlite;
  const fn = (sql: string, name: string) => {
    const from = sql.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
    const end = "$function$;";
    return sql.slice(from, sql.indexOf(end, from) + end.length);
  };
  beforeAll(async () => {
    db = new PGlite();
    await db.exec("SET check_function_bodies = off;");
    await db.exec(fn(byKind, "store_offer_reaches"));
    await db.exec(fn(bundle, "store_offer_saving"));
    await db.exec(fn(withPercent, "store_offers_bundle_mix"));
    await db.exec(fn(withPercent, "store_offers_outcome"));
  });
  const discount = async (offers: StoreOffer[], cart: ReturnType<typeof line>[]) => {
    const lines = cart.map((item) => ({
      product_id: item.product_id,
      category: catalogue.find((p) => p.id === item.product_id)!.category,
      quantity: item.qty,
      line_total: item.price * item.qty,
      on_sale: false,
      made_to_order: false,
    }));
    const { rows } = await db.query<{ out: { offer_discount: number } }>(
      "SELECT public.store_offers_outcome($1::jsonb, $2::jsonb, 'best', 0, 'delivery', 'BH') AS out",
      [JSON.stringify(offers), JSON.stringify(lines)],
    );
    return Number(rows[0].out.offer_discount);
  };

  const kinds: Record<string, StoreOffer[]> = {
    "any 2 for 41 beside 30%": [thirty, twoFor41],
    "any 2 for 41 alone": [twoFor41],
    "any 3 for 60": [offer({ bundle_quantity: 3, bundle_price: 60, product_ids: abayas })],
    "any 4 for 90 beside 30%": [thirty, offer({ bundle_quantity: 4, bundle_price: 80 })],
    "buy 2 get 1 free": [
      offer({ kind: "buy_x_get_y", buy_quantity: 2, get_quantity: 1, get_percent: 100 }),
    ],
    "an abaya brings a dress": [
      offer({
        kind: "buy_x_get_y",
        buy_quantity: 1,
        get_quantity: 1,
        get_percent: 100,
        category_slugs: ["abayas"],
        get_category_slugs: ["dresses"],
      }),
    ],
    "20% from 3 pieces": [
      offer({ kind: "discount", discount_type: "percentage", discount_value: 20, min_items: 3 }),
    ],
  };

  it.each(Object.entries(kinds))("%s: what it asks for brings the offer", async (_, offers) => {
    for (const start of ["najm", "wtar", "athar", "tie"]) {
      const size = start === "wtar" ? "54" : "56";
      const cart = [line(start, size)];
      const first = gapOf(offers, cart);
      if (!first) continue;
      const without = offers.filter((o) => o.id !== first.offer.id);
      for (let step = first.missing; step > 0; step -= 1) {
        const gap = gapOf(offers, cart)!;
        expect(gap.missing, `${start}: ${step} left`).toBe(step);
        // Not yet: the offer gives nothing until its last piece.
        expect(await discount(offers, cart)).toBeCloseTo(await discount(without, cart), 3);
        const next = gap.pieces[0];
        cart.push(line(next.product.id, next.variant.size!));
      }
      expect(await discount(offers, cart), start).toBeGreaterThan(await discount(without, cart));
    }
  });

  it("the pair of the page costs the offer's price", async () => {
    const cart = [line("najm", "56"), line("wtar", "56")];
    expect(66 - (await discount([thirty, twoFor41], cart))).toBeCloseTo(41, 3);
  });
});
