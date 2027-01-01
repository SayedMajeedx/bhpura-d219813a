import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { storySource, STORY_LIMIT } from "@/lib/shoppable-stories";
import { Plus, Trash2, Loader2, ChevronLeft, ChevronRight } from "lucide-react";
import { OptimizedVideo, ResponsiveImage } from "@/components/responsive-media";

import type { ProductForm } from "@/features/inventory/lib/product-form";

/** The product's photos and videos, under its name in the editor: the first is its card's. */
export function ProductMediaTab({
  isAr,
  form,
  uploading,
  photoProgress = null,
  handleFilesPicked,
  removeMedia,
  moveMedia,
  onStoryChange,
}: {
  isAr: boolean;
  form: ProductForm;
  uploading: boolean;
  /** A batch of photos going up: how many of how many. */
  photoProgress?: { done: number; total: number } | null;
  /** Every file picked or dropped at once, in order. */
  handleFilesPicked: (files: File[]) => Promise<void>;
  removeMedia: (index: number) => void;
  moveMedia: (index: number, direction: -1 | 1) => void;
  onStoryChange?: (index: number, published: boolean) => void;
}) {
  // A laptop can drop photos and videos straight on the add box.
  const [dragging, setDragging] = useState(false);
  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      <div className="p-4 rounded-xl border border-border bg-secondary/10">
        <Label className="text-sm font-bold text-foreground">
          {isAr ? "الصور والفيديو" : "Photos and videos"}
        </Label>
        <p className="text-xs text-muted-foreground mt-1 mb-4">
          {isAr
            ? "اختر عدة صور وفيديوهات معًا. الصورة الأولى هي ما يظهر على بطاقة المنتج، ورتّبها بالأسهم."
            : "Pick several photos and videos at once. The first one is what shows on the product's card; reorder them with the arrows."}
        </p>
        {/* Columns follow the room the editor has (not the screen's width): a card never gets
            narrower than its action row needs. */}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-4">
          {form.media.map((m, i) => (
            <div
              key={i}
              className="relative flex flex-col rounded-xl border border-border bg-card overflow-hidden shadow-sm group"
            >
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-black/90">
                {m.type === "video" ? (
                  <div className="relative w-full h-full">
                    <OptimizedVideo
                      src={m.stream_iframe_url ? undefined : m.url}
                      streamIframeUrl={m.stream_iframe_url}
                      poster={m.poster_url ?? m.url}
                      className="h-full w-full object-cover"
                      wrapperClassName="h-full w-full overflow-hidden"
                    />
                    <div className="absolute inset-0 bg-black/30 pointer-events-none flex items-center justify-center">
                      <div className="h-9 w-9 rounded-full bg-white/90 text-black flex items-center justify-center text-xs font-bold shadow-md">
                        ▶
                      </div>
                    </div>
                  </div>
                ) : (
                  <ResponsiveImage
                    src={m.url}
                    preset="thumb"
                    sizes="160px"
                    alt=""
                    className="w-full h-full object-cover"
                  />
                )}
                <span className="absolute top-2 start-2 bg-black/80 text-white text-xs font-bold px-2 py-0.5 rounded shadow">
                  {m.type === "video" ? (isAr ? "فيديو" : "Video") : isAr ? "صورة" : "Image"}
                </span>
                {i === 0 && (
                  <span className="absolute top-2 end-2 bg-primary text-primary-foreground text-xs font-bold px-2 py-0.5 rounded shadow">
                    {isAr ? "الغلاف" : "Cover"}
                  </span>
                )}
              </div>
              <div className="p-2 bg-muted/30 border-t border-border flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={i === 0}
                    onClick={(e) => {
                      e.preventDefault();
                      moveMedia(i, -1);
                    }}
                    className="h-7 w-7 rounded-md p-0 text-muted-foreground hover:text-foreground"
                    title={isAr ? "تقديم" : "Move earlier"}
                    aria-label={isAr ? "تقديم" : "Move earlier"}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={i === form.media.length - 1}
                    onClick={(e) => {
                      e.preventDefault();
                      moveMedia(i, 1);
                    }}
                    className="h-7 w-7 rounded-md p-0 text-muted-foreground hover:text-foreground"
                    title={isAr ? "تأخير" : "Move later"}
                    aria-label={isAr ? "تأخير" : "Move later"}
                  >
                    <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
                  </Button>
                </div>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="h-7 px-2.5 text-xs font-bold gap-1 shadow-none"
                  onClick={(e) => {
                    e.preventDefault();
                    removeMedia(i);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{isAr ? "حذف" : "Delete"}</span>
                </Button>
              </div>
              {m.type === "video" && onStoryChange && (
                <div className="space-y-1 border-t border-border p-3">
                  <label className="flex min-h-9 items-center gap-2 text-xs font-medium">
                    <Checkbox
                      checked={m.show_in_stories === true}
                      disabled={!storySource(m) && m.show_in_stories !== true}
                      onCheckedChange={(checked) => onStoryChange(i, checked === true)}
                    />
                    {isAr ? "عرض في قصص المتجر" : "Show in store stories"}
                  </label>
                  <p className="text-xs text-muted-foreground">
                    {!storySource(m)
                      ? isAr
                        ? "يلزم فيديو صالح للنشر."
                        : "A supported video is required."
                      : isAr
                        ? `يظهر عند نشر المنتج، بحد ${STORY_LIMIT} قصة حسب أحدث المنتجات أولاً.`
                        : `Visible products only, up to ${STORY_LIMIT} stories, newest products first.`}
                  </p>
                </div>
              )}
            </div>
          ))}
          {/* With no photo yet it is a short strip, so the price is still in view on a phone; beside
              photos it takes their shape. */}
          <label
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes("Files")) return;
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const files = Array.from(e.dataTransfer.files ?? []);
              if (files.length > 0) void handleFilesPicked(files);
            }}
            className={`relative ${form.media.length === 0 ? "col-span-full min-h-28" : "aspect-[3/4]"} rounded-xl border-2 border-dashed ${dragging ? "border-primary bg-primary/5" : "border-border bg-muted/20"} hover:border-primary/60 hover:bg-primary/5 flex flex-col items-center justify-center gap-2 p-4 text-center cursor-pointer transition shadow-sm touch-manipulation group`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="text-xs font-medium text-muted-foreground" aria-live="polite">
                  {photoProgress
                    ? isAr
                      ? `جاري الرفع… ${photoProgress.done} من ${photoProgress.total}`
                      : `Uploading… ${photoProgress.done} of ${photoProgress.total}`
                    : isAr
                      ? "جاري الرفع..."
                      : "Uploading..."}
                </span>
              </>
            ) : (
              <>
                <div className="h-10 w-10 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Plus className="h-5 w-5" />
                </div>
                <div className="space-y-0.5">
                  <span className="text-xs font-bold block text-foreground">
                    {isAr ? "إضافة وسائط" : "Add media"}
                  </span>
                  <span className="text-xs text-muted-foreground block">
                    {isAr
                      ? "صور وفيديوهات، أكثر من ملف مرة واحدة"
                      : "Photos and videos, several at once"}
                  </span>
                </div>
              </>
            )}
            <input
              type="file"
              accept="image/*,video/*"
              multiple
              aria-label={isAr ? "إضافة صور وفيديوهات" : "Add photos and videos"}
              className="hidden"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length > 0) void handleFilesPicked(files);
              }}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
