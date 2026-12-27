import { useCallback, useMemo, useState } from "react";
import type { StoreOffer } from "@/lib/offers";
import { describeVariantAxes } from "@/lib/variant-axes";
import { captionAmount } from "@/features/content-studio/lib/studio-caption";
import { inStockOptions } from "@/features/content-studio/lib/moments";
import type { Product } from "@/features/content-studio/lib/studio-content";
import type { OfferDeck } from "@/features/content-studio/engine/offer-deck";
import { useImageLoading } from "@/features/content-studio/hooks/use-template-scene";
import type { useStudioProduct } from "@/features/content-studio/hooks/use-studio-product";
import {
  activeSource,
  DECK_MAX_PIECES,
  deckCaption,
  deckEnds,
  deckLine,
  deckNumber,
  deckPiece,
  deckSources,
  DEFAULT_DECK,
  dealNote,
  dealNumber,
  dealWords,
  isDeal,
  numberedPieces,
  offerOnProduct,
  planSlides,
  readDeckSettings,
  sourcePieces,
  type DeckSettings,
} from "@/features/content-studio/lib/offer-carousel";

type Variants = NonNullable<ReturnType<typeof useStudioProduct>["variantsQ"]["data"]>;

/**
 * The offers carousel: the pieces the store's live offers reach (or the merchant's own pick of
 * them), the slides they make, and the words. `offerDeck` is null outside the template, and its
 * photos are loaded only while it is chosen.
 */
export function useOfferCarousel({
  active,
  products,
  variants,
  offers,
  axisDefaults,
  isAr,
  currencySymbol,
  showPrice,
}: {
  active: boolean;
  products: readonly Product[];
  variants: Variants;
  offers: readonly StoreOffer[];
  axisDefaults: Parameters<typeof describeVariantAxes>[0]["addonDefaults"];
  isAr: boolean;
  currencySymbol: string;
  showPrice: boolean;
}) {
  const lang = isAr ? "ar" : "en";
  const [deck, setDeck] = useState<DeckSettings>(DEFAULT_DECK);
  const changeDeck = useCallback(
    (patch: Partial<DeckSettings>) => setDeck((current) => ({ ...current, ...patch })),
    [],
  );

  const sources = useMemo(
    () => (active ? deckSources(products, variants, offers, lang, currencySymbol) : []),
    [active, products, variants, offers, lang, currencySymbol],
  );
  const source = activeSource(sources, deck.source);
  const defaultIds = useMemo(
    () => sourcePieces(source, products, variants, offers),
    [source, products, variants, offers],
  );
  const pieceIds = useMemo(() => {
    if (!deck.ids) return defaultIds;
    const known = new Set(products.map((product) => product.id));
    return deck.ids.filter((id) => known.has(id));
  }, [deck.ids, defaultIds, products]);

  const { photos, showSizes } = deck;
  const pieces = useMemo(() => {
    if (!active) return [];
    const byId = new Map(products.map((product) => [product.id, product]));
    return pieceIds.flatMap((id) => {
      const product = byId.get(id);
      if (!product) return [];
      const own = variants.filter((variant) => variant.product_id === id);
      const shelf = inStockOptions(
        describeVariantAxes({ variants: own, addonDefaults: axisDefaults, lang }),
        own,
        lang,
      );
      return [
        deckPiece(product, variants, offers, lang, {
          photo: photos[id] ?? null,
          // "المقاس / خيار" is a form's wording: a slide says its first word.
          sizes: shelf
            ? { label: (shelf.axisLabel ?? "").split(" / ")[0], values: shelf.options }
            : null,
        }),
      ];
    });
  }, [active, products, pieceIds, variants, axisDefaults, offers, lang, photos]);

  // The offer whose terms get a slide of their own: the chosen one, or with every offer the first.
  const deal = useMemo(() => {
    const chosen =
      source?.id === "all"
        ? offers.filter(isDeal)
        : offers.filter((offer) => offer.id === source?.id && isDeal(offer));
    const shown = products.filter((product) => pieceIds.includes(product.id));
    return (
      chosen.find((offer) => shown.some((product) => offerOnProduct(offer, product, variants))) ??
      null
    );
  }, [source, offers, products, pieceIds, variants]);

  // The deal is said on the pieces it reaches and on no other.
  const dealPlaces = useMemo(() => {
    if (!deal) return [];
    const reached = new Set(
      products
        .filter((product) => offerOnProduct(deal, product, variants))
        .map((product) => product.id),
    );
    return pieces.flatMap((piece, place) => (reached.has(piece.id) ? [place] : []));
  }, [deal, products, variants, pieces]);

  const urls = useMemo(() => pieces.map((piece) => piece.imageUrl), [pieces]);
  const { images, pending, failed } = useImageLoading(urls);

  const words = useMemo(() => {
    const named =
      offers.find((offer) => offer.id === source?.id) ??
      (source?.id === "all"
        ? (offers.find((offer) => !isDeal(offer) && offer.kind !== "free_delivery") ?? deal)
        : null);
    const eyebrow =
      (named && (isAr ? named.name_ar || named.name_en : named.name_en || named.name_ar)) ||
      (isAr ? "تخفيضات" : "On sale");
    return {
      eyebrow,
      number: deckNumber(pieces, deal, lang, currencySymbol),
      line: deck.line.trim() || deckLine(numberedPieces(pieces), lang),
      ends: deckEnds(
        [...pieces.map((piece) => piece.endsAt), ...(deal ? [deal.ends_at] : [])],
        lang,
      ),
    };
  }, [offers, source, deal, pieces, deck.line, isAr, lang, currencySymbol]);

  const slides = useMemo(
    () =>
      planSlides({
        pieces: pieces.length,
        perSlide: deck.perSlide,
        hook: !!deck.hook.trim(),
        deal: deck.showDeal ? dealPlaces : [],
        list: deck.showList && showPrice,
        order: deck.showOrder,
      }),
    [
      pieces.length,
      deck.perSlide,
      deck.hook,
      deck.showDeal,
      deck.showList,
      deck.showOrder,
      dealPlaces,
      showPrice,
    ],
  );

  const offerDeck = useMemo<Omit<OfferDeck, "ask"> | null>(() => {
    if (!active || pieces.length === 0) return null;
    return {
      look: deck.look,
      pieces: pieces.map((piece, index) => ({
        kind: piece.kind,
        name: piece.name,
        now: showPrice && piece.now ? captionAmount(piece.now) : null,
        was: showPrice && piece.was ? captionAmount(piece.was) : null,
        from: piece.varies ? (isAr ? "من" : "from") : null,
        percent: piece.percent ? `${piece.percent}%` : null,
        sizes:
          showSizes && piece.sizes
            ? `${piece.sizes.label} ${piece.sizes.values.join(" · ")}`
            : null,
        left: showSizes ? piece.left : null,
        inDeal: dealPlaces.includes(index),
        media: images[index] ?? null,
      })),
      slides,
      currency: currencySymbol,
      hook: deck.hook.trim(),
      eyebrow: words.eyebrow,
      title: deck.title.trim(),
      number: words.number,
      line: words.line,
      ends: words.ends,
      deal: deal
        ? {
            number: dealNumber(deal, lang, currencySymbol),
            words: dealWords(deal, lang, currencySymbol),
            note: dealNote(deal, lang),
          }
        : null,
      closing: deck.closing.trim(),
      words: {
        list: isAr ? "كل القطع بأسعارها" : "Every piece, priced",
        off: isAr ? "خصم" : "off",
      },
    };
  }, [
    active,
    pieces,
    deck.look,
    deck.hook,
    deck.title,
    deck.closing,
    showPrice,
    showSizes,
    images,
    slides,
    dealPlaces,
    currencySymbol,
    words,
    deal,
    lang,
    isAr,
  ]);

  /** The caption, once the store's way of saying "you" is known (`ask`). */
  const captionFor = useCallback(
    (ask: string) =>
      active && pieces.length > 0
        ? deckCaption({
            hook: deck.hook,
            title: deck.title,
            ...words,
            deal: deal ? dealWords(deal, lang, currencySymbol) : null,
            pieces,
            closing: deck.closing,
            ask,
            currency: currencySymbol,
            showSizes,
            showPrice,
            lang,
          })
        : null,
    [
      active,
      pieces,
      deck.title,
      deck.hook,
      deck.closing,
      words,
      deal,
      lang,
      currencySymbol,
      showSizes,
      showPrice,
    ],
  );

  const toggleDeckPiece = (id: string) => {
    if (pieceIds.includes(id)) {
      if (pieceIds.length > 1) changeDeck({ ids: pieceIds.filter((picked) => picked !== id) });
    } else if (pieceIds.length < DECK_MAX_PIECES) changeDeck({ ids: [...pieceIds, id] });
  };
  /** Moves a piece one place earlier (-1) or later (1). */
  const moveDeckPiece = (id: string, by: -1 | 1) => {
    const from = pieceIds.indexOf(id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= pieceIds.length) return;
    const next = [...pieceIds];
    [next[from], next[to]] = [next[to], next[from]];
    changeDeck({ ids: next });
  };
  const deckEndsAt = useMemo(
    () =>
      [...pieces.map((piece) => piece.endsAt), deal?.ends_at ?? null]
        .filter((at): at is string => Boolean(at))
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] ?? null,
    [pieces, deal],
  );

  return {
    deck,
    changeDeck,
    restoreDeck: (raw: unknown) => setDeck(readDeckSettings(raw)),
    deckSources: sources,
    deckSourceId: source?.id ?? null,
    deckPieces: pieces,
    deckPieceIds: pieceIds,
    deckHasDeal: Boolean(deal),
    deckSlideCount: slides.length,
    deckLineDefault: deckLine(numberedPieces(pieces), lang),
    deckEndsAt,
    /** Photos still on their way: slides exported now would miss them. */
    deckLoading: pending > 0,
    deckWithoutPhoto: failed + urls.filter((url) => !url).length,
    toggleDeckPiece,
    moveDeckPiece,
    offerDeckBase: offerDeck,
    captionFor,
  };
}
