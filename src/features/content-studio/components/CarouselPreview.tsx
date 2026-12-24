import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GalleryHorizontal, Video } from "lucide-react";
import { TabsPill } from "@/components/motion/TabsPill";
import { Button } from "@/components/ui/button";
import { SegmentTab } from "@/components/ui/segment-tab";
import { SEGMENT_TRACK } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { FORMATS } from "@/features/content-studio/lib/studio-content";
import { loadStudioFonts } from "@/features/content-studio/engine/fonts";
import type { SceneData, StudioTemplate } from "@/features/content-studio/engine/scene";
import { TemplatePlayer } from "@/features/content-studio/components/TemplatePlayer";
import type { ContentStudio } from "@/features/content-studio/hooks/use-content-studio";

/** One finished slide, drawn as the export draws it. */
function SlideCanvas({
  template,
  buildScene,
  t,
  width,
  height,
  ready,
  label,
  className,
}: {
  template: StudioTemplate;
  buildScene: (width: number, height: number) => SceneData;
  t: number;
  width: number;
  height: number;
  /** Redrawn once the fonts are in. */
  ready: boolean;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const frame = requestAnimationFrame(() => template.render(ctx, t, buildScene(width, height)));
    return () => cancelAnimationFrame(frame);
  }, [template, buildScene, t, width, height, ready]);
  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("block h-auto w-full", className)}
    />
  );
}

/** A finger must travel this far across for a swipe, and more across than down. */
const SWIPE = 40;

/**
 * The carousel as a shopper goes through it: a slide at a time (its arrows, a swipe or the strip
 * under it), or as the video. The slide shown is the one a single image saves.
 */
export function CarouselPreview({ studio }: { studio: ContentStudio }) {
  const { isAr, activeTemplate, buildScene, format, setStillAt } = studio;
  const [asVideo, setAsVideo] = useState(false);
  const [chosen, setChosen] = useState(0);
  const [ready, setReady] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const { width: outW, height: outH } = FORMATS[format];

  useEffect(() => {
    let alive = true;
    void loadStudioFonts().then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const times = activeTemplate?.slideTimes?.(buildScene(outW, outH)) ?? [];
  const index = Math.min(chosen, Math.max(0, times.length - 1));
  const t = times[index] ?? 0;
  const still = useRef(setStillAt);
  still.current = setStillAt;
  useEffect(() => {
    if (!asVideo) still.current(t);
    return () => still.current(null);
  }, [asVideo, t]);

  if (!activeTemplate) return null;
  const go = (to: number) => {
    const next = Math.min(times.length - 1, Math.max(0, to));
    setChosen(next);
    // The strip follows, sideways only: the page stays where it is.
    const tile = strip.current?.children[next] as HTMLElement | undefined;
    const box = strip.current;
    if (tile && box) {
      const left = tile.offsetLeft - box.clientWidth / 2 + tile.clientWidth / 2;
      box.scrollTo?.({ left, behavior: "smooth" });
    }
  };
  // Reading order: in Arabic the next slide is to the left.
  const Back = isAr ? ChevronRight : ChevronLeft;
  const Next = isAr ? ChevronLeft : ChevronRight;
  const name = isAr ? activeTemplate.name.ar : activeTemplate.name.en;
  const small = 180;

  return (
    <div className="mx-auto max-w-[570px] space-y-3">
      <div
        role="group"
        aria-label={isAr ? "طريقة العرض" : "Preview as"}
        className={cn(SEGMENT_TRACK, "grid w-full grid-cols-2")}
      >
        <TabsPill />
        <SegmentTab active={!asVideo} aria-pressed={!asVideo} onClick={() => setAsVideo(false)}>
          <GalleryHorizontal className="size-3.5" aria-hidden="true" />
          {isAr ? "الشرائح" : "Slides"}
        </SegmentTab>
        <SegmentTab active={asVideo} aria-pressed={asVideo} onClick={() => setAsVideo(true)}>
          <Video className="size-3.5" aria-hidden="true" />
          {isAr ? "كفيديو" : "As a video"}
        </SegmentTab>
      </div>

      {asVideo ? (
        <TemplatePlayer
          template={activeTemplate}
          buildScene={buildScene}
          outW={outW}
          outH={outH}
          videoUrl={null}
          isAr={isAr}
          label={`${name} — ${isAr ? "معاينة" : "preview"}`}
          className="max-w-[570px]"
          frameClassName="rounded-[22px] shadow-2xl"
          onPausedAt={setStillAt}
        />
      ) : (
        <>
          <div
            className="relative touch-pan-y"
            onTouchStart={(event) => {
              const at = event.touches[0];
              touch.current = { x: at.clientX, y: at.clientY };
            }}
            onTouchEnd={(event) => {
              const from = touch.current;
              const to = event.changedTouches[0];
              touch.current = null;
              if (!from || !to) return;
              const dx = to.clientX - from.x;
              if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(to.clientY - from.y)) return;
              go(index + (dx < 0 !== isAr ? 1 : -1));
            }}
          >
            <div className="overflow-hidden rounded-[22px] shadow-2xl">
              <SlideCanvas
                template={activeTemplate}
                buildScene={buildScene}
                t={t}
                width={outW}
                height={outH}
                ready={ready}
                label={
                  isAr
                    ? `${name}، الشريحة ${index + 1} من ${times.length}`
                    : `${name}, slide ${index + 1} of ${times.length}`
                }
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              aria-label={isAr ? "الشريحة السابقة" : "Previous slide"}
              className="absolute start-2 top-1/2 size-11 -translate-y-1/2 rounded-full shadow-md"
            >
              <Back />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              onClick={() => go(index + 1)}
              disabled={index >= times.length - 1}
              aria-label={isAr ? "الشريحة التالية" : "Next slide"}
              className="absolute end-2 top-1/2 size-11 -translate-y-1/2 rounded-full shadow-md"
            >
              <Next />
            </Button>
          </div>
          <div
            ref={strip}
            className="relative flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label={isAr ? "كل الشرائح" : "All slides"}
          >
            {times.map((time, place) => (
              <button
                key={place}
                type="button"
                onClick={() => go(place)}
                aria-pressed={place === index}
                aria-label={isAr ? `الشريحة ${place + 1}` : `Slide ${place + 1}`}
                className={cn(
                  "w-16 shrink-0 cursor-pointer snap-start overflow-hidden rounded-lg border-2 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  place === index ? "border-primary" : "border-transparent hover:border-border",
                )}
              >
                <SlideCanvas
                  template={activeTemplate}
                  buildScene={buildScene}
                  t={time}
                  width={small}
                  height={Math.round((small * outH) / outW)}
                  ready={ready}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
