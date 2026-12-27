import { useStorefront } from "@/lib/storefront-context";
import { useReveal } from "@/lib/motion/use-reveal";
import { Skeleton } from "@/components/ui/skeleton";
import { ResponsiveImage } from "@/components/responsive-media";
import { ProductCard } from "@/components/storefront/product-card";
import { SecondaryBannerParallax } from "@/components/storefront/secondary-banner-parallax";
import { type ProductRow } from "@/lib/data/storefront";
import { SECTION_BANNER, resolveBannerSize } from "@/lib/banner-size";
import { RAIL_CARD, RAIL_CONTAINER, railLayout, railPhoneAlign } from "@/lib/rail-layout";
import { RAIL_PHOTO_SIZES } from "@/lib/storefront-image-sizes";
import { PRODUCT_PHOTO_CLASS, productCardRatio } from "@/lib/brand-templates/design-presets";

/**
 * A home page section's title: one size for every section (a rail with no banner drew its title
 * at 30px, the products' at 24px), in the store's heading face.
 */
export const SECTION_TITLE = "font-display text-2xl sm:text-3xl font-semibold tracking-tight";

/**
 * A home page section heading with bilingual fallbacks, and the section's count at its end when
 * given ("25 منتجًا", where the grid once drew a bar of its own for it). It rises in as it comes
 * on screen, as the cards under it do.
 */
export function SectionHeading({
  title,
  fallbackAr,
  fallbackEn,
  count,
}: {
  title?: string | null;
  fallbackAr: string;
  fallbackEn: string;
  count?: string | null;
}) {
  const { lang, settings } = useStorefront();
  const { ref } = useReveal<HTMLDivElement>({ disabled: settings?.motion_enabled === false });
  return (
    <div ref={ref} className="sf-reveal mb-4 sm:mb-6 flex items-baseline gap-4">
      <h2 className={SECTION_TITLE} style={{ color: "var(--sf-heading)" }}>
        {title || (lang === "ar" ? fallbackAr : fallbackEn)}
      </h2>
      <div className="h-px flex-1 self-center bg-border" />
      {count && <span className="shrink-0 text-xs text-muted-foreground">{count}</span>}
    </div>
  );
}

/** Placeholder cards while the home page products load. */
export function SkeletonMerchandisingSection({ label }: { label: [string, string] }) {
  const { lang, settings } = useStorefront();
  // The cards' own photo shape, so nothing jumps when they load.
  const photoClass = PRODUCT_PHOTO_CLASS[productCardRatio(settings)];
  return (
    <section className="py-4 sm:py-6 border-t border-border">
      <SectionHeading fallbackAr={label[0]} fallbackEn={label[1]} />
      <div
        dir={lang === "ar" ? "rtl" : "ltr"}
        className="flex overflow-x-auto flex-nowrap md:grid md:grid-cols-3 lg:grid-cols-4 gap-4 px-4 md:px-0 md:gap-6 scrollbar-none pb-4 md:pb-0"
      >
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="flex-shrink-0 w-[72vw] sm:w-[45vw] md:w-[28vw] min-w-[240px] md:w-auto md:shrink space-y-2"
          >
            <Skeleton className={`${photoClass} rounded-xl w-full bg-muted`} />
            <Skeleton className="h-4 w-3/4 bg-muted" />
            <Skeleton className="h-4 w-1/3 bg-muted" />
          </div>
        ))}
      </div>
    </section>
  );
}

/** A home page product rail (new, best sellers, sale, trending) with its editorial banner and background. */
export function MerchandisingSection({
  kind,
  products,
  bestSellerIds = new Set<string>(),
}: {
  kind: "new" | "best" | "sale" | "trending";
  products: ProductRow[];
  bestSellerIds?: Set<string>;
}) {
  const { settings, lang } = useStorefront();
  if (kind === "new" && !settings.show_new_arrivals) return null;
  const editorial = kind === "new" ? null : settings.homepage_editorial_sections[kind];
  if (editorial && !editorial.enabled) return null;
  if (!products.length) return null;

  const title =
    kind === "new"
      ? lang === "ar"
        ? settings.new_arrivals_title_ar
        : settings.new_arrivals_title_en
      : kind === "best"
        ? lang === "ar"
          ? settings.best_sellers_title_ar
          : settings.best_sellers_title_en
        : null;
  const label =
    kind === "new"
      ? ["وصل حديثاً", "New arrivals"]
      : kind === "best"
        ? ["الأكثر مبيعاً", "Best sellers"]
        : kind === "sale"
          ? ["تنزيلات", "Sale"]
          : ["الرائج الآن", "Trending now"];

  const banner = SECTION_BANNER[resolveBannerSize(settings.storefront_banner_size)];
  const layout = railLayout(products.length);

  // On a phone the row scrolls sideways: it stops on a card (each card is `snap-start`; the row
  // had no snap, so a swipe stopped mid-card) and a swipe at its end does not move the page.
  const productGrid = (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory md:snap-none flex-nowrap gap-4 pb-4 ${railPhoneAlign(products.length)} ${RAIL_CONTAINER[layout]}`}
    >
      {products.map((product) => (
        <ProductCard
          key={`${kind}-${product.id}`}
          product={product}
          photoSizes={RAIL_PHOTO_SIZES}
          className={`min-w-[240px] w-[72vw] flex-shrink-0 snap-start sm:w-[45vw] ${RAIL_CARD[layout]}`}
          badge={
            kind === "trending"
              ? bestSellerIds.has(product.id)
                ? "best"
                : "trending"
              : kind === "best"
                ? "best"
                : undefined
          }
        />
      ))}
    </div>
  );

  if (!editorial) {
    return (
      <section className="py-4 sm:py-6">
        <SectionHeading title={title} fallbackAr={label[0]} fallbackEn={label[1]} />
        {productGrid}
      </section>
    );
  }

  const sectionStyle = {
    backgroundColor: editorial.background_color || "var(--sf-background)",
    backgroundImage: editorial.background_image_url
      ? `url(${JSON.stringify(editorial.background_image_url)})`
      : undefined,
    backgroundPosition: "center",
    backgroundSize: "cover",
  };

  return (
    <section className="w-full overflow-hidden" style={sectionStyle}>
      {editorial.banner_image_url ? (
        <SecondaryBannerParallax
          enabled={settings.secondary_banner_parallax_enabled}
          mobileEnabled={settings.secondary_banner_parallax_mobile_enabled}
          desktopBreakpoint={settings.secondary_banner_parallax_breakpoint}
          className={`${banner.height} rounded-none`}
          backgroundClassName="bg-muted"
          // The white title sits at the foot: a shade there keeps it readable on a light picture
          // (Pura's pale pink silk under "تنزيلات" read 1.6:1 with none).
          overlayClassName="bg-gradient-to-t from-black/55 via-black/20 to-transparent"
          background={
            <ResponsiveImage
              src={editorial.banner_image_url}
              preset="hero"
              sizes="100vw"
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          }
        >
          <div
            className={`mx-auto flex ${banner.height} max-w-7xl items-end px-4 sm:px-6 ${banner.padding}`}
          >
            <h2
              className={`max-w-[18ch] font-display ${banner.title} font-semibold leading-[1.05] tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]`}
            >
              {lang === "ar" ? label[0] : label[1]}
            </h2>
          </div>
        </SecondaryBannerParallax>
      ) : (
        <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 sm:pt-14">
          <h2 className={SECTION_TITLE} style={{ color: "var(--sf-heading)" }}>
            {title || (lang === "ar" ? label[0] : label[1])}
          </h2>
        </div>
      )}
      <div className={`mx-auto max-w-7xl px-4 sm:px-6 ${banner.body}`}>{productGrid}</div>
    </section>
  );
}
