import type { Drawable } from "@/features/content-studio/engine/scene";

/** The four designs an offers carousel comes in. */
export type DeckLook = "boutique" | "gallery" | "tag" | "magazine";

/** A number a slide sets large, with the words on each side of it ("خصم" 30% / "Any 2 for" 41 BHD). */
export type DeckNumber = { lead: string; value: string; unit: string };

/** One piece with its prices already written ("22.400"), its currency apart. */
export type DeckPiece = {
  kind: string | null;
  name: string;
  now: string | null;
  was: string | null;
  /** "From", when its sizes differ in price. */
  from?: string | null;
  /** The saving ("30%"), when it has one. */
  percent: string | null;
  /** "المقاس 54 · 56", or null. */
  sizes: string | null;
  /** "آخر قطعة", or null. */
  left: string | null;
  /** Whether the deck's deal reaches it: a deal is never said on a piece it is not for. */
  inDeal?: boolean;
  media: Drawable | null;
};

/** A slide and the places of its pieces in the deck. */
export type DeckPlanSlide = {
  kind: "hook" | "cover" | "deal" | "pieces" | "list" | "order";
  pieces: number[];
};

/** Everything an offers carousel draws beyond the brand. */
export type OfferDeck = {
  look: DeckLook;
  pieces: DeckPiece[];
  slides: DeckPlanSlide[];
  currency: string;
  /** Merchant's editorial opener, independent of the offer's words. */
  hook?: string;
  /** The offer's name over the cover's words. */
  eyebrow: string;
  /** The merchant's own words for the cover ("" sets the number large instead). */
  title: string;
  number: DeckNumber | null;
  line: string;
  /** "حتى 31 ديسمبر", or null. */
  ends: string | null;
  /** The deal's slide: its number, or its words when it has none, and which pieces it is for. */
  deal: { number: DeckNumber | null; words: string; note: string } | null;
  /** The store's own last line. */
  closing: string;
  ask: string;
  words: { list: string; off: string };
};
