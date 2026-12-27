import { useMemo, useState, type ReactNode } from "react";
import { Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TabsPill } from "@/components/motion/TabsPill";
import { SegmentTab } from "@/components/ui/segment-tab";
import { SEGMENT_TRACK } from "@/components/ui/segmented";
import { countOf } from "@/lib/arabic-count";
import { cn } from "@/lib/utils";
import type { DeckLook } from "@/features/content-studio/engine/offer-deck";
import {
  DECK_LOOKS,
  DECK_MAX_PIECES,
  DECK_TEXT_MAX,
  type DeckSettings,
} from "@/features/content-studio/lib/offer-carousel";
import { offerCarousel, slideTime } from "@/features/content-studio/templates/offer-carousel";
import { DeckPieceList } from "@/features/content-studio/components/DeckPieceList";
import { SwitchRow } from "@/features/content-studio/components/MomentPanel";
import { ProductTileGrid } from "@/features/content-studio/components/ProductTileGrid";
import { TemplateThumb } from "@/features/content-studio/components/TemplateThumb";
import type { ContentStudio } from "@/features/content-studio/hooks/use-content-studio";
import { editorialHookIdeas } from "@/features/content-studio/lib/hook-ideas";
import { CAPTION_VOICES } from "@/features/content-studio/lib/studio-caption";

const LOOK_NAMES: Record<DeckLook, { ar: string; en: string }> = {
  boutique: { ar: "بوتيك", en: "Boutique" },
  gallery: { ar: "معرض", en: "Gallery" },
  tag: { ar: "بطاقة السعر", en: "Price tag" },
  magazine: { ar: "مجلة", en: "Magazine" },
};

/** One of a set to choose from, the chosen one in the store's colour. */
function ChoiceCard({
  chosen,
  onChoose,
  className,
  children,
}: {
  chosen: boolean;
  onChoose: () => void;
  className: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={chosen}
      onClick={onChoose}
      className={cn(
        "cursor-pointer rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-ring",
        chosen
          ? "border-primary bg-primary/[0.06] ring-1 ring-primary"
          : "border-border bg-card/60 hover:border-primary/40",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The first of the slides that show pieces, for a look's miniature. */
const firstPiecesTime = (slides: ReadonlyArray<{ kind: string }>) =>
  slideTime(
    Math.max(
      0,
      slides.findIndex((slide) => slide.kind === "pieces"),
    ),
  );

/** The offers carousel's three choices: which offer, which design, and which pieces. */
export function OfferCarouselPanel({ studio }: { studio: ContentStudio }) {
  const {
    isAr,
    products,
    buildScene,
    deck,
    changeDeck,
    deckSources,
    deckSourceId,
    deckPieces,
    deckPieceIds,
    deckSlideCount,
    toggleDeckPiece,
  } = studio;
  const [adding, setAdding] = useState(false);
  const lang = isAr ? "ar" : "en";
  // Each look in miniature, with the store's own pieces.
  const looks = useMemo(
    () =>
      DECK_LOOKS.map((look) => ({
        look,
        scene: (width: number, height: number) => {
          const scene = buildScene(width, height);
          return {
            ...scene,
            format: "portrait" as const,
            offerDeck: scene.offerDeck ? { ...scene.offerDeck, look } : null,
          };
        },
      })),
    [buildScene],
  );
  const slides = buildScene(1, 1).offerDeck?.slides ?? [];
  const posterTime = firstPiecesTime(slides);
  const template = useMemo(() => ({ ...offerCarousel, posterTime }), [posterTime]);
  const full = deckPieceIds.length >= DECK_MAX_PIECES;

  return (
    <div className="min-w-0 space-y-5">
      {deckSources.length > 0 && (
        <div className="space-y-2">
          <Label id="deck-source-label" className="text-xs font-bold text-foreground">
            {isAr ? "أي عرض؟" : "Which offer?"}
          </Label>
          <div role="radiogroup" aria-labelledby="deck-source-label" className="grid gap-2">
            {deckSources.map((source) => {
              const chosen = source.id === deckSourceId;
              return (
                <ChoiceCard
                  key={source.id}
                  chosen={chosen}
                  onChoose={() => changeDeck({ source: source.id, ids: null })}
                  className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-start"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-xs font-bold text-foreground">
                      {source.label}
                    </span>
                    {source.detail && (
                      <span className="block break-words text-xs text-muted-foreground">
                        {source.detail}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                    {countOf(source.productIds.length, "piece", lang)}
                  </span>
                </ChoiceCard>
              );
            })}
          </div>
        </div>
      )}

      {deckPieces.length > 0 && (
        <div className="space-y-2">
          <Label id="deck-look-label" className="text-xs font-bold text-foreground">
            {isAr ? "التصميم" : "Design"}
          </Label>
          <div
            role="radiogroup"
            aria-labelledby="deck-look-label"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {looks.map(({ look, scene }) => {
              const chosen = deck.look === look;
              return (
                <ChoiceCard
                  key={look}
                  chosen={chosen}
                  onChoose={() => changeDeck({ look })}
                  className="min-w-0 p-1.5 text-center"
                >
                  <span className="block overflow-hidden rounded-lg bg-muted">
                    <TemplateThumb template={template} scene={scene} playing={false} />
                  </span>
                  <span className="mt-1.5 block text-xs font-bold text-foreground">
                    {LOOK_NAMES[look][lang]}
                  </span>
                </ChoiceCard>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="deck-pieces-label" className="text-xs font-bold text-foreground">
            {isAr ? "القطع" : "Pieces"}{" "}
            <span className="font-medium text-muted-foreground">
              {isAr
                ? `${countOf(deckPieces.length, "piece", "ar")} في ${countOf(deckSlideCount, "slide", "ar")}`
                : `${countOf(deckPieces.length, "piece", "en")} on ${countOf(deckSlideCount, "slide", "en")}`}
            </span>
          </h3>
          <div className="flex items-center gap-1">
            {deck.ids && deckSources.length > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => changeDeck({ ids: null })}
                className="gap-1.5 text-xs"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {isAr ? "قطع العرض" : "The offer's pieces"}
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={adding}
              onClick={() => setAdding((value) => !value)}
              className="gap-1.5 text-xs"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {adding ? (isAr ? "تم" : "Done") : isAr ? "إضافة" : "Add"}
            </Button>
          </div>
        </div>
        {adding ? (
          <>
            <ProductTileGrid
              products={products}
              pickedIds={deckPieceIds}
              isAr={isAr}
              labelledBy="deck-pieces-label"
              isLocked={(picked) => (picked ? deckPieceIds.length <= 1 : full)}
              onToggle={toggleDeckPiece}
            />
            {full && (
              <p role="status" className="text-xs text-muted-foreground">
                {isAr
                  ? `وصلت إلى ${DECK_MAX_PIECES} قطعة، وهو الحد في كاروسيل واحد.`
                  : `That's ${DECK_MAX_PIECES}, the most one carousel takes.`}
              </p>
            )}
          </>
        ) : (
          <DeckPieceList studio={studio} />
        )}
      </div>
    </div>
  );
}

const PER_SLIDE: ReadonlyArray<{ value: DeckSettings["perSlide"]; ar: string; en: string }> = [
  { value: "auto", ar: "تلقائي", en: "Automatic" },
  { value: 1, ar: "قطعة", en: "One" },
  { value: 2, ar: "قطعتين", en: "Two" },
];

/** The carousel's words, and which slides it has. */
export function OfferCarouselWords({ studio }: { studio: ContentStudio }) {
  const {
    isAr,
    deck,
    changeDeck,
    deckHasDeal,
    deckLineDefault,
    deckPieces,
    captionVoice,
    setCaptionVoice,
  } = studio;
  const ideas = editorialHookIdeas(isAr ? "ar" : "en", captionVoice);
  const field = (
    key: "hook" | "title" | "line" | "closing",
    label: string,
    placeholder: string,
    hint?: string,
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`deck-${key}`} className="text-xs font-bold text-foreground">
        {label}
      </Label>
      <Input
        id={`deck-${key}`}
        dir="auto"
        value={deck[key]}
        maxLength={DECK_TEXT_MAX[key]}
        placeholder={placeholder}
        onChange={(event) => changeDeck({ [key]: event.target.value })}
        className="h-10 rounded-xl text-xs"
      />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return (
    <div className="space-y-4">
      {field(
        "hook",
        isAr ? "هوك الصفحة الأولى (اختياري)" : "First-slide hook (optional)",
        ideas[0],
        isAr
          ? "ابدأ بفكرة أو سؤال. تفاصيل العرض تظهر في الصفحة الثانية، مو الأولى."
          : "Start with a question or idea. The actual offer is revealed on slide two, not the cover.",
      )}
      {isAr && (
        <fieldset className="space-y-1.5">
          <legend className="text-xs font-bold text-foreground">أسلوب مخاطبة العملاء</legend>
          <div className="flex flex-wrap gap-2">
            {CAPTION_VOICES.map((voice) => (
              <Button
                key={voice.id}
                type="button"
                size="sm"
                variant={captionVoice === voice.id ? "default" : "outline"}
                aria-pressed={captionVoice === voice.id}
                onClick={() => setCaptionVoice(voice.id)}
              >
                {voice.label}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="space-y-1.5">
        <legend className="text-xs font-bold text-foreground">
          {isAr ? "أفكار للهوك" : "Hook ideas"}
        </legend>
        <div className="grid gap-1.5">
          {ideas.map((idea) => (
            <Button
              key={idea}
              type="button"
              size="sm"
              variant="outline"
              className="h-auto min-h-11 justify-start whitespace-normal text-start text-xs"
              aria-pressed={deck.hook === idea}
              onClick={() => changeDeck({ hook: idea })}
            >
              {idea}
            </Button>
          ))}
        </div>
      </fieldset>
      {field(
        "title",
        deck.hook.trim()
          ? isAr
            ? "جملة ربط العرض بالهوك"
            : "Offer reveal words"
          : isAr
            ? "جملة الغلاف"
            : "Cover words",
        isAr ? "فاضي: يظهر رقم العرض كبير" : "Empty: the offer's number is set large",
      )}
      {field("line", isAr ? "السطر تحتها" : "The line under them", deckLineDefault)}
      {field(
        "closing",
        isAr ? "سطر في آخر شريحة" : "A line on the last slide",
        isAr ? "مثال: القطع متوفرة في فرع الرفاع" : "e.g. Try them on at our Riffa branch",
      )}
      <div className="space-y-2">
        <Label id="deck-per-slide" className="text-xs font-bold text-foreground">
          {isAr ? "كم قطعة في الشريحة" : "Pieces on a slide"}
        </Label>
        <div
          role="group"
          aria-labelledby="deck-per-slide"
          className={cn(SEGMENT_TRACK, "grid w-full grid-cols-3")}
        >
          <TabsPill />
          {PER_SLIDE.map((option) => (
            <SegmentTab
              key={option.value}
              active={deck.perSlide === option.value}
              aria-pressed={deck.perSlide === option.value}
              onClick={() => changeDeck({ perSlide: option.value })}
            >
              {isAr ? option.ar : option.en}
            </SegmentTab>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        {deckHasDeal && (
          <SwitchRow
            id="deck-deal"
            label={isAr ? "شريحة للعرض الإضافي" : "The deal's own slide"}
            checked={deck.showDeal}
            onChange={(showDeal) => changeDeck({ showDeal })}
          />
        )}
        {deckPieces.length >= 3 && (
          <SwitchRow
            id="deck-list"
            label={isAr ? "شريحة كل الأسعار" : "Every price on one slide"}
            checked={deck.showList}
            onChange={(showList) => changeDeck({ showList })}
          />
        )}
        <SwitchRow
          id="deck-order"
          label={isAr ? "شريحة طريقة الطلب" : "How to order slide"}
          checked={deck.showOrder}
          onChange={(showOrder) => changeDeck({ showOrder })}
        />
        <SwitchRow
          id="deck-sizes"
          label={isAr ? "المقاسات الجاهزة وآخر القطع" : "Ready sizes and last pieces"}
          checked={deck.showSizes}
          onChange={(showSizes) => changeDeck({ showSizes })}
        />
      </div>
    </div>
  );
}
