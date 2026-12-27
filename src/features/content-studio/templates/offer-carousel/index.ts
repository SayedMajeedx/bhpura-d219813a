import type { DeckLook, DeckPiece, OfferDeck } from "@/features/content-studio/engine/offer-deck";
import type { SceneData, StudioTemplate } from "@/features/content-studio/engine/scene";
import { ease, progress } from "@/features/content-studio/engine/timeline";
import {
  drawListSlide,
  drawOrderSlide,
} from "@/features/content-studio/templates/offer-carousel/closing";
import { drawDealSlide } from "@/features/content-studio/templates/offer-carousel/deal";
import { drawHookSlide } from "@/features/content-studio/templates/offer-carousel/hook";
import { boutique } from "@/features/content-studio/templates/offer-carousel/look-boutique";
import { gallery } from "@/features/content-studio/templates/offer-carousel/look-gallery";
import { magazine } from "@/features/content-studio/templates/offer-carousel/look-magazine";
import { tag } from "@/features/content-studio/templates/offer-carousel/look-tag";
import { paints, type Stage } from "@/features/content-studio/templates/offer-carousel/parts";

/** How long a slide is on screen in the video, its glide in included. */
export const SLIDE_SECONDS = 2.4;
const GLIDE = 0.55;

const LOOKS: Record<
  DeckLook,
  {
    cover: (stage: Stage, pieces: DeckPiece[]) => void;
    single: (stage: Stage, piece: DeckPiece) => void;
    pair: (stage: Stage, pieces: DeckPiece[]) => void;
  }
> = { boutique, gallery, tag, magazine };

/** The studio's chosen product as a carousel of its own: the picker's thumbnail before a pick. */
function deckOf(scene: SceneData): OfferDeck {
  if (scene.offerDeck) return scene.offerDeck;
  const ar = scene.lang === "ar";
  const percent = scene.discountPercent ? `${scene.discountPercent}%` : null;
  const off = ar ? "خصم" : "off";
  return {
    look: "boutique",
    pieces: [
      {
        kind: scene.productKind ?? null,
        name: scene.productName,
        now: scene.priceAmount,
        was: scene.originalAmount,
        percent,
        sizes: null,
        left: null,
        media: scene.media,
      },
    ],
    slides: [
      { kind: "cover", pieces: [0] },
      { kind: "pieces", pieces: [0] },
      { kind: "order", pieces: [] },
    ],
    currency: scene.currencyLabel,
    eyebrow: "",
    title: percent ? "" : scene.headline,
    number: percent ? { lead: ar ? off : "", value: percent, unit: ar ? "" : off } : null,
    line: "",
    ends: scene.saleEnds ?? null,
    deal: null,
    closing: "",
    ask: scene.cta ?? "",
    words: { list: "", off },
  };
}

function drawSlide(
  ctx: CanvasRenderingContext2D,
  scene: SceneData,
  deck: OfferDeck,
  index: number,
  at: number,
) {
  const slide = deck.slides[index];
  const stage: Stage = {
    ctx,
    W: scene.width,
    H: scene.height,
    u: scene.width / 1080,
    rtl: scene.lang === "ar",
    scene,
    deck,
    at,
    ...paints(scene),
    page: { index, total: deck.slides.length },
  };
  const pieces = slide.pieces.map((place) => deck.pieces[place]).filter(Boolean);
  const look = LOOKS[deck.look];
  if (slide.kind === "hook") drawHookSlide(stage);
  else if (slide.kind === "cover") look.cover(stage, pieces);
  else if (slide.kind === "deal") drawDealSlide(stage, pieces);
  else if (slide.kind === "list") drawListSlide(stage, pieces);
  else if (slide.kind === "order") drawOrderSlide(stage);
  else if (pieces.length > 1) look.pair(stage, pieces);
  else if (pieces.length === 1) look.single(stage, pieces[0]);
}

function render(ctx: CanvasRenderingContext2D, t: number, scene: SceneData) {
  const deck = deckOf(scene);
  const last = deck.slides.length - 1;
  const index = Math.min(last, Math.max(0, Math.floor(t / SLIDE_SECONDS)));
  const at = t - index * SLIDE_SECONDS;
  const glide = index > 0 ? progress(at, 0, GLIDE, ease.inOutCubic) : 1;
  if (glide >= 1) {
    ctx.save();
    drawSlide(ctx, scene, deck, index, at);
    ctx.restore();
    return;
  }
  // The next slide comes in from the reading end, pushing the last one out.
  const way = scene.lang === "ar" ? -1 : 1;
  const place = (slide: number, offset: number, time: number) => {
    ctx.save();
    ctx.translate(offset * scene.width * way, 0);
    ctx.beginPath();
    ctx.rect(0, 0, scene.width, scene.height);
    ctx.clip();
    drawSlide(ctx, scene, deck, slide, time);
    ctx.restore();
  };
  place(index - 1, -glide, SLIDE_SECONDS + at);
  place(index, 1 - glide, at);
}

/** The time a slide stands finished: just before the next one comes. */
export const slideTime = (index: number) => (index + 1) * SLIDE_SECONDS - 0.05;

/**
 * A store's offer as a carousel: a cover, the deal, each piece with its price before and after,
 * every price on one slide, and how to order, in one of four looks. Its length follows its slides
 * (`carouselOf`).
 */
export const offerCarousel: StudioTemplate = {
  id: "offer-carousel",
  name: { en: "Offers Carousel", ar: "كاروسيل العروض" },
  goal: { en: "Every piece on offer", ar: "كل قطع العرض بأسعارها" },
  duration: SLIDE_SECONDS * 3,
  posterTime: slideTime(0),
  render,
  slideTimes: (scene) => deckOf(scene).slides.map((_, index) => slideTime(index)),
  carousel: true,
};

/** The template as long as a carousel of `slides` slides. */
export const carouselOf = (slides: number): StudioTemplate => ({
  ...offerCarousel,
  duration: SLIDE_SECONDS * Math.max(1, slides),
});
