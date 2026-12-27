import { arNounOblique, countOf } from "@/lib/arabic-count";
import { offerEnds, offerReaches, offerWording, piecesTerms, type StoreOffer } from "@/lib/offers";
import {
  lowersThePrice,
  offeredCardPrice,
  offeredPiecePrice,
  pieceMadeToOrder,
} from "@/lib/offer-price";
import { readyUnitsOf, variantSellable } from "@/lib/product-availability";
import { variantDiscounted, type PricedVariant } from "@/lib/product-price";
import { captionAmount } from "@/features/content-studio/lib/studio-caption";
import { postName } from "@/features/content-studio/lib/post-name";
import { studioOfferedSale } from "@/features/content-studio/lib/sale-price";
import { firstImage, type Product } from "@/features/content-studio/lib/studio-content";
import type {
  DeckLook,
  DeckNumber,
  DeckPlanSlide,
} from "@/features/content-studio/engine/offer-deck";

/**
 * The offers carousel's rules (the owner's request of 2026-12-24: a store with an offer on thirteen
 * abayas had no template that showed them): which pieces the store's live offers reach, what each
 * costs before and after, and which slides the post is made of. Everything a slide says is read
 * from the store (its offers, prices and stock), never typed. Pure, so what a post claims can be
 * checked.
 */

type Lang = "ar" | "en";
type Variant = PricedVariant & {
  id?: string;
  product_id: string;
  size?: string | null;
  image_url?: string | null;
  selling_price: number | null;
  original_price?: number | null;
};

/** Instagram's own limit on a carousel. */
export const DECK_MAX_SLIDES = 20;
/** The most pieces a carousel takes: with one on each slide, the other four slides still fit. */
export const DECK_MAX_PIECES = 16;
/** Up to this many pieces, each gets a slide of its own. */
const SINGLE_UP_TO = 6;

/** What the merchant chose for the carousel; `ids` null follows the offer's own pieces. */
export type DeckSettings = {
  source: string | null;
  ids: string[] | null;
  /** The photo chosen for a piece, by product. */
  photos: Record<string, string>;
  look: DeckLook;
  perSlide: "auto" | 1 | 2;
  /** Optional editorial opener; the actual offer is revealed on the following slide. */
  hook: string;
  /** The cover's own words, in place of the offer's number ("" shows the number). */
  title: string;
  /** The line under it ("" says how many pieces the offer is on). */
  line: string;
  /** A last line of the store's own ("" says none): where to try them on, how to collect. */
  closing: string;
  showDeal: boolean;
  showList: boolean;
  showOrder: boolean;
  showSizes: boolean;
};

export const DECK_LOOKS: readonly DeckLook[] = ["boutique", "gallery", "tag", "magazine"];

export const DEFAULT_DECK: DeckSettings = {
  source: null,
  ids: null,
  photos: {},
  look: "boutique",
  perSlide: "auto",
  hook: "",
  title: "",
  line: "",
  closing: "",
  showDeal: true,
  showList: true,
  showOrder: true,
  showSizes: true,
};

export const DECK_TEXT_MAX = { hook: 72, title: 60, line: 70, closing: 90 } as const;

/** Saved settings read back defensively: anything missing or malformed takes the default. */
export function readDeckSettings(raw: unknown): DeckSettings {
  const s = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const text = (value: unknown, max: number) =>
    typeof value === "string" ? value.slice(0, max) : "";
  const flag = (value: unknown) => (typeof value === "boolean" ? value : true);
  const photos =
    s.photos && typeof s.photos === "object" && !Array.isArray(s.photos)
      ? Object.fromEntries(
          Object.entries(s.photos as Record<string, unknown>)
            .filter((entry): entry is [string, string] => typeof entry[1] === "string")
            .slice(0, 60),
        )
      : {};
  return {
    source: typeof s.source === "string" ? s.source : null,
    ids: Array.isArray(s.ids)
      ? s.ids.filter((id): id is string => typeof id === "string").slice(0, DECK_MAX_PIECES)
      : null,
    photos,
    look: DECK_LOOKS.includes(s.look as DeckLook) ? (s.look as DeckLook) : DEFAULT_DECK.look,
    perSlide: s.perSlide === 1 || s.perSlide === 2 ? s.perSlide : "auto",
    hook: text(s.hook, DECK_TEXT_MAX.hook),
    title: text(s.title, DECK_TEXT_MAX.title),
    line: text(s.line, DECK_TEXT_MAX.line),
    closing: text(s.closing, DECK_TEXT_MAX.closing),
    showDeal: flag(s.showDeal),
    showList: flag(s.showList),
    showOrder: flag(s.showOrder),
    showSizes: flag(s.showSizes),
  };
}

const ownVariants = (product: Product, variants: readonly Variant[]) =>
  variants.filter((variant) => variant.product_id === product.id);

/** The variants a shopper can buy now: a sold-out piece is never in an offer's post. */
const sellable = (product: Product, variants: readonly Variant[]) =>
  ownVariants(product, variants).filter((variant) => variantSellable(product, variant));

/** An offer a slide of its own explains: it changes no single piece's price. */
export const isDeal = (offer: StoreOffer) =>
  offer.kind !== "free_delivery" && !lowersThePrice(offer);

/** Whether an offer reaches a piece of this product that a shopper can buy now. */
export function offerOnProduct(
  offer: StoreOffer,
  product: Product,
  variants: readonly Variant[],
): boolean {
  return sellable(product, variants).some((variant) =>
    lowersThePrice(offer)
      ? offeredPiecePrice([offer], product, variant).offer !== null
      : offerReaches(offer, {
          id: product.id,
          category: product.category ?? null,
          onSale: variantDiscounted(variant, product),
          madeToOrder: pieceMadeToOrder(product, variant),
        }),
  );
}

/** Where a carousel's pieces come from: every offer, one of them, or the products' own sales. */
export type DeckSource = { id: string; label: string; detail: string; productIds: string[] };

const offerName = (offer: StoreOffer, lang: Lang) =>
  (lang === "ar" ? offer.name_ar || offer.name_en : offer.name_en || offer.name_ar)?.trim() || "";

/**
 * The offers a carousel can be made of, each with the pieces it reaches now: all of them together
 * first when there are several, then each live offer, then pieces on a sale of their own. An offer
 * that reaches nothing a shopper can buy is left out, and so is free delivery (it is on an order,
 * not on a piece).
 */
export function deckSources(
  products: readonly Product[],
  variants: readonly Variant[],
  offers: readonly StoreOffer[],
  lang: Lang,
  currency: string,
): DeckSource[] {
  const ar = lang === "ar";
  const money = (amount: number) => `${captionAmount(amount)} ${currency}`;
  const sources: DeckSource[] = [];
  for (const offer of offers) {
    if (offer.kind === "free_delivery") continue;
    const ids = products
      .filter((product) => offerOnProduct(offer, product, variants))
      .map((product) => product.id);
    if (ids.length === 0) continue;
    sources.push({
      id: offer.id,
      label: offerWording(offer, lang, money),
      detail: offerName(offer, lang),
      productIds: ids,
    });
  }
  const own = products
    .filter((product) =>
      sellable(product, variants).some((variant) => variantDiscounted(variant, product)),
    )
    .map((product) => product.id);
  if (own.length > 0) {
    sources.push({
      id: "own-sale",
      label: ar ? "قطع بسعر مخفّض" : "Pieces on sale",
      detail: "",
      productIds: own,
    });
  }
  if (sources.length < 2) return sources;
  const all = new Set(sources.flatMap((source) => source.productIds));
  return [
    {
      id: "all",
      label: ar ? "كل العروض" : "All offers",
      detail: "",
      productIds: products.filter((product) => all.has(product.id)).map((product) => product.id),
    },
    ...sources,
  ];
}

/** The chosen source, or the first there is. */
export function activeSource(sources: readonly DeckSource[], id: string | null): DeckSource | null {
  return sources.find((source) => source.id === id) ?? sources[0] ?? null;
}

/** Every photo a product has, its main one first: its gallery's, then its sizes' own. */
export function productPhotos(product: Product, variants: readonly Variant[]): string[] {
  const gallery = (Array.isArray(product.media) ? product.media : [])
    .map((entry: unknown) =>
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object" && (entry as { type?: string }).type !== "video"
          ? (entry as { url?: string }).url
          : null,
    )
    .filter((url): url is string => Boolean(url) && !/\.(mp4|webm|mov|ogg)(\?|$)/i.test(url!));
  const sizes = ownVariants(product, variants).map((variant) => variant.image_url);
  const main = firstImage(product);
  return [...new Set([main, ...gallery, ...sizes].filter((url): url is string => Boolean(url)))];
}

/** One piece as the carousel says it, before its photo is loaded. */
export type DeckPieceInfo = {
  /** At least one variant can be purchased under the storefront's availability rule. */
  available: boolean;
  id: string;
  kind: string | null;
  name: string;
  /** Its name in a sentence ("عباية وتر"). */
  label: string;
  now: number | null;
  was: number | null;
  percent: number | null;
  /** Its sizes differ in price: `now` is the least of them ("from"). */
  varies: boolean;
  endsAt: string | null;
  /** Its ready sizes in the store's words, and how the store calls them. */
  sizes: { label: string; values: string[] } | null;
  /** "Last piece", when one or two ready pieces are left. */
  left: string | null;
  imageUrl: string | null;
  photos: string[];
};

function leftWords(product: Product, variants: readonly Variant[], lang: Lang): string | null {
  const units = readyUnitsOf(variants);
  if (units !== 1 && units !== 2) return null;
  const made = Boolean(product.is_made_to_order);
  if (lang === "en") {
    const what = units === 1 ? "Last" : "Last 2";
    return `${what} ${made ? "ready " : ""}${units === 1 ? "piece" : "pieces"}`;
  }
  // A piece the store also makes is never "the last": only its ready ones run out.
  if (units === 1) return made ? "آخر قطعة جاهزة" : "آخر قطعة";
  return made ? "آخر قطعتين جاهزتين" : "آخر قطعتين";
}

export function deckPiece(
  product: Product,
  variants: readonly Variant[],
  offers: readonly StoreOffer[],
  lang: Lang,
  { photo = null, sizes = null }: { photo?: string | null; sizes?: DeckPieceInfo["sizes"] } = {},
): DeckPieceInfo {
  const own = ownVariants(product, variants);
  // The card's own price on the store: the cheapest a shopper can buy now, its offer counted.
  const price = offeredCardPrice(product, own, offers);
  const { endsAt } = studioOfferedSale(product, own, null, offers);
  const photos = productPhotos(product, variants);
  const name =
    (lang === "ar" ? product.name_ar || product.name : product.name_en || product.name) ||
    product.name;
  const named = postName(name);
  return {
    id: product.id,
    available: own.some((variant) => variantSellable(product, variant)),
    kind: named.kind,
    name: named.name,
    label: named.label,
    now: price.from || null,
    was: price.was,
    percent: price.percent,
    varies: price.to > price.from,
    endsAt,
    sizes,
    left: leftWords(product, own, lang),
    imageUrl: photo && photos.includes(photo) ? photo : (photos[0] ?? null),
    photos,
  };
}

/**
 * The pieces a source starts with: those with a photo first, the largest saving first, at most
 * what a carousel holds.
 */
export function sourcePieces(
  source: DeckSource | null,
  products: readonly Product[],
  variants: readonly Variant[],
  offers: readonly StoreOffer[],
): string[] {
  if (!source) return [];
  const ids = new Set(source.productIds);
  return products
    .filter((product) => ids.has(product.id))
    .map((product, index) => ({
      id: product.id,
      index,
      photo: firstImage(product) ? 0 : 1,
      percent: offeredCardPrice(product, ownVariants(product, variants), offers).percent ?? 0,
    }))
    .sort((a, b) => a.photo - b.photo || b.percent - a.percent || a.index - b.index)
    .slice(0, DECK_MAX_PIECES)
    .map((piece) => piece.id);
}

/**
 * The slides, by the place of each one's pieces: the cover, what a deal asks, the pieces (one or
 * two on a slide; an odd one leads, on a slide of its own), every price in one list, and how to
 * order. A list of one or two pieces says nothing new, so it needs three.
 */
export function planSlides({
  pieces,
  perSlide,
  hook = false,
  deal,
  list,
  order,
}: {
  pieces: number;
  perSlide: DeckSettings["perSlide"];
  hook?: boolean;
  /** The places of the pieces the deal reaches; none, no deal slide. */
  deal: readonly number[];
  list: boolean;
  order: boolean;
}): DeckPlanSlide[] {
  const count = Math.min(pieces, DECK_MAX_PIECES);
  const all = Array.from({ length: count }, (_, index) => index);
  const size = perSlide === "auto" ? (count <= SINGLE_UP_TO ? 1 : 2) : perSlide;
  const slides: DeckPlanSlide[] = hook ? [{ kind: "hook", pieces: [] }] : [];
  slides.push({ kind: "cover", pieces: all.slice(0, 3) });
  const reached = deal.filter((place) => place < count);
  if (reached.length > 0) slides.push({ kind: "deal", pieces: reached.slice(0, 2) });
  let at = 0;
  while (at < count) {
    const take = size === 2 && at === 0 && count % 2 === 1 ? 1 : size;
    slides.push({ kind: "pieces", pieces: all.slice(at, at + take) });
    at += take;
  }
  // Preserve every product and the closing CTA when the extra editorial slide uses a slot.
  if (list && count >= 3 && slides.length + (order ? 1 : 0) < DECK_MAX_SLIDES)
    slides.push({ kind: "list", pieces: all });
  if (order) slides.push({ kind: "order", pieces: [] });
  return slides.slice(0, DECK_MAX_SLIDES);
}

const percentText = (value: number) => `${Number(value.toFixed(1))}%`;

/**
 * The offer as a number a cover can carry: the saving on the pieces shown ("up to" when they
 * differ), else what a set of pieces costs. Null when neither says it.
 */
export function deckNumber(
  pieces: readonly DeckPieceInfo[],
  deal: StoreOffer | null,
  lang: Lang,
  currency: string,
): DeckNumber | null {
  const ar = lang === "ar";
  const percents = pieces.map((piece) => piece.percent ?? 0).filter((value) => value > 0);
  if (percents.length > 0) {
    const most = Math.max(...percents);
    const same = percents.length === pieces.length && percents.every((value) => value === most);
    return {
      lead: same ? (ar ? "خصم" : "") : ar ? "خصم لغاية" : "Up to",
      value: percentText(most),
      unit: ar ? "" : "off",
    };
  }
  return deal ? dealNumber(deal, lang, currency) : null;
}

/** A set's price as a number ("أي قطعتين بـ" 41 د.ب.), or null for a deal that has none. */
export function dealNumber(offer: StoreOffer, lang: Lang, currency: string): DeckNumber | null {
  const price = Number(offer.bundle_price);
  if (offer.kind !== "bundle_price" || !(price > 0)) return null;
  const pieces = offer.bundle_quantity ?? 2;
  return {
    lead: lang === "ar" ? `أي ${arNounOblique(pieces, "piece")} بـ` : `Any ${pieces} for`,
    value: captionAmount(price),
    unit: currency,
  };
}

/** A deal's words when it is not one number: the store's own, else the system's. */
export function dealWords(offer: StoreOffer, lang: Lang, currency: string): string {
  return offerWording(offer, lang, (amount) => `${captionAmount(amount)} ${currency}`);
}

/** Which pieces a deal is for, said beside its number. */
export const dealNote = (offer: StoreOffer, lang: Lang) => piecesTerms(offer, lang);

/**
 * The day the offers shown end, when they end on one day; null when they differ or have no end.
 * Said as a date: a post is read for days, so "ends in three days" would soon be wrong.
 */
export function deckEnds(moments: ReadonlyArray<string | null>, lang: Lang): string | null {
  const words = new Set(moments.map((ends_at) => (ends_at ? offerEnds({ ends_at }, lang) : null)));
  return words.size === 1 ? [...words][0] : null;
}

/** How many pieces the cover's number is about: those with a saving when it is one, else all. */
export function numberedPieces(pieces: readonly DeckPieceInfo[]): number {
  const saving = pieces.filter((piece) => (piece.percent ?? 0) > 0).length;
  return saving || pieces.length;
}

/** The cover's line, unless the store writes one: how many pieces the offer is on. */
export function deckLine(count: number, lang: Lang): string {
  if (count === 0) return "";
  if (lang === "ar") return `على ${arNounOblique(count, "piece")}`;
  return `on ${countOf(count, "piece", "en")}`;
}

/** The caption that goes with it: the offer, every piece with its prices, and where to order. */
export function deckCaption({
  hook = "",
  title,
  number,
  line,
  ends,
  deal,
  pieces,
  closing,
  ask,
  currency,
  showSizes,
  showPrice,
  lang,
}: {
  hook?: string;
  title: string;
  number: DeckNumber | null;
  line: string;
  ends: string | null;
  deal: string | null;
  pieces: readonly DeckPieceInfo[];
  closing: string;
  ask: string;
  currency: string;
  showSizes: boolean;
  showPrice: boolean;
  lang: Lang;
}): string {
  const ar = lang === "ar";
  const offer = number
    ? [number.lead, number.value, number.unit, line, ends].filter(Boolean).join(" ")
    : [line, ends].filter(Boolean).join(" ");
  const rows = pieces.map((piece) => {
    const now = piece.now
      ? `${piece.varies ? (ar ? "من " : "from ") : ""}${captionAmount(piece.now)}`
      : "";
    const prices =
      showPrice && piece.now
        ? piece.was
          ? ar
            ? `${now} بدل ${captionAmount(piece.was)} ${currency}`
            : `${now} instead of ${captionAmount(piece.was)} ${currency}`
          : `${now} ${currency}`
        : "";
    const sizes =
      showSizes && piece.sizes ? `${piece.sizes.label} ${piece.sizes.values.join(" · ")}` : "";
    const detail = [prices, sizes].filter(Boolean).join(ar ? "، " : ", ");
    return detail ? `${piece.label}: ${detail}` : piece.label;
  });
  const blocks = [
    hook.trim(),
    [title.trim(), offer, deal].filter(Boolean).join("\n"),
    rows.join("\n"),
    [closing.trim(), ask].filter(Boolean).join("\n"),
  ];
  return blocks.filter(Boolean).join("\n\n");
}
