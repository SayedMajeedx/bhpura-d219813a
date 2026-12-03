import { useId } from "react";
import { Instagram, Phone, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { OrderReviewAdminRow } from "@/lib/order-reviews";
import type { ReviewStoryState } from "@/features/review-story/hooks/use-review-story";
import type { StoryShows } from "@/features/review-story/lib/review-story";
import { afterReceiptText, reviewDateText } from "@/features/review-story/lib/story-facts";

/** One thing the story can show, with what it says when shown. */
function ShowRow({
  label,
  says,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  says: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-sm font-semibold">
          {label}
        </Label>
        <p className="mt-1 break-words text-xs text-muted-foreground" dir="auto">
          {says}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked && !disabled}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}

/**
 * The review story's words and facts: her words (which the merchant may only
 * shorten), and a switch for each fact, saying what it adds before it is on.
 */
export function ReviewStoryOptions({
  story,
  review,
  isAr,
  receivedAt,
}: {
  story: ReviewStoryState;
  review: OrderReviewAdminRow;
  isAr: boolean;
  receivedAt?: string | null;
}) {
  const commentId = useId();
  const igId = useId();
  const phoneId = useId();
  const { shows, setShown, allFacts, piece } = story;
  const hers = (review.comment ?? "").trim();
  const when = [
    afterReceiptText(receivedAt, review.reviewed_at, isAr),
    reviewDateText(review.reviewed_at, isAr),
  ].filter(Boolean);
  const set = (key: keyof StoryShows) => (on: boolean) => setShown(key, on);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={commentId}>
            {isAr ? "كلام العميل كما كتبه" : "The customer's words, as written"}
          </Label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {story.comment.length}/280
          </span>
        </div>
        {hers ? (
          <>
            <Textarea
              id={commentId}
              value={story.comment}
              maxLength={280}
              rows={4}
              dir="auto"
              onChange={(event) => story.setComment(event.target.value)}
              className="resize-none leading-7"
            />
            {story.commentIsHers ? (
              <p className="text-xs leading-5 text-muted-foreground">
                {isAr
                  ? "يمكنك اختصاره بحذف كلمات أو وضع «…» مكانها، دون تغيير كلامه."
                  : "You can shorten it by removing words or putting “…” in their place, never change them."}
              </p>
            ) : (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-xs leading-5"
              >
                <span className="min-w-0 flex-1">
                  {isAr
                    ? "هذا ليس كلام العميل: يعرض الستوري كلامه كما كتبه. يمكنك الحذف فقط."
                    : "These are not the customer's words: the story shows them as written. You can only remove words."}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5"
                  onClick={story.restoreComment}
                >
                  <RotateCcw className="size-3.5" />
                  {isAr ? "استعادة كلامه" : "Restore their words"}
                </Button>
              </div>
            )}
          </>
        ) : (
          <p id={commentId} className="rounded-lg bg-muted/50 p-3 text-xs leading-5">
            {isAr
              ? "لم يكتب العميل تعليقًا: يعرض الستوري النجوم وما اختاره فقط، ولا يكتب شيئًا على لسانه."
              : "The customer wrote no comment: the story shows the stars and what they ticked, and says nothing for them."}
          </p>
        )}
      </div>

      <div className="divide-y rounded-xl border border-border">
        <ShowRow
          label={isAr ? "اسم العميل الأول" : "First name"}
          says={allFacts?.byline ?? ""}
          checked={shows.name}
          onChange={set("name")}
        />
        <ShowRow
          label={isAr ? "القطعة" : "The piece"}
          says={
            piece ??
            (isAr
              ? "لا تُسمّى: في الطلب أكثر من قطعة والصورة مرفوعة"
              : "Not named: the order has several pieces and the photo is an upload")
          }
          checked={shows.piece}
          disabled={!piece}
          onChange={set("piece")}
        />
        <ShowRow
          label={isAr ? "متى كتبه" : "When it was written"}
          says={when.join(" · ")}
          checked={shows.when}
          onChange={set("when")}
        />
        <ShowRow
          label={isAr ? "ما اختاره العميل" : "What the customer ticked"}
          says={
            review.highlights?.length
              ? (allFacts?.highlights ?? []).join(" · ")
              : isAr
                ? "لم يختر شيئًا"
                : "Nothing ticked"
          }
          checked={shows.highlights}
          disabled={!review.highlights?.length}
          onChange={set("highlights")}
        />
        <ShowRow
          label={isAr ? "عدد تقييمات المتجر ومعدلها" : "The store's reviews and average"}
          says={
            allFacts?.storeLine ??
            (isAr
              ? "يظهر حين يكون للمتجر تقييمان أو أكثر"
              : "Shown once the store has two reviews or more")
          }
          checked={shows.store}
          disabled={!allFacts?.storeLine}
          onChange={set("store")}
        />
        <div>
          <ShowRow
            label={isAr ? "حساب المتجر ورقمه" : "The store's Instagram and phone"}
            says={allFacts?.contact ?? (isAr ? "أضف الحساب أو الرقم" : "Add the account or number")}
            checked={shows.contact}
            onChange={set("contact")}
          />
          {shows.contact && (
            <div className="grid grid-cols-1 gap-2.5 px-4 pb-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label
                  htmlFor={igId}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <Instagram className="size-3.5" />
                  {isAr ? "حساب إنستقرام" : "Instagram"}
                </Label>
                <Input
                  id={igId}
                  dir="ltr"
                  value={story.customBrandInstagram}
                  onChange={(e) => story.setCustomBrandInstagram(e.target.value)}
                  placeholder="@yourbrand"
                />
              </div>
              <div className="space-y-1">
                <Label
                  htmlFor={phoneId}
                  className="flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <Phone className="size-3.5" />
                  {isAr ? "الهاتف أو واتساب" : "Phone or WhatsApp"}
                </Label>
                <Input
                  id={phoneId}
                  dir="ltr"
                  value={story.customBrandPhone}
                  onChange={(e) => story.setCustomBrandPhone(e.target.value)}
                  placeholder="+973 3312 3456"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
