import { countOf } from "@/lib/arabic-count";
import { offerState, asStoreOffer } from "@/features/offers/lib/offer-form";
import type { StoreOfferRow, OffersCombine } from "@/lib/data/offers";
import {
  areasText,
  forAreas,
  offerEnds,
  offerLimitNote,
  offerWording,
  type StoreOffer,
} from "@/lib/offers";
import { loyaltyProgramState, type LoyaltyProgramState } from "@/lib/loyalty-program";
import {
  pointsOffer,
  reviewRewardPoints,
  reviewRewardUsable,
  rewardOffer,
  type RewardPromo,
} from "@/lib/review-reward";
import { promoScopeText } from "@/lib/promo-scope";
import { offerLine, offersToShow, type DiscountRule } from "@/lib/bookings/discounts";

/**
 * "Offers & rewards": what a shopper gets from the store today, in sentences, from what each
 * feature's own page saved. Every function here only reads and words; none works out what an
 * order gets (that is the database's, `store_offers_outcome`, `validate_promo_code`, the loyalty
 * engine). The ease-of-use review of 2026-11-28: an owner opened five pages to answer "what does a
 * customer get from me right now, and does it add up?".
 */

export type Lang = "ar" | "en";
export type Money = (amount: number) => string;

/** One line of a section: what it is, and a quieter detail under it (when it ends, who for). */
export type OverviewLine = { text: string; detail?: string | null };

/** A code inside a sentence, isolated so a Latin code keeps an Arabic line's direction. */
export const isolate = (text: string) => `\u2068${text}\u2069`;

const joinDetail = (parts: Array<string | null | undefined | false>) =>
  parts.filter(Boolean).join(" · ") || null;

// ── Automatic offers ────────────────────────────────────────────────────────────────────────

/** The store's automatic offers a shopper gets now: switched on, started and not ended. */
export function liveOffers(offers: readonly StoreOfferRow[], now: Date): StoreOffer[] {
  return offers.filter((row) => offerState(row, now) === "live").map(asStoreOffer);
}

/**
 * An offer as a shopper reads it (the store's own words when it wrote them), with when it ends
 * and, when its own words may leave them out, the kind of piece and the areas it is for.
 */
export function offerOverviewLine(offer: StoreOffer, lang: Lang, money: Money): OverviewLine {
  const own = (lang === "ar" ? offer.terms_ar : offer.terms_en)?.trim();
  const areas =
    own && offer.kind === "free_delivery" && forAreas(offer)
      ? lang === "ar"
        ? `إلى ${areasText(offer.regions ?? [], lang)}`
        : `To ${areasText(offer.regions ?? [], lang)}`
      : null;
  return {
    text: offerWording(offer, lang, money),
    detail: joinDetail([offerLimitNote(offer, lang), areas, offerEnds(offer, lang)]),
  };
}

// ── Promo codes ─────────────────────────────────────────────────────────────────────────────

export type OverviewCode = RewardPromo & {
  minimum_order_amount: number | null;
  first_time_customers_only: boolean | null;
  returning_customers_only: boolean | null;
  product_ids?: string[] | null;
  category_slugs?: string[] | null;
};

const codeStarted = (code: OverviewCode, at: number) =>
  !code.start_date || new Date(code.start_date).getTime() <= at;
const codeEnded = (code: OverviewCode, at: number) =>
  Boolean(code.end_date) && new Date(code.end_date as string).getTime() <= at;

/**
 * Which codes a shopper can type now (switched on, started, not ended), as the database's
 * `validate_promo_code` holds the dates: `advertised` are the store's codes for anyone; a one-use
 * code (made for one customer by cart recovery or a review) is only counted (`personal`); the
 * rest are counted as not usable (`expired`: off or ended) or not started yet (`later`).
 */
export function usableCodes<C extends OverviewCode>(
  codes: readonly C[],
  now: Date,
): { advertised: C[]; personal: number; expired: number; later: number } {
  const at = now.getTime();
  const advertised: C[] = [];
  let personal = 0;
  let expired = 0;
  let later = 0;
  for (const code of codes) {
    if (!code.is_active || codeEnded(code, at)) expired += 1;
    else if (!codeStarted(code, at)) later += 1;
    else if (code.max_redemptions === 1) personal += 1;
    else advertised.push(code);
  }
  return { advertised, personal, expired, later };
}

/** What a code takes off: "20% off", "BHD 5.000 off" (money written as everywhere else). */
export function codeOff(
  code: { discount_type?: string | null; discount_value?: number | string | null },
  lang: Lang,
  currency: string | null | undefined,
  money: Money,
): string | null {
  if (code.discount_type === "percentage") return rewardOffer(code, lang, currency);
  const value = Number(code.discount_value);
  if (!(value > 0)) return null;
  return lang === "ar" ? `خصم ${money(value)}` : `${money(value)} off`;
}

/** A code as the owner reads it: "EID20 · 20% off", then its minimum, who for and its end. */
export function codeOverviewLine(
  code: OverviewCode,
  lang: Lang,
  currency: string | null | undefined,
  money: Money,
): OverviewLine {
  const off = codeOff(code, lang, currency, money);
  const min = Number(code.minimum_order_amount);
  return {
    text: off ? `${isolate(code.code)} · ${off}` : isolate(code.code),
    detail: joinDetail([
      min > 0
        ? lang === "ar"
          ? `للطلبات من ${money(min)}`
          : `On orders of ${money(min)} or more`
        : null,
      code.first_time_customers_only
        ? lang === "ar"
          ? "للعملاء الجدد فقط"
          : "New customers only"
        : null,
      code.returning_customers_only
        ? lang === "ar"
          ? "للعملاء العائدين فقط"
          : "Returning customers only"
        : null,
      promoScopeText(code, lang),
      offerEnds({ ends_at: code.end_date }, lang),
    ]),
  };
}

/**
 * The one-use codes, counted: "+ 6 personal codes, one customer each". The Arabic puts the count
 * last, so no word has to agree with it. Null for none.
 */
export function personalCodesLine(count: number, lang: Lang): string | null {
  if (count <= 0) return null;
  return lang === "ar"
    ? `رموز شخصية، كل رمز لعميل واحد (من استرجاع السلات والشكر على التقييم): ${count}`
    : `+ ${count} personal ${count === 1 ? "code" : "codes"}, one customer each (cart recovery and review thank-yous)`;
}

/** "3 codes ended or switched off, 1 not started yet": null when none. */
export function unusableCodesLine(expired: number, later: number, lang: Lang): string | null {
  const ar = lang === "ar";
  const parts = [
    expired > 0
      ? ar
        ? `رموز منتهية أو متوقفة: ${expired}`
        : `${countOf(expired, "code", "en")} ended or switched off`
      : null,
    later > 0
      ? ar
        ? `رموز لم تبدأ بعد: ${later}`
        : `${countOf(later, "code", "en")} not started yet`
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(ar ? "، " : ", ") : null;
}

// ── A code meeting the offers ───────────────────────────────────────────────────────────────

/**
 * The store's rule for a code the shopper types and its automatic offers
 * (`business_settings.offers_combine`, applied by `store_offers_outcome`).
 */
export function combineSentence(combine: OffersCombine | null | undefined, lang: Lang): string {
  const delivery =
    lang === "ar" ? "والتوصيل المجاني يبقى دائمًا." : "free delivery always applies too.";
  switch (combine) {
    case "code_first":
      return lang === "ar"
        ? `الرمز الذي يكتبه العميل يحلّ محل العروض التلقائية، ${delivery}`
        : `A code the shopper types replaces the automatic offers; ${delivery}`;
    case "together":
      return lang === "ar"
        ? `الرمز والعروض التلقائية يُطبّقان معًا، ${delivery}`
        : `A code and the automatic offers both apply; ${delivery}`;
    default:
      return lang === "ar"
        ? `يحصل العميل على الأوفر له: الرمز أو العروض (والرمز عند التساوي)، ${delivery}`
        : `The shopper gets whichever saves more, the code or the offers (the code on a tie); ${delivery}`;
  }
}

// ── Loyalty ─────────────────────────────────────────────────────────────────────────────────

export type OverviewProgram = {
  is_enabled?: boolean | null;
  points_per_currency_unit?: number | null;
  redemption_rate?: number | null;
  welcome_bonus_points?: number | null;
  first_order_bonus_points?: number | null;
  review_bonus_points?: number | null;
  referral_bonus_points?: number | null;
};

export type OverviewTier = {
  tier_key: string;
  name_ar: string;
  name_en: string;
  discount_percent: number | null;
  min_spend: number | null;
};

/**
 * What the store's loyalty programme gives, from its saved row: nothing when it is not set up or
 * off (a missing row is never on: `loyaltyProgramState`), else what a shopper earns, what points
 * are worth, the bonuses above zero and each tier's discount.
 */
export function loyaltyLines(
  program: OverviewProgram | null | undefined,
  tiers: readonly OverviewTier[],
  lang: Lang,
  money: Money,
): { state: LoyaltyProgramState; lines: OverviewLine[] } {
  const state = loyaltyProgramState(program);
  if (state !== "on" || !program) return { state, lines: [] };
  const ar = lang === "ar";
  const lines: OverviewLine[] = [];
  const per = Number(program.points_per_currency_unit) || 0;
  if (per > 0) {
    lines.push({
      text: ar
        ? `${countOf(per, "point", "ar")} عن كل ${money(1)} يُنفق`
        : `${countOf(per, "point", "en")} for every ${money(1)} spent`,
      detail: ar ? "بعد إكمال الطلب" : "Once the order is completed",
    });
  }
  const rate = Number(program.redemption_rate) || 0;
  if (rate > 0) {
    lines.push({
      text: ar
        ? `100 نقطة تساوي ${money(rate * 100)}`
        : `100 points are worth ${money(rate * 100)}`,
    });
  }
  const bonuses: Array<[number | null | undefined, string, string]> = [
    [program.welcome_bonus_points, "عند فتح حساب في المتجر", "for opening an account"],
    [program.first_order_bonus_points, "عن الطلب الأول", "for the first order"],
    [
      program.review_bonus_points,
      "عن التقييم، عند الشكر بالنقاط",
      "for a review, when reviews are thanked with points",
    ],
    [
      program.referral_bonus_points,
      "لكلٍّ من العميل وصديقه عند أول طلب للصديق",
      "to a member and a friend, on the friend's first order",
    ],
  ];
  for (const [points, arWhy, enWhy] of bonuses) {
    const n = Number(points) || 0;
    if (n > 0) lines.push({ text: `${countOf(n, "point", lang)} ${ar ? arWhy : enWhy}` });
  }
  const discounted = tiers.filter((tier) => Number(tier.discount_percent) > 0);
  for (const tier of discounted) {
    const name =
      (ar ? tier.name_ar || tier.name_en : tier.name_en || tier.name_ar) || tier.tier_key;
    const pct = Number(tier.discount_percent);
    lines.push({
      text: ar ? `${name}: خصم ${pct}٪` : `${name}: ${pct}% off`,
      detail:
        Number(tier.min_spend) > 0
          ? ar
            ? `من ${money(Number(tier.min_spend))} إنفاق`
            : `From ${money(Number(tier.min_spend))} spent`
          : null,
    });
  }
  if (discounted.length > 0) {
    lines.push({
      text: ar
        ? "خصم المستوى يُقارن بالرمز والعروض معًا، ويحصل العميل على الأكبر، لا كليهما."
        : "A tier's discount is weighed against the code and offers together: the shopper gets the larger, never both.",
    });
  }
  return { state, lines };
}

// ── Gift cards ──────────────────────────────────────────────────────────────────────────────

export type OverviewGiftSettings = {
  sell_online: boolean;
  min_amount: number | null;
  max_amount: number | null;
  amounts: number[] | null;
  print_enabled: boolean;
  print_fee: number | null;
};

/** Whether the store sells gift cards on its storefront, the range, and whether it prints them. */
export function giftCardLines(
  settings: OverviewGiftSettings | null | undefined,
  lang: Lang,
  money: Money,
): { on: boolean; lines: OverviewLine[] } {
  const ar = lang === "ar";
  if (!settings?.sell_online) return { on: false, lines: [] };
  const amounts = (settings.amounts ?? []).filter((n) => n > 0).sort((a, b) => a - b);
  const min = settings.min_amount ?? amounts[0] ?? null;
  const max = settings.max_amount ?? amounts[amounts.length - 1] ?? null;
  const lines: OverviewLine[] = [];
  lines.push({
    text:
      min != null && max != null && min !== max
        ? ar
          ? `تُباع في المتجر، بقيمة يختارها المشتري من ${money(min)} إلى ${money(max)}`
          : `Sold on your store, for an amount the buyer chooses from ${money(min)} to ${money(max)}`
        : min != null
          ? ar
            ? `تُباع في المتجر بقيمة ${money(min)}`
            : `Sold on your store for ${money(min)}`
          : ar
            ? "تُباع في المتجر"
            : "Sold on your store",
  });
  if (settings.print_enabled) {
    const fee = Number(settings.print_fee) || 0;
    lines.push({
      text:
        fee > 0
          ? ar
            ? `يطبعها المتجر ويوصلها مقابل ${money(fee)}`
            : `The store prints and delivers a card for ${money(fee)}`
          : ar
            ? "يطبعها المتجر ويوصلها مجانًا"
            : "The store prints and delivers a card at no charge",
    });
  }
  return { on: true, lines };
}

// ── The thank-you for a review ──────────────────────────────────────────────────────────────

/**
 * What a review earns, as `store_review_reward` / `store_review_points` give it: the programme's
 * review points when the store thanks with points and the programme is on; else the chosen code
 * while anyone can use it; else nothing, said with why when a choice stopped working.
 */
export function reviewRewardLine(
  settings:
    | { review_reward_points?: boolean | null; review_reward_promo_id?: string | null }
    | null
    | undefined,
  program: OverviewProgram | null | undefined,
  promos: readonly RewardPromo[],
  lang: Lang,
  currency: string | null | undefined,
  money: Money,
  now: Date,
): { on: boolean; line: OverviewLine } {
  const ar = lang === "ar";
  const points = reviewRewardPoints(settings, program);
  if (points) {
    return {
      on: true,
      line: {
        text: pointsOffer(points, lang),
        detail: ar ? "تُضاف بعد التقييم" : "Added after the review",
      },
    };
  }
  if (settings?.review_reward_points) {
    return {
      on: false,
      line: {
        text: ar
          ? "اخترت الشكر بالنقاط، لكن برنامج الولاء متوقف أو بلا نقاط للتقييم، فلا يحصل العميل على شيء."
          : "You chose to thank with points, but loyalty is off or gives no review points, so a review earns nothing.",
      },
    };
  }
  const promo = settings?.review_reward_promo_id
    ? promos.find((p) => p.id === settings.review_reward_promo_id)
    : null;
  if (promo && reviewRewardUsable(promo, now)) {
    const off = codeOff(promo, lang, currency, money);
    return {
      on: true,
      line: {
        text: off ? `${off} ${ar ? "على الطلب القادم" : "on the next order"}` : promo.code,
        detail: ar ? `بالرمز ${isolate(promo.code)}` : `With the code ${isolate(promo.code)}`,
      },
    };
  }
  if (settings?.review_reward_promo_id) {
    return {
      on: false,
      line: {
        text: ar
          ? "الرمز المختار للشكر لم يعد صالحًا، فلا يحصل العميل على شيء."
          : "The code chosen as the thank-you can no longer be used, so a review earns nothing.",
      },
    };
  }
  return {
    on: false,
    line: { text: ar ? "لا يوجد شكر على التقييم." : "No thank-you is set." },
  };
}

// ── Booking offers ──────────────────────────────────────────────────────────────────────────

/** The booking offers switched on and open for a booking made `today` (the store's day). */
export function bookingOfferLines(
  rules: ReadonlyArray<DiscountRule & { is_active: boolean }>,
  today: string,
  lang: Lang,
  money: Money,
  name?: (productId: string) => string | null | undefined,
): OverviewLine[] {
  const on = rules.filter((rule) => rule.is_active);
  return offersToShow(on, today).map((rule) => ({
    text: offerLine(rule, lang === "ar", { money, name }),
  }));
}

// ── How it adds up ──────────────────────────────────────────────────────────────────────────

/**
 * The store-wide rules a shopper meets at checkout, in the order they apply. `bundles`: a "pieces
 * for one price" offer is on, whose sets and the percentages share an order (migration
 * 20270108100000).
 */
export function addsUpLines(
  combine: OffersCombine | null | undefined,
  lang: Lang,
  bundles = false,
): string[] {
  const ar = lang === "ar";
  return [
    ar
      ? "كل قطعة تأخذ أفضل عرض نسبة يشملها، لا عرضين."
      : "Each piece takes the best percentage offer that reaches it, never two.",
    ...(bundles
      ? [
          ar
            ? "عرض القطع بسعر واحد يأخذ أغلى القطع، والقطع الباقية تأخذ عرض النسبة، بالتقسيم الذي يوفّر أكثر."
            : "A pieces-for-one-price offer takes the dearest pieces and the rest take their percentage, split the way that saves most.",
        ]
      : []),
    combineSentence(combine, lang),
    ar ? "نقاط الولاء خصم قبل الضريبة." : "Loyalty points are a discount, taken before VAT.",
    ar
      ? "بطاقة الهدية وسيلة دفع، لا خصم: يبقى الطلب بسعره الكامل وضريبته."
      : "A gift card pays, it is not a discount: the order keeps its full price and VAT.",
  ];
}
