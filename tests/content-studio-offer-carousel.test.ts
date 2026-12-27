import { describe, expect, it } from "vitest";
import {
  deckCaption,
  deckEnds,
  deckNumber,
  deckPiece,
  deckSources,
  DEFAULT_DECK,
  dealNumber,
  numberedPieces,
  planSlides,
  productPhotos,
  readDeckSettings,
  sourcePieces,
} from "../src/features/content-studio/lib/offer-carousel";
import { insideBars } from "../src/features/content-studio/engine/photo-frame";
import type { DeckLook, OfferDeck } from "../src/features/content-studio/engine/offer-deck";
import type { FormatKey, SceneData } from "../src/features/content-studio/engine/scene";
import { shareChecks } from "../src/features/content-studio/lib/share-checks";
import { templatesForStore } from "../src/features/content-studio/lib/template-order";
import { todayPosts } from "../src/features/content-studio/lib/today";
import type { Product } from "../src/features/content-studio/lib/studio-content";
import { ENGINE_TEMPLATES } from "../src/features/content-studio/templates";
import { carouselOf, slideTime } from "../src/features/content-studio/templates/offer-carousel";
import type { StoreOffer } from "../src/lib/offers";
import { canvasRecorder } from "./helpers/canvas-recorder";

// The offers carousel (the owner's request of 2026-12-24): a store with an offer on thirteen
// abayas had no template that showed them. What it claims is read from the store and checked here.

const offer = (over: Partial<StoreOffer> = {}): StoreOffer => ({
  id: "o30",
  kind: "discount",
  name_ar: "عرض نهاية السنة",
  name_en: "Year-end offer",
  ends_at: "2026-12-31T20:59:00Z",
  min_subtotal: null,
  min_items: null,
  product_ids: [],
  category_slugs: [],
  exclude_sale_items: false,
  discount_type: "percentage",
  discount_value: 30,
  max_discount: null,
  buy_quantity: null,
  get_quantity: null,
  get_product_ids: [],
  get_category_slugs: [],
  get_percent: null,
  max_sets: null,
  local_only: false,
  ...over,
});
const two = (over: Partial<StoreOffer> = {}) =>
  offer({
    id: "o41",
    kind: "bundle_price",
    discount_type: null,
    discount_value: null,
    bundle_quantity: 2,
    bundle_price: 41,
    pieces: "ready",
    ...over,
  });
const product = (id: string, over: Partial<Product> = {}): Product => ({
  id,
  name: `عباية | ${id}`,
  name_ar: `عباية | ${id}`,
  name_en: `Abaya | ${id}`,
  description: null,
  description_ar: null,
  image_url: `https://cdn.example/${id}.jpg`,
  media: null,
  base_price: 32,
  ...over,
});
const size = (product_id: string, stock_main: number, over: object = {}) => ({
  id: `${product_id}-${stock_main}`,
  product_id,
  selling_price: 32,
  original_price: null,
  stock_main,
  stock_incubator: 0,
  ...over,
});

describe("which pieces an offer's carousel shows", () => {
  const products = [
    product("a"),
    product("b"),
    product("gone"),
    product("bare", { image_url: null }),
  ];
  const variants = [size("a", 3), size("b", 1), size("gone", 0), size("bare", 2)];

  it("takes the pieces a shopper can buy now, and lists each offer after all of them", () => {
    const sources = deckSources(
      products,
      variants,
      [offer(), two(), offer({ id: "free", kind: "free_delivery" })],
      "ar",
      "د.ب.",
    );
    expect(sources.map((source) => source.id)).toEqual(["all", "o30", "o41"]);
    expect(sources[0].productIds).toEqual(["a", "b", "bare"]);
    expect(deckSources(products, variants, [offer()], "ar", "د.ب.")).toHaveLength(1);
    expect(deckSources(products, variants, [], "ar", "د.ب.")).toEqual([]);
  });

  it("offers a store's own sale prices with no offer on", () => {
    const sale = [size("a", 3, { selling_price: 25, original_price: 32 })];
    expect(deckSources([product("a")], sale, [], "en", "BHD")).toMatchObject([
      { id: "own-sale", productIds: ["a"] },
    ]);
  });

  it("starts with the largest saving and leaves a piece with no photo to the end", () => {
    const half = offer({ id: "o50", discount_value: 50, product_ids: ["b"] });
    const [all] = deckSources(products, variants, [offer(), half], "ar", "د.ب.");
    expect(sourcePieces(all, products, variants, [offer(), half])).toEqual(["b", "a", "bare"]);
  });
});

describe("what a piece says", () => {
  it("prices it as the storefront does and says when it is the last one", () => {
    const piece = deckPiece(product("وتر"), [size("وتر", 1)], [offer()], "ar");
    expect(piece).toMatchObject({
      kind: "عباية",
      name: "وتر",
      now: 22.4,
      was: 32,
      percent: 30,
      left: "آخر قطعة",
    });
  });

  it("reads one size's own sale as the store's card does, and 'from' when sizes differ", () => {
    const sizes = [
      size("وتر", 3, { id: "s", selling_price: 25, original_price: 32 }),
      size("وتر", 2, { id: "l" }),
    ];
    const piece = deckPiece(product("وتر"), sizes, [], "ar");
    expect(piece).toMatchObject({ now: 25, was: 32, percent: 22, varies: true });
    expect(deckPiece(product("وتر"), [sizes[0]], [], "ar").varies).toBe(false);
  });

  it("never calls a piece the store also makes the last one, only its ready ones", () => {
    const made = product("وتر", { is_made_to_order: true });
    expect(deckPiece(made, [size("وتر", 1)], [], "ar").left).toBe("آخر قطعة جاهزة");
    expect(deckPiece(made, [size("وتر", 2)], [], "en").left).toBe("Last 2 ready pieces");
    expect(deckPiece(made, [size("وتر", 3)], [], "ar").left).toBeNull();
  });

  it("checks purchasability for manually selected products as well as offer selections", () => {
    expect(deckPiece(product("a"), [size("a", 0)], [], "en").available).toBe(false);
    expect(deckPiece(product("a"), [size("a", 1)], [], "en").available).toBe(true);
    expect(
      deckPiece(product("a", { is_made_to_order: true }), [size("a", 0)], [], "en").available,
    ).toBe(true);
  });

  it("takes the photo the merchant chose while the product still has it, never a video", () => {
    const shown = product("a", {
      media: [
        { url: "https://cdn.example/back.jpg" },
        { url: "https://cdn.example/a.mp4", type: "video" },
      ] as never,
    });
    expect(productPhotos(shown, [])).toEqual([
      "https://cdn.example/a.jpg",
      "https://cdn.example/back.jpg",
    ]);
    const photo = (url: string) => deckPiece(shown, [], [], "ar", { photo: url }).imageUrl;
    expect(photo("https://cdn.example/back.jpg")).toBe("https://cdn.example/back.jpg");
    expect(photo("https://cdn.example/removed.jpg")).toBe("https://cdn.example/a.jpg");
  });
});

describe("the cover's number", () => {
  const piece = (percent: number | null) => ({
    ...deckPiece(product("a"), [size("a", 3)], [], "ar"),
    percent,
  });

  it("says one saving plainly, and 'up to' when the pieces differ", () => {
    expect(deckNumber([piece(30), piece(30)], two(), "ar", "د.ب.")).toEqual({
      lead: "خصم",
      value: "30%",
      unit: "",
    });
    expect(deckNumber([piece(30), piece(20)], null, "en", "BHD")).toEqual({
      lead: "Up to",
      value: "30%",
      unit: "off",
    });
  });

  it("counts only the pieces the saving is on", () => {
    expect(numberedPieces([piece(30), piece(null), piece(20)])).toBe(2);
    expect(numberedPieces([piece(null), piece(null)])).toBe(2);
  });

  it("is a set's price when no piece is cheaper by itself, and nothing for other deals", () => {
    expect(deckNumber([piece(null)], two(), "ar", "د.ب.")).toEqual({
      lead: "أي قطعتين بـ",
      value: "41",
      unit: "د.ب.",
    });
    expect(dealNumber(offer({ kind: "buy_x_get_y" }), "ar", "د.ب.")).toBeNull();
    expect(deckNumber([piece(null)], null, "ar", "د.ب.")).toBeNull();
  });

  it("names the last day only when every piece shares it", () => {
    const end = "2026-12-31T20:59:00Z";
    expect(deckEnds([end, end], "ar")).toBe("حتى 31 ديسمبر");
    expect(deckEnds([end, null], "ar")).toBeNull();
    expect(deckEnds([end, "2026-12-20T20:59:00Z"], "ar")).toBeNull();
  });
});

describe("the slides", () => {
  const kinds = (options: Partial<Parameters<typeof planSlides>[0]>) =>
    planSlides({
      pieces: 13,
      perSlide: "auto",
      deal: [0, 1, 2],
      list: true,
      order: true,
      ...options,
    });

  it("shows thirteen pieces on eleven slides, the odd one alone first", () => {
    const slides = kinds({});
    expect(slides.map((slide) => slide.kind)).toEqual([
      "cover",
      "deal",
      ...Array(7).fill("pieces"),
      "list",
      "order",
    ]);
    expect(slides[2].pieces).toEqual([0]);
    expect(slides[3].pieces).toEqual([1, 2]);
    const shown = slides.filter((slide) => slide.kind === "pieces").flatMap((s) => s.pieces);
    expect(shown).toEqual(Array.from({ length: 13 }, (_, index) => index));
  });

  it("gives each of a few pieces its own slide, and fits Instagram's twenty at the most", () => {
    expect(kinds({ pieces: 4 }).filter((s) => s.kind === "pieces")).toHaveLength(4);
    expect(kinds({ pieces: 40, perSlide: 1 })).toHaveLength(20);
    expect(kinds({ pieces: 40, perSlide: 1 }).at(-1)?.kind).toBe("order");
  });

  it("draws the deal with pieces it reaches, and leaves out a slide with nothing to say", () => {
    expect(kinds({ deal: [4, 6, 7] })[1]).toEqual({ kind: "deal", pieces: [4, 6] });
    expect(kinds({ pieces: 2, deal: [], order: false }).map((s) => s.kind)).toEqual([
      "cover",
      "pieces",
      "pieces",
    ]);
  });

  it("reveals the offer second after an optional editorial slide, preserving pieces and CTA", () => {
    const slides = kinds({ pieces: 16, perSlide: 1, hook: true });
    expect(slides.slice(0, 2)).toEqual([
      { kind: "hook", pieces: [] },
      { kind: "cover", pieces: [0, 1, 2] },
    ]);
    expect(slides).toHaveLength(20);
    expect(slides.filter((s) => s.kind === "pieces")).toHaveLength(16);
    expect(slides.at(-1)?.kind).toBe("order");
  });
});

it("writes a caption with every piece, its two prices and where to order", () => {
  const pieces = [
    deckPiece(product("وتر"), [size("وتر", 3)], [offer()], "ar", {
      sizes: { label: "المقاس", values: ["54", "56"] },
    }),
  ];
  const caption = deckCaption({
    title: "",
    number: deckNumber(pieces, null, "ar", "د.ب."),
    line: "على قطعة",
    ends: "حتى 31 ديسمبر",
    deal: "أي قطعتين بـ 41 د.ب.",
    pieces,
    closing: "",
    ask: "اطلبوا من الرابط في البايو",
    currency: "د.ب.",
    showSizes: true,
    showPrice: true,
    lang: "ar",
  });
  expect(caption).toBe(
    [
      "خصم 30% على قطعة حتى 31 ديسمبر",
      "أي قطعتين بـ 41 د.ب.",
      "",
      "عباية وتر: 22.400 بدل 32 د.ب.، المقاس 54 · 56",
      "",
      "اطلبوا من الرابط في البايو",
    ].join("\n"),
  );
  const hookCaption = deckCaption({
    hook: "What catches your eye first?",
    title: "Discover our offer",
    number: deckNumber(pieces, null, "en", "BHD"),
    line: "On selected pieces",
    ends: null,
    deal: null,
    pieces,
    closing: "",
    ask: "Shop now",
    currency: "BHD",
    showSizes: false,
    showPrice: true,
    lang: "en",
  });
  expect(hookCaption).toMatch(/^What catches your eye first\?\n\nDiscover our offer/);
  expect(hookCaption).toContain("Shop now");
});

it("reads a saved draft's choices back, and defaults for what it cannot read", () => {
  const saved = {
    ...DEFAULT_DECK,
    hook: "What catches your eye first?",
    look: "tag" as const,
    ids: ["a"],
    perSlide: 2 as const,
    showList: false,
  };
  expect(readDeckSettings(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  expect(readDeckSettings(null)).toEqual(DEFAULT_DECK);
  expect(readDeckSettings({ hook: "x".repeat(100) }).hook).toHaveLength(72);
  expect(
    readDeckSettings({ look: "neon", perSlide: 9, ids: [1, "a"], photos: [], title: 4 }),
  ).toEqual({
    ...DEFAULT_DECK,
    ids: ["a"],
  });
});

describe("a photo saved with black bars", () => {
  const photo = (w: number, h: number, black: (x: number, y: number) => boolean) => {
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (black(x, y)) data.fill(0, (y * w + x) * 4, (y * w + x) * 4 + 3);
    return data;
  };

  it("is drawn without them, and a photo with one dark edge keeps it", () => {
    const barred = insideBars(
      photo(100, 60, (x) => x < 20 || x >= 80),
      100,
      60,
    );
    expect(barred.x).toBeCloseTo(0.21);
    expect(barred.w).toBeCloseTo(0.58);
    expect(barred).toMatchObject({ y: 0, h: 1 });
    const whole = { x: 0, y: 0, w: 1, h: 1 };
    expect(
      insideBars(
        photo(100, 60, (x) => x < 20),
        100,
        60,
      ),
    ).toEqual(whole);
    expect(
      insideBars(
        photo(100, 60, () => true),
        100,
        60,
      ),
    ).toEqual(whole);
  });
});

describe("the drawing", () => {
  const SIZES: Record<FormatKey, [number, number]> = {
    story: [1080, 1920],
    portrait: [1080, 1350],
    square: [1080, 1080],
  };
  const deck = (look: DeckLook, count: number, over: Partial<OfferDeck> = {}): OfferDeck => ({
    look,
    pieces: Array.from({ length: count }, (_, index) => ({
      kind: "عباية",
      name: `قطعة${index}`,
      now: "22.400",
      was: "32",
      percent: "30%",
      sizes: "المقاس 56",
      left: null,
      inDeal: true,
      media: null,
    })),
    slides: planSlides({ pieces: count, perSlide: "auto", deal: [0, 1], list: true, order: true }),
    currency: "د.ب.",
    eyebrow: "عرض نهاية السنة",
    title: "",
    number: { lead: "خصم", value: "30%", unit: "" },
    line: "على 9 قطع",
    ends: "حتى 31 ديسمبر",
    deal: {
      number: { lead: "أي قطعتين بـ", value: "41", unit: "د.ب." },
      words: "",
      note: "على القطع الجاهزة",
    },
    closing: "",
    ask: "اطلبوا من الرابط في البايو",
    words: { list: "كل القطع بأسعارها", off: "خصم" },
    ...over,
  });
  const scene = (format: FormatKey, offerDeck: OfferDeck) =>
    ({
      width: SIZES[format][0],
      height: SIZES[format][1],
      format,
      lang: "ar",
      brand: {
        name: "بورا",
        logo: null,
        logoScale: 1,
        logoTint: "auto",
        handle: "@pura.bh",
        contact: "+973 3995 0016",
        palette: { ground: "#f7ece6", ink: "#4a0e22", accent: "#b0475a", muted: "#8a5a63" },
      },
      offerDeck,
    }) as unknown as SceneData;
  /** Every text a slide draws. */
  const slideTexts = (data: SceneData, index: number) => {
    const { ctx, texts } = canvasRecorder();
    // The recorder answers any call with nothing; a gradient has to take its stops.
    const c = ctx as unknown as Record<string, unknown>;
    c.createLinearGradient = () => ({ addColorStop: () => undefined });
    c.createRadialGradient = () => ({ addColorStop: () => undefined });
    c.globalAlpha = 1;
    const count = data.offerDeck!.slides.length;
    carouselOf(count).render(ctx as unknown as CanvasRenderingContext2D, slideTime(index), data);
    return texts();
  };

  for (const format of ["story", "portrait", "square"] as const) {
    it(`keeps the hook editorial and reveals actual offer details next (${format})`, () => {
      const offerDeck = deck("boutique", 3, {
        hook: "What catches your eye first?",
        slides: planSlides({
          pieces: 3,
          perSlide: 1,
          hook: true,
          deal: [],
          list: true,
          order: true,
        }),
      });
      const data = { ...scene(format, offerDeck), lang: "en" as const };
      const cover = slideTexts(data, 0).join(" ");
      expect(cover).toContain("What catches your eye first?");
      expect(cover).toContain("Swipe to continue");
      expect(cover).not.toContain("30%");
      expect(cover).not.toContain("22.400");
      expect(cover).not.toContain(offerDeck.eyebrow);
      expect(slideTexts(data, 1)).toContain("30%");
    });
  }

  for (const look of ["boutique", "gallery", "tag", "magazine"] as const) {
    for (const format of ["story", "portrait", "square"] as const) {
      it(`shows every piece with both prices and the phone on each slide (${look}, ${format})`, () => {
        const data = scene(format, deck(look, 9));
        data.offerDeck!.slides.forEach((slide, index) => {
          const texts = slideTexts(data, index);
          expect(texts).toContain("+973 3995 0016");
          expect(texts).toContain(`${index + 1}/${data.offerDeck!.slides.length}`);
          if (slide.kind !== "pieces") return;
          for (const place of slide.pieces) expect(texts).toContain(`قطعة${place}`);
          expect(texts.filter((text) => text === "22.400")).toHaveLength(slide.pieces.length);
          expect(texts.filter((text) => text === "32")).toHaveLength(slide.pieces.length);
        });
        expect(slideTexts(data, 0)).toContain("30%");
        expect(slideTexts(data, 1)).toContain("41");
      });
    }
  }

  it("says the deal across two pieces only when it reaches both", () => {
    const data = scene("portrait", deck("boutique", 9));
    expect(slideTexts(data, 3)).toContain("أي قطعتين بـ");
    data.offerDeck!.pieces[1].inDeal = false;
    expect(slideTexts(data, 3)).not.toContain("أي قطعتين بـ");
  });

  it("sets the store's own words in place of the number, and draws no price it hides", () => {
    const own = deck("gallery", 3, { title: "نهاية السنة أحلى" });
    own.pieces = own.pieces.map((piece) => ({ ...piece, now: null, was: null }));
    const data = scene("portrait", own);
    expect(slideTexts(data, 0).join(" ")).toContain("نهاية السنة أحلى");
    own.slides.forEach((_, index) => expect(slideTexts(data, index)).not.toContain("22.400"));
  });

  it("lasts as long as its slides, one finished moment for each", () => {
    const data = scene("portrait", deck("tag", 9));
    const template = carouselOf(9);
    const times = template.slideTimes!(data);
    expect(times).toHaveLength(9);
    expect(times.at(-1)!).toBeLessThan(template.duration);
  });
});

describe("where the studio offers it", () => {
  it("comes first while the store has an offer on, and keeps its place otherwise", () => {
    const ids = (offerLive: boolean) =>
      templatesForStore(ENGINE_TEMPLATES, "abayas", { offerLive }).map((template) => template.id);
    expect(ids(true)[0]).toBe("offer-carousel");
    expect(ids(false)[0]).toBe("atelier-reveal");
  });

  it("is today's post for an offer on several pieces", () => {
    const products = ["a", "b", "c"].map((id) => product(id));
    const now = new Date("2026-12-24T10:00:00Z");
    const post = (list: Product[]) =>
      todayPosts({ offers: [offer()], products: list, now, lang: "ar" })[0].templateId;
    expect(post(products)).toBe("offer-carousel");
    expect(post(products.slice(0, 2))).toBe("price-drop");
  });

  it("says before sharing that no offer reaches a piece, or that some have no photo", () => {
    const check = (deck: NonNullable<Parameters<typeof shareChecks>[0]["deck"]>) =>
      shareChecks({
        templateId: "offer-carousel",
        saleEndsAt: null,
        hasSale: deck.pieces > 0,
        hasPhoto: true,
        deadlineBacked: true,
        deck,
        now: new Date("2026-12-24T10:00:00Z"),
        lang: "ar",
      }).map((item) => item.key);
    expect(check({ pieces: 0, withoutPhoto: 0, loading: false })).toEqual(["deck-empty"]);
    expect(check({ pieces: 0, withoutPhoto: 0, loading: true })).toEqual([]);
    expect(check({ pieces: 5, withoutPhoto: 2, loading: false })).toEqual(["deck-photos"]);
    expect(check({ pieces: 5, withoutPhoto: 0, loading: false })).toEqual([]);
    expect(check({ pieces: 5, withoutPhoto: 0, loading: false, unavailable: 1 })).toEqual([
      "deck-stock",
    ]);
    expect(check({ pieces: 5, withoutPhoto: 0, loading: true, unavailable: 1 })).toEqual([]);
    expect(
      check({ pieces: 5, withoutPhoto: 0, loading: false, unavailable: 1, stockUnverified: true }),
    ).toEqual(["deck-stock-unverified"]);
    expect(check({ pieces: 0, withoutPhoto: 0, loading: false, stockUnverified: true })).toEqual([
      "deck-stock-unverified",
    ]);
  });
});
