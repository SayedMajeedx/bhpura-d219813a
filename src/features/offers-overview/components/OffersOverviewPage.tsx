import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Award,
  BadgePercent,
  CalendarDays,
  Gift,
  MessageSquareHeart,
  Sparkles,
  Tags,
} from "lucide-react";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Card } from "@/components/ui/card";
import { useBrand } from "@/lib/brand-context";
import { useI18n } from "@/lib/i18n";
import { useProfile } from "@/lib/profile-context";
import { formatMoney } from "@/lib/format";
import { useStoreCurrency } from "@/hooks/use-store-currency";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { offersQueries } from "@/lib/data/offers";
import { promoCodesQueries } from "@/lib/data/promo-codes";
import { loyaltyQueries } from "@/lib/data/loyalty";
import { giftCardOnlineQueries } from "@/lib/data/gift-cards/online";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { bookingDiscountsQueries } from "@/lib/data/booking-discounts";
import { bookingsQueries } from "@/lib/data/bookings";
import { catalogQueries } from "@/lib/data/catalog";
import { todayIn } from "@/lib/bookings/rules";
import { OverviewSection } from "@/features/offers-overview/components/OverviewSection";
import {
  addsUpLines,
  bookingOfferLines,
  codeOverviewLine,
  combineSentence,
  giftCardLines,
  liveOffers,
  loyaltyLines,
  offerOverviewLine,
  personalCodesLine,
  reviewRewardLine,
  unusableCodesLine,
  usableCodes,
} from "@/features/offers-overview/lib/overview";

/**
 * "Offers & rewards": everything a shopper gets from the store today, and how it adds up, on
 * one page, each part with a way to where it is set. It reads and never writes.
 */
export function OffersOverviewPage() {
  const brand = useBrand();
  const brandId = brand.id;
  const slug = brand.slug;
  const { lang: rawLang } = useI18n();
  const lang = rawLang === "ar" ? "ar" : "en";
  const ar = lang === "ar";
  const { isAdmin, hasPermission } = useProfile();
  const currency = useStoreCurrency(brandId);
  const money = (amount: number) => formatMoney(amount, currency, lang);
  const { profile } = useAdminStoreProfile(brandId);
  const books = Boolean(profile.modules?.bookings);
  // Gift cards are order work: their section is for those who may open their page.
  const seesGiftCards = isAdmin || hasPermission("manage_orders");

  const offers = useQuery(offersQueries.list(brandId)).data ?? [];
  const combine = useQuery(offersQueries.combine(brandId)).data ?? "best";
  const codes = useQuery(promoCodesQueries.list(brandId)).data ?? [];
  const program = useQuery(loyaltyQueries.program(brandId)).data ?? null;
  const tiers = useQuery(loyaltyQueries.tiers(brandId)).data ?? [];
  const settings = useQuery(businessSettingsQueries.detail(brandId)).data ?? null;
  const giftSettings = useQuery({
    ...giftCardOnlineQueries.settings(brandId),
    enabled: Boolean(brandId) && seesGiftCards,
  }).data;
  const bookingRules = useQuery({
    ...bookingDiscountsQueries.list(brandId),
    enabled: Boolean(brandId) && books,
  }).data;
  const bookingSettings = useQuery({
    ...bookingsQueries.settings(brandId),
    enabled: Boolean(brandId) && books,
  }).data;
  const services = useQuery({
    ...catalogQueries.products(brandId),
    enabled: Boolean(brandId) && books,
  }).data;

  const now = useMemo(() => new Date(), []);
  const live = liveOffers(offers, now);
  const { advertised, personal, expired, later } = usableCodes(codes, now);
  const loyalty = loyaltyLines(program, tiers, lang, money);
  const gifts = giftCardLines(giftSettings ?? null, lang, money);
  const review = reviewRewardLine(settings, program, codes, lang, currency, money, now);
  const serviceName = (id: string) => {
    const p = services?.find((s) => s.id === id);
    return p ? (ar ? p.name_ar || p.name : p.name_en || p.name) : null;
  };
  const bookingLines =
    books && bookingRules
      ? bookingOfferLines(
          bookingRules,
          todayIn(bookingSettings?.timezone ?? "Asia/Bahrain"),
          lang,
          money,
          serviceName,
        )
      : [];

  const on = (value: boolean) => ({
    on: value,
    label: value ? (ar ? "يعمل" : "On") : ar ? "متوقف" : "Off",
  });

  return (
    <div
      className="mx-auto w-full max-w-5xl space-y-4 px-0 pb-24 sm:space-y-5"
      dir={ar ? "rtl" : "ltr"}
    >
      <AdminPageHeader
        icon={Sparkles}
        title={ar ? "العروض والمكافآت" : "Offers & rewards"}
        description={
          ar
            ? "كل ما يحصل عليه العميل من متجرك اليوم، وكيف يجتمع."
            : "Everything a shopper gets from your store today, and how it adds up."
        }
      />

      <div className="grid items-start gap-4 md:grid-cols-2">
        <OverviewSection
          id="offers"
          icon={BadgePercent}
          title={ar ? "يعمل الآن: العروض التلقائية" : "Live now: automatic offers"}
          state={on(live.length > 0)}
          lines={live.map((offer) => offerOverviewLine(offer, lang, money))}
          empty={ar ? "لا يعمل أي عرض تلقائي الآن." : "No automatic offer is running."}
          link={{
            to: "/admin/b/$slug/discounts",
            label:
              live.length > 0
                ? ar
                  ? "العروض في الخصومات"
                  : "Offers in Discounts"
                : ar
                  ? "أنشئ عرضًا"
                  : "Create an offer",
          }}
          slug={slug}
        />

        {codes.length > 0 && (
          <OverviewSection
            id="codes"
            icon={Tags}
            title={ar ? "رموز يكتبها العميل" : "Codes shoppers can type"}
            state={on(advertised.length > 0)}
            lines={advertised.map((code) => codeOverviewLine(code, lang, currency, money))}
            empty={ar ? "لا يوجد رمز خصم صالح الآن." : "No promo code can be used now."}
            footnote={
              [personalCodesLine(personal, lang), unusableCodesLine(expired, later, lang)]
                .filter(Boolean)
                .join(" · ") || null
            }
            link={{ to: "/admin/b/$slug/discounts", label: ar ? "رموز الخصم" : "Promo codes" }}
            slug={slug}
          />
        )}

        <OverviewSection
          id="combine"
          icon={Sparkles}
          title={ar ? "عندما يلتقي رمز بعرض" : "When a code meets an offer"}
          lines={[{ text: combineSentence(combine, lang) }]}
          link={{ to: "/admin/b/$slug/discounts", label: ar ? "غيّر القاعدة" : "Change the rule" }}
          slug={slug}
        />

        <OverviewSection
          id="loyalty"
          icon={Award}
          title={ar ? "برنامج الولاء" : "Loyalty"}
          state={
            loyalty.state === "not_set_up"
              ? { on: false, label: ar ? "لم يُعدّ" : "Not set up" }
              : on(loyalty.state === "on")
          }
          lines={loyalty.lines}
          empty={
            loyalty.state === "not_set_up"
              ? ar
                ? "لم يُعدّ برنامج الولاء بعد، فلا يكسب العميل نقاطًا."
                : "Loyalty is not set up, so shoppers earn no points."
              : ar
                ? "برنامج الولاء متوقف."
                : "Loyalty is off."
          }
          link={{
            to: "/admin/b/$slug/loyalty",
            label:
              loyalty.state === "on"
                ? ar
                  ? "برنامج الولاء"
                  : "Loyalty"
                : ar
                  ? "أعدّ برنامج الولاء"
                  : "Set up loyalty",
          }}
          slug={slug}
        />

        {seesGiftCards && giftSettings && (
          <OverviewSection
            id="gift-cards"
            icon={Gift}
            title={ar ? "بطاقات الهدايا" : "Gift cards"}
            state={on(gifts.on)}
            lines={gifts.lines}
            empty={
              ar ? "لا تُباع بطاقات الهدايا في المتجر." : "Gift cards are not sold on your store."
            }
            footnote={
              ar
                ? "بطاقة الهدية وسيلة دفع، لا خصم: يبقى الطلب بسعره الكامل."
                : "A gift card is a payment, not a discount: the order keeps its full price."
            }
            link={{ to: "/admin/b/$slug/gift-cards", label: ar ? "بطاقات الهدايا" : "Gift cards" }}
            slug={slug}
          />
        )}

        <OverviewSection
          id="review"
          icon={MessageSquareHeart}
          title={ar ? "الشكر على التقييم" : "Thank-you for a review"}
          state={on(review.on)}
          lines={[review.line]}
          link={{ to: "/admin/b/$slug/reviews", label: ar ? "التقييمات" : "Reviews" }}
          slug={slug}
        />

        {books && (
          <OverviewSection
            id="bookings"
            icon={CalendarDays}
            title={ar ? "عروض الحجز" : "Booking offers"}
            state={on(bookingLines.length > 0)}
            lines={bookingLines}
            empty={ar ? "لا يوجد عرض حجز مفتوح الآن." : "No booking offer is open now."}
            footnote={
              ar
                ? "يحصل الحجز على الأفضل من عرض المتجر وعرض الحجز."
                : "A booking gets the better of the store's offer and its booking offer."
            }
            link={{ to: "/admin/b/$slug/bookings", label: ar ? "الحجوزات" : "Bookings" }}
            slug={slug}
          />
        )}
      </div>

      <Card
        role="region"
        aria-labelledby="offers-overview-adds-up"
        className="rounded-2xl border border-border-subtle bg-muted/30 p-4 shadow-none sm:p-5"
      >
        <h2 id="offers-overview-adds-up" className="mb-2 text-sm font-bold text-foreground">
          {ar ? "كيف يجتمع كل هذا عند الدفع" : "How it adds up at checkout"}
        </h2>
        <ul className="list-disc space-y-1 ps-5 text-xs text-muted-foreground">
          {addsUpLines(
            combine,
            lang,
            live.some((offer) => offer.kind === "bundle_price"),
          ).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
