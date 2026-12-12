import { useEffect, useRef, useState } from "react";
import { ResponsiveImage } from "@/components/responsive-media";
import {
  PEEK_AFTER_MS,
  claimCardPeek,
  noteCardSwiped,
  photosToDraw,
  slideAt,
} from "@/lib/card-photos";
import { useSeenAndIdle } from "@/components/storefront/use-seen-idle";

/** The width a card's photo is drawn at, for the browser's choice of file. */
const CARD_SIZES =
  "(min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw";

const decodeThen = (img: HTMLImageElement, then: () => void) => {
  void (img.decode ? img.decode().then(then, then) : then());
};

/**
 * A product card's photos (rules in src/lib/card-photos.ts and src/lib/card-hover.ts). On a
 * phone or a tablet (`canHover` false) a finger swipes them, one a swipe, with lines under the
 * photo saying which; the next one is fetched once the card is seen and the browser idle, and
 * the first card with photos to swipe moves a little and back once a visit, so the shopper knows.
 * On a laptop a mouse's rest fades the second photo in over the first (`hover`). The photo shown
 * is marked (`data-current-photo`, `data-photo-url`) for the product page to open on it.
 */
export function CardPhotos({
  photos,
  hoverPhoto,
  hover,
  canHover,
  alt,
  swipeable,
}: {
  photos: string[];
  /** The laptop's photo on a rest; null when the store turned it off or there is none. */
  hoverPhoto: string | null;
  hover: { hovered: boolean; warm: boolean };
  canHover: boolean | null;
  alt: string;
  /** False for a sold-out piece, whose photo sits under its notice. */
  swipeable: boolean;
}) {
  const swipe = swipeable && canHover === false && photos.length > 1;
  const trackRef = useRef<HTMLDivElement>(null);
  const warm = useSeenAndIdle(trackRef, swipe);
  const [shown, setShown] = useState(0);
  const [furthest, setFurthest] = useState<number | null>(null);
  const [secondReady, setSecondReady] = useState(false);
  const [peek, setPeek] = useState(false);
  const [hoverReady, setHoverReady] = useState<string | null>(null);
  const frame = useRef<number | null>(null);
  const drawn = swipe ? photosToDraw(photos.length, warm, furthest) : 1;
  const hoverShown = !swipe && Boolean(hoverPhoto) && hover.hovered && hoverReady === hoverPhoto;

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  // The hint: once the second photo is ready and the card has rested in view, if no other card
  // has hinted this visit and the shopper has not swiped one.
  useEffect(() => {
    const node = trackRef.current;
    if (!swipe || !secondReady || furthest !== null || !node) return;
    if (typeof IntersectionObserver === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (timer) clearTimeout(timer);
        timer = null;
        if (!entry?.isIntersecting) return;
        timer = setTimeout(() => {
          observer.disconnect();
          const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
          let storage: Storage | null = null;
          try {
            storage = window.sessionStorage;
          } catch {
            storage = null;
          }
          if (claimCardPeek(storage, reduced)) setPeek(true);
        }, PEEK_AFTER_MS);
      },
      { threshold: 0.75 },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [swipe, secondReady, furthest]);

  const onScroll = () => {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const node = trackRef.current;
      if (!node) return;
      const at = slideAt(node.scrollLeft, node.clientWidth, photos.length);
      noteCardSwiped();
      setPeek(false);
      setShown(at);
      setFurthest((reached) => Math.max(reached ?? 0, at));
    });
  };

  return (
    <>
      <div
        ref={trackRef}
        data-peek={peek || undefined}
        onScroll={swipe ? onScroll : undefined}
        onAnimationEnd={(event) => {
          if (event.animationName === "sf-card-peek") setPeek(false);
        }}
        className={
          swipe
            ? "sf-card-track flex size-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain scrollbar-none"
            : "size-full"
        }
      >
        {photos.slice(0, swipe ? photos.length : 1).map((url, i) => (
          <div
            key={url}
            className={swipe ? "size-full shrink-0 snap-start snap-always bg-muted" : "size-full"}
          >
            {i === 0 ? (
              <ResponsiveImage
                src={url}
                preset="card"
                sizes={CARD_SIZES}
                alt={alt}
                data-photo-url={url}
                data-current-photo={swipe ? shown === 0 : !hoverShown}
                className={`size-full object-cover transition-[scale] duration-(--motion-linger) ease-(--motion-ease-smooth) ${hoverPhoto ? "" : "group-data-hover:scale-[1.025]"}`}
                loading="lazy"
                decoding="async"
                quality={78}
              />
            ) : (
              i < drawn && (
                <ResponsiveImage
                  src={url}
                  preset="card"
                  sizes={CARD_SIZES}
                  alt=""
                  aria-hidden="true"
                  data-photo-url={url}
                  data-current-photo={shown === i}
                  className="size-full object-cover"
                  // The second is fetched ahead, quietly; the rest when a swipe is on its way.
                  fetchPriority={furthest === null ? "low" : "auto"}
                  loading="eager"
                  decoding="async"
                  quality={78}
                  onLoad={
                    i === 1
                      ? (event) => decodeThen(event.currentTarget, () => setSecondReady(true))
                      : undefined
                  }
                />
              )
            )}
          </div>
        ))}
      </div>

      {/* A laptop's second photo: fetched ahead (`hover.warm`), shown once decoded and the mouse
          has rested. */}
      {!swipe && hoverPhoto && hover.warm && (
        <ResponsiveImage
          src={hoverPhoto}
          preset="card"
          sizes={CARD_SIZES}
          alt=""
          aria-hidden="true"
          data-photo-url={hoverPhoto}
          data-current-photo={hoverShown}
          data-shown={hoverShown}
          className="sf-hover-photo absolute inset-0 size-full object-cover"
          fadeInOnLoad={false}
          fetchPriority="low"
          loading="eager"
          decoding="async"
          quality={78}
          onLoad={(event) => decodeThen(event.currentTarget, () => setHoverReady(hoverPhoto))}
        />
      )}

      {/* Where the shopper is among the photos: a line for the one shown, a dot for each other. */}
      {swipe && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-2.5 z-10 flex justify-center"
        >
          <div className="flex items-center gap-1 rounded-full bg-foreground/20 px-1.5 py-1 backdrop-blur-xs">
            {photos.map((url, i) => (
              <span
                key={url}
                data-photo-line={i === shown ? "shown" : undefined}
                className={`h-1 rounded-full transition-[width,background-color] duration-(--motion-fast) ease-(--motion-ease-smooth) ${
                  i === shown ? "w-3.5 bg-background" : "w-1 bg-background/60"
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
