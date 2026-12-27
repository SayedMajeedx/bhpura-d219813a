import { countOf } from "@/lib/arabic-count";

/** Something to look at before a post goes out, in the reader's words. */
export type ShareCheck = { key: string; text: string };

/**
 * What could make a post wrong once shared, read from the studio's own state: an offer the post
 * prices by that is about to end (or has), a Last Chance with no offer or code behind its day, and
 * a product with no photo. The caption always says the post's own price (the offer's while one is
 * on), so the two cannot disagree; an empty list means nothing to check.
 */
export function shareChecks({
  templateId,
  saleEndsAt,
  hasSale,
  hasPhoto,
  deadlineBacked,
  deck = null,
  now,
  lang,
}: {
  templateId: string;
  /** When the offer the post's price comes from ends (null: no end, or no offer). */
  saleEndsAt: string | null;
  hasSale: boolean;
  hasPhoto: boolean;
  /** Last Chance: its day comes from a live offer or a chosen code. */
  deadlineBacked: boolean;
  /** The offers carousel: how many pieces it shows and how many of them have no photo. */
  deck?: {
    pieces: number;
    withoutPhoto: number;
    loading: boolean;
    unavailable?: number;
    stockUnverified?: boolean;
  } | null;
  now: Date;
  lang: "ar" | "en";
}): ShareCheck[] {
  const ar = lang === "ar";
  const checks: ShareCheck[] = [];
  const ends = saleEndsAt ? new Date(saleEndsAt).getTime() : NaN;
  if (hasSale && !Number.isNaN(ends)) {
    const left = ends - now.getTime();
    if (left <= 0) {
      checks.push({
        key: "offer-ended",
        text: ar
          ? "العرض اللي يحسب منه السعر انتهى: حدّث الصفحة قبل النشر."
          : "The offer this price comes from has ended: refresh before posting.",
      });
    } else if (left <= 2 * 3_600_000) {
      checks.push({
        key: "offer-ending",
        text: ar
          ? "العرض ينتهي خلال ساعتين: انشر الحين أو استخدم قالب «فرصة أخيرة»."
          : "The offer ends within two hours: post now, or use Last Chance.",
      });
    }
  }
  if (templateId === "last-chance" && !deadlineBacked) {
    checks.push({
      key: "deadline-unbacked",
      text: ar
        ? "ما في عرض أو كود ينتهي بهاليوم: تأكد من اليوم قبل النشر."
        : "No offer or code ends on this day: check the day before posting.",
    });
  }
  if (deck) {
    if (deck.stockUnverified) {
      checks.push({
        key: "deck-stock-unverified",
        text: ar
          ? "ما قدرنا نتحقق من توفر المنتجات والعروض. حدّث الصفحة قبل النشر."
          : "Product availability and offers could not be verified. Refresh before posting.",
      });
    } else if (!deck.loading && (deck.unavailable ?? 0) > 0) {
      checks.push({
        key: "deck-stock",
        text: ar
          ? `منتجات غير متاحة للشراء: ${deck.unavailable}. راجع الاختيار قبل النشر.`
          : `${deck.unavailable} selected ${deck.unavailable === 1 ? "product cannot" : "products cannot"} be bought right now. Review your selection before posting.`,
      });
    }
    if (deck.pieces === 0 && !deck.loading && !deck.stockUnverified) {
      checks.push({
        key: "deck-empty",
        text: ar
          ? "ما في عرض شغّال على قطعة متوفرة الحين: شغّل عرض من صفحة الخصومات، أو اختر القطع بنفسك."
          : "No live offer reaches a piece on sale now: start one on the Discounts page, or pick the pieces yourself.",
      });
    } else if (deck.withoutPhoto > 0) {
      checks.push({
        key: "deck-photos",
        text: ar
          ? `بدون صورة: ${countOf(deck.withoutPhoto, "piece", "ar")}. أضف الصور من المخزون أو شيلها من الكاروسيل.`
          : `${countOf(deck.withoutPhoto, "piece", "en")} with no photo: add one in Inventory, or take it out.`,
      });
    }
    return checks;
  }
  if (!hasPhoto && templateId !== "occasion-pack" && templateId !== "how-to-order") {
    checks.push({
      key: "no-photo",
      text: ar
        ? "هذا المنتج بدون صورة: أضف صورة من المخزون لمنشور أجمل."
        : "This product has no photo: add one in Inventory for a better post.",
    });
  }
  return checks;
}
