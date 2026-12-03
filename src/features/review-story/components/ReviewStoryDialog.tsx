import { useMemo, useRef } from "react";
import {
  Check,
  Film,
  Image as ImageIcon,
  MessageCircleWarning,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogBody, AppDialogHeader } from "@/components/ui/app-dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { OrderReviewAdminRow } from "@/lib/order-reviews";
import { TemplatePlayer } from "@/features/content-studio/components/TemplatePlayer";
import { reviewStory } from "@/features/review-story/templates/review-story";
import { useReviewStory } from "@/features/review-story/hooks/use-review-story";
import { ReviewStoryActions } from "@/features/review-story/components/ReviewStoryActions";
import { ReviewStoryOptions } from "@/features/review-story/components/ReviewStoryOptions";
import {
  STORY_HEIGHT,
  STORY_LOOKS,
  STORY_WIDTH,
  storyPalette,
  type ProductMediaItem,
  type StoreReviews,
  type StoryLook,
} from "@/features/review-story/lib/review-story";

const LOOK_NAMES: Record<StoryLook, { ar: string; en: string }> = {
  paper: { ar: "ورق", en: "Paper" },
  white: { ar: "أبيض", en: "White" },
  night: { ar: "ليل بلون متجرك", en: "Night, in your colour" },
};

export type { ProductMediaItem };

// Stable empty lists: a fresh [] each render would re-run the reset on every render.
const NO_IMAGES: string[] = [];
const NO_MEDIA: ProductMediaItem[] = [];

type ReviewStoryDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  review: OrderReviewAdminRow | null;
  brandName: string;
  brandColor?: string | null;
  logoUrl?: string | null;
  isAr: boolean;
  /** When the order reached the customer (delivered, else completed). */
  receivedAt?: string | null;
  /** The order's one piece, when it has only one. */
  orderPiece?: string | null;
  /** The store's reviews as a whole, from the Reviews page. */
  storeReviews?: StoreReviews | null;
  productImages?: string[];
  productMedia?: ProductMediaItem[];
  brandPhone?: string | null;
  brandInstagram?: string | null;
};

/**
 * Turns a customer review into an Instagram story: the piece whole in a gold
 * frame (photo or video), the stars, the customer's own words as a quote with
 * their first name, and the facts that make it believable. The story
 * animates; it downloads as an MP4 or a still.
 */
export function ReviewStoryDialog({
  open,
  onOpenChange,
  review,
  brandName,
  brandColor,
  logoUrl,
  isAr,
  receivedAt,
  orderPiece,
  storeReviews,
  productImages = NO_IMAGES,
  productMedia = NO_MEDIA,
  brandPhone,
  brandInstagram,
}: ReviewStoryDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const story = useReviewStory({
    open,
    review,
    brandName,
    brandColor,
    logoUrl,
    isAr,
    receivedAt,
    orderPiece,
    storeReviews,
    productImages,
    productMedia,
    brandPhone,
    brandInstagram,
  });
  const {
    look,
    setLook,
    primary,
    availableMedia,
    selectedMedia,
    setSelectedMedia,
    handleFileUpload,
  } = story;

  // Each look's own paints, as the story draws them: its ground, its ink and its gold.
  const templates = useMemo(
    () =>
      STORY_LOOKS.map((id) => {
        const palette = storyPalette(id, primary);
        return {
          id,
          label: LOOK_NAMES[id][isAr ? "ar" : "en"],
          colors: [palette.ground[0], palette.ink, palette.metal],
        };
      }),
    [isAr, primary],
  );

  if (!review) return null;

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      kind="task"
      size="xl"
      dir={isAr ? "rtl" : "ltr"}
    >
      <AppDialogHeader
        icon={<Sparkles />}
        title={isAr ? "ستوري التقييم" : "Review story"}
        description={
          isAr
            ? "كلام العميل كما كتبه، مع القطعة كاملة، ومتى كتبه، وعدد تقييمات متجرك الحقيقي."
            : "The customer's words as written, with the piece whole, when they wrote it and your store's real review count."
        }
      />
      <AppDialogBody className="space-y-0 p-0 sm:p-0">
        {/* The settings scroll with the body; the preview stays beside them on a laptop. */}
        <div className="grid lg:grid-cols-[minmax(0,1fr)_390px]">
          <section className="order-2 min-w-0 p-5 sm:p-7 lg:order-1">
            <div className="space-y-6">
              {/* Template Selection */}
              <div className="space-y-2.5">
                <Label>{isAr ? "الخلفية" : "Ground"}</Label>
                <div className="grid grid-cols-3 gap-2">
                  {templates.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setLook(item.id)}
                      className={cn(
                        "relative flex min-h-20 flex-col items-start justify-between rounded-xl border p-3 text-start transition",
                        look === item.id
                          ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                          : "border-border hover:border-primary/30",
                      )}
                    >
                      <span className="flex gap-1.5">
                        {item.colors.map((color) => (
                          <span
                            key={color}
                            className="size-4 rounded-full border border-black/10"
                            style={{ backgroundColor: color }}
                          />
                        ))}
                      </span>
                      <span className="text-xs font-semibold">{item.label}</span>
                      {look === item.id && (
                        <span className="absolute end-2 top-2 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3" />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Product Media Selector / Uploader (Images & Videos) */}
              <div className="space-y-2.5 rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2">
                    {selectedMedia?.type === "video" ? (
                      <Film className="size-4 text-primary" />
                    ) : (
                      <ImageIcon className="size-4 text-primary" />
                    )}
                    {isAr
                      ? "وسائط المنتج (صورة أو فيديو داخل الإطار)"
                      : "Product media (photo or video)"}
                  </Label>
                  {selectedMedia && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1 text-xs text-destructive hover:bg-destructive/10"
                      onClick={() => setSelectedMedia(null)}
                    >
                      <Trash2 className="size-3.5" />
                      {isAr ? "إزالة الوسائط" : "Remove"}
                    </Button>
                  )}
                </div>

                {/* Order Product Media thumbnails if any */}
                {availableMedia.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs text-muted-foreground">
                      {isAr
                        ? "الوسائط المتوفرة في الطلب (اضغط للاختيار):"
                        : "Media detected from the order (click to select):"}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {availableMedia.map((m, idx) => (
                        <button
                          key={m.url + idx}
                          type="button"
                          onClick={() => setSelectedMedia(m)}
                          className={cn(
                            "relative size-14 overflow-hidden rounded-lg border-2 transition",
                            selectedMedia?.url === m.url
                              ? "border-primary ring-2 ring-primary/20"
                              : "border-border opacity-70 hover:opacity-100",
                          )}
                        >
                          {m.type === "video" ? (
                            <div className="flex size-full items-center justify-center bg-zinc-900 text-white">
                              <Video className="size-5" />
                            </div>
                          ) : (
                            <img
                              src={m.url}
                              alt="product"
                              className="size-full object-cover"
                              crossOrigin="anonymous"
                            />
                          )}
                          {m.type === "video" && (
                            <span className="absolute bottom-1 end-1 rounded bg-black/60 px-1 py-0.5 text-xs font-bold text-white">
                              {isAr ? "فيديو" : "Video"}
                            </span>
                          )}
                          {selectedMedia?.url === m.url && (
                            <span className="absolute inset-0 grid place-items-center bg-black/20 text-white">
                              <Check className="size-4 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Upload custom image or video */}
                <div>
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*,video/*"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 w-full gap-2 border-dashed"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload className="size-4" />
                    {selectedMedia
                      ? isAr
                        ? "رفع صورة أو فيديو بديل من جهازك"
                        : "Upload a different photo or video"
                      : isAr
                        ? "رفع صورة أو مقطع فيديو من جهازك"
                        : "Upload photo or video"}
                  </Button>
                </div>
              </div>

              <ReviewStoryOptions
                story={story}
                review={review}
                isAr={isAr}
                receivedAt={receivedAt}
              />

              <div className="space-y-2">
                <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs leading-5">
                  <MessageCircleWarning className="mt-0.5 size-4 shrink-0 text-warning" />
                  {isAr
                    ? "قبل النشر على إنستقرام خذ موافقة العميل: موافقته على عرض تقييمه في المتجر لا تشمل إنستقرام."
                    : "Ask the customer before posting on Instagram: agreeing to show the review on the store does not cover Instagram."}
                </p>
                <p className="flex items-start gap-2 rounded-xl bg-success/10 p-3 text-xs leading-5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                  {isAr
                    ? "آمن للنشر: لا يظهر رقم الطلب ولا رقم العميل ولا كود الخصم، ولا كلمة لم يكتبها."
                    : "Safe to publish: no order number, customer phone or reward code, and no word they did not write."}
                </p>
              </div>

              {/* Downloads: the animated story (MP4) and a still (PNG) */}
              <ReviewStoryActions story={story} isAr={isAr} />
            </div>
          </section>

          {/* Live preview: the same renderer as the downloads */}
          <aside className="order-1 flex flex-col items-center justify-center border-b bg-muted/35 p-5 lg:sticky lg:top-0 lg:order-2 lg:self-start lg:border-b-0 lg:border-s">
            <div className="w-full max-w-[170px] sm:max-w-[230px] lg:max-w-[290px]">
              <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  {selectedMedia?.type === "video" ? (
                    <Film className="size-3.5 text-primary" />
                  ) : (
                    <ImageIcon className="size-3.5" />
                  )}
                  {isAr ? "معاينة متحركة" : "Animated preview"}
                </span>
                <span dir="ltr">1080 × 1920</span>
              </div>
              <TemplatePlayer
                template={reviewStory}
                buildScene={story.buildScene}
                outW={STORY_WIDTH}
                outH={STORY_HEIGHT}
                videoUrl={selectedMedia?.type === "video" ? selectedMedia.url : null}
                isAr={isAr}
                label={isAr ? "معاينة ستوري تقييم العميل" : "Customer review story preview"}
                frameClassName="rounded-xl bg-white shadow-2xl ring-1 ring-black/10"
                onPausedAt={story.setStillAt}
              />
            </div>
          </aside>
        </div>
      </AppDialogBody>
    </AppDialog>
  );
}
