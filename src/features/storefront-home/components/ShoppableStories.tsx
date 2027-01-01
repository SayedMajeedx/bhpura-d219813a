import { lazy, Suspense, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Play, ShoppingBag } from "lucide-react";
import { useStorefront, pickName } from "@/lib/storefront-context";
import { isCatalogMode } from "@/lib/storefront-mode";
import { trackProductEngagement } from "@/lib/storefront-tracking";
import { availabilityOf } from "@/lib/product-availability";
import type { ProductRow } from "@/lib/data/storefront";
import { shoppableStories, type ShoppableStory } from "@/lib/shoppable-stories";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ResponsiveImage } from "@/components/responsive-media";
import { ProductPhotoPlaceholder } from "@/components/storefront/ProductPhotoPlaceholder";
import { SectionHeading } from "./MerchandisingSection";

const QuickView = lazy(() =>
  import("@/components/storefront/QuickViewModal").then((m) => ({ default: m.QuickViewModal })),
);

function StoryPlayer({ story, name }: { story: ShoppableStory; name: string }) {
  const { t } = useStorefront();
  const [failed, setFailed] = useState(false);
  const reduceMotion =
    typeof window === "undefined" ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="relative mx-auto aspect-[9/16] max-h-[55dvh] w-full overflow-hidden rounded-xl bg-foreground/95">
      {failed ? (
        <div
          role="status"
          className="flex h-full items-center justify-center bg-muted p-4 text-center text-sm text-muted-foreground"
        >
          {t(
            "تعذر تشغيل الفيديو. يمكنك تصفح المنتج أدناه.",
            "Video could not play. You can still view the product below.",
          )}
        </div>
      ) : story.source.kind === "stream" ? (
        <iframe
          src={story.source.url}
          title={name}
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="no-referrer"
          className="size-full border-0"
        />
      ) : (
        <video
          src={story.source.url}
          poster={story.poster ?? undefined}
          aria-label={name}
          controls
          muted
          playsInline
          autoPlay={!reduceMotion}
          preload="metadata"
          onError={() => setFailed(true)}
          className="size-full object-contain"
        />
      )}
    </div>
  );
}

/** The home only draws posters. One player is mounted after a shopper explicitly opens a story. */
export function ShoppableStories({ products }: { products: readonly ProductRow[] }) {
  const { brand, settings, lang, t } = useStorefront();
  const stories = shoppableStories(products, brand.id);
  const [selected, setSelected] = useState<string | null>(null);
  const [quickId, setQuickId] = useState<string | null>(null);
  const storyIndex = stories.findIndex((story) => story.id === selected);
  const story = stories[storyIndex];
  const quickProduct = stories.find((s) => s.product.id === quickId)?.product;
  const catalog = isCatalogMode(settings);
  const PrevIcon = lang === "ar" ? ChevronRight : ChevronLeft;
  const NextIcon = lang === "ar" ? ChevronLeft : ChevronRight;
  if (!stories.length) return null;
  const engage = (product: ProductRow) => {
    void trackProductEngagement(brand.slug, product.id, "click");
  };

  return (
    <section
      className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8"
      aria-label={t("قصص قابلة للتسوق", "Shoppable stories")}
    >
      <SectionHeading fallbackAr="تسوّق بالفيديو" fallbackEn="Shop the stories" />
      <div
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:gap-4"
        dir={lang === "ar" ? "rtl" : "ltr"}
      >
        {stories.map((item) => {
          const name = pickName(lang, item.product);
          return (
            <Button
              key={item.id}
              variant="ghost"
              type="button"
              className="h-auto w-32 shrink-0 snap-start flex-col items-start gap-2 whitespace-normal rounded-xl p-0 text-start sm:w-40 lg:w-48"
              onClick={() => setSelected(item.id)}
              aria-label={t(`شاهد فيديو ${name}`, `Watch ${name}`)}
            >
              <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-muted">
                {item.poster ? (
                  <ResponsiveImage
                    src={item.poster}
                    preset="thumb"
                    sizes="(min-width: 1024px) 192px, (min-width: 640px) 160px, 128px"
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <ProductPhotoPlaceholder />
                )}
                <span className="absolute bottom-2 end-2 grid size-9 place-items-center rounded-full bg-background/90 text-foreground shadow-sm">
                  <Play className="size-4" aria-hidden />
                </span>
              </div>
              <span className="w-full line-clamp-2 break-words font-medium">{name}</span>
            </Button>
          );
        })}
      </div>
      {story && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
        >
          <DialogContent
            dir={lang === "ar" ? "rtl" : "ltr"}
            className="max-w-sm gap-3 rounded-xl p-4"
            closeLabel={t("إغلاق القصة", "Close story")}
          >
            <DialogTitle className="pe-12 text-start font-display">
              {pickName(lang, story.product)}
            </DialogTitle>
            <DialogDescription className="sr-only">
              {t(
                "شاهد فيديو المنتج واختر المنتج للتسوق.",
                "Watch the product video and choose the product to shop.",
              )}
            </DialogDescription>
            <StoryPlayer key={story.id} story={story} name={pickName(lang, story.product)} />
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="icon-touch"
                disabled={storyIndex === 0}
                aria-label={t("القصة السابقة", "Previous story")}
                onClick={() => setSelected(stories[storyIndex - 1]?.id ?? null)}
              >
                <PrevIcon aria-hidden />
              </Button>
              <span
                className="text-sm tabular-nums text-muted-foreground"
                dir="ltr"
                aria-live="polite"
              >
                {storyIndex + 1} / {stories.length}
              </span>
              <Button
                variant="outline"
                size="icon-touch"
                disabled={storyIndex === stories.length - 1}
                aria-label={t("القصة التالية", "Next story")}
                onClick={() => setSelected(stories[storyIndex + 1]?.id ?? null)}
              >
                <NextIcon aria-hidden />
              </Button>
            </div>
            {!catalog && availabilityOf(story.product, story.product.product_variants).sellable ? (
              <Button
                size="touch"
                onClick={() => {
                  engage(story.product);
                  setSelected(null);
                  setQuickId(story.product.id);
                }}
              >
                <ShoppingBag aria-hidden />
                {t("تسوّق المنتج", "Shop this product")}
              </Button>
            ) : null}
            <Button asChild size="touch" variant={catalog ? "default" : "outline"}>
              <Link
                to="/$slug/product/$id"
                params={{ slug: brand.slug, id: story.product.id }}
                onClick={() => {
                  engage(story.product);
                  setSelected(null);
                }}
              >
                {t("عرض المنتج", "View product")}
              </Link>
            </Button>
          </DialogContent>
        </Dialog>
      )}
      {quickProduct && !catalog && (
        <Suspense
          fallback={
            <p role="status" className="text-sm text-muted-foreground">
              {t("جاري فتح المنتج…", "Opening product…")}
            </p>
          }
        >
          <QuickView
            key={quickProduct.id}
            open
            product={{
              ...quickProduct,
              custom_fields: Array.isArray(quickProduct.custom_fields)
                ? quickProduct.custom_fields
                : null,
            }}
            brandSlug={brand.slug}
            onOpenChange={(open) => {
              if (!open) setQuickId(null);
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
