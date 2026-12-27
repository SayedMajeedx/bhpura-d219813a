import React, { lazy, Suspense, useState } from "react";
import { CardFactLine } from "@/components/storefront/CardFactLine";
import { ProductPhotoPlaceholder } from "@/components/storefront/ProductPhotoPlaceholder";
import { productCover } from "@/lib/product-photo";
import { hoverPhoto } from "@/lib/card-hover";
import { cardPhotos } from "@/lib/card-photos";
import { useCardHover } from "@/components/storefront/use-card-hover";
import { useScreenCanHover } from "@/components/storefront/use-seen-idle";
import { CardPhotos } from "@/components/storefront/CardPhotos";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ColorDots } from "@/components/storefront/ColorDots";
import { QuickAddPopover } from "@/components/storefront/QuickAddPopover";
import { useStorefront, formatPrice } from "@/lib/storefront-context";
import { ApproxPrice } from "@/components/storefront/CurrencySwitcher";
import { PRODUCT_PHOTO_CLASS, productCardRatio } from "@/lib/brand-templates/design-presets";
import { isCatalogMode, shouldShowPrices } from "@/lib/storefront-mode";
import { trackProductEngagement } from "@/lib/storefront-tracking";
import { Eye, ShoppingBag } from "lucide-react";
import { LikeHeart } from "@/components/motion/LikeHeart";
import {
  PageIcon,
  pageWords,
  useCustomWord,
} from "@/components/storefront/quick-add/QuickAddParts";
import {
  useQuickAddActions,
  useQuickAddPlan,
} from "@/components/storefront/quick-add/use-quick-add";
import { useReveal } from "@/lib/motion/use-reveal";
import { nameTappedPhoto } from "@/lib/motion/view-transition";
import { serviceLengthsText } from "@/lib/bookings/service-lengths";
import { hasAvailableStock } from "@/lib/data/storefront";
import { useLiveOffers } from "@/hooks/use-live-offers";
import { offeredCardPrice } from "@/lib/offer-price";
import { SALE_BADGE_CLASS } from "@/lib/storefront-badges";
import { postName } from "@/lib/product-name";

const loadQuickView = () => import("@/components/storefront/QuickViewModal");
const QuickViewModal = lazy(() =>
  loadQuickView().then((module) => ({ default: module.QuickViewModal })),
);
const QuickAddSheet = lazy(() =>
  import("@/components/storefront/quick-add/QuickAddSheet").then((module) => ({
    default: module.QuickAddSheet,
  })),
);

export interface ProductCardV2Props {
  product: any;
  index?: number;
  badge?: "best" | "sale" | "trending";
  className?: string;
  onOpenQuickView?: () => void;
  photoSizes?: string;
}

export function ProductCardV2({
  product,
  index,
  badge,
  className,
  onOpenQuickView,
  photoSizes,
}: ProductCardV2Props) {
  const { brand, settings, currency, lang, t, wishlist, toggleWishlist } = useStorefront();
  const isAr = lang === "ar";
  const wished = wishlist.includes(product.id);

  // Quick View state
  const [quickViewOpen, setQuickViewOpen] = useState(false);
  const [quickViewVisited, setQuickViewVisited] = useState(false);
  // Quick view is an add-to-cart surface (price, quantity, cart CTA), so it is
  // suppressed on catalog / inquiry-only storefronts. The card still links to
  // the product page, which has the inquiry flow.
  const showQuickView = settings?.quick_view_enabled !== false && !isCatalogMode(settings);
  const handleTriggerQuickView = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (onOpenQuickView) {
      onOpenQuickView();
    } else {
      setQuickViewVisited(true);
      setQuickViewOpen(true);
    }
  };

  // Zero-CLS scroll reveal
  const { ref: revealRef } = useReveal<HTMLDivElement>({
    disabled: settings?.motion_enabled === false,
  });

  // Variants & Pricing
  const variants: any[] = Array.isArray(product.product_variants) ? product.product_variants : [];

  // Quick add (one rule with the product page, `quickAddPlan`): a popover on a laptop's hover, a
  // bag button and a sheet from the foot of the screen on a phone or a tablet.
  const quickAddPlan = useQuickAddPlan(product, variants);
  const quickAdd = useQuickAddActions(product, quickAddPlan);
  const customWord = useCustomWord();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Extract media items
  const mediaList: Array<{ type: string; url: string }> = Array.isArray(product.media)
    ? product.media.filter((m: any) => m && m.url)
    : [];
  const primaryImage = productCover(product);
  const secondaryImage = hoverPhoto(mediaList, variants, primaryImage);
  // A phone swipes through them (src/lib/card-photos.ts).
  const photos = cardPhotos(mediaList, variants, primaryImage);
  // What a shopper can buy now, its own discount and the store's offers (one rule:
  // src/lib/offer-price.ts over src/lib/product-price.ts).
  const offers = useLiveOffers();
  const price = offeredCardPrice(product, variants, offers);
  const minPrice = price.from;
  const maxPrice = price.to;

  // Stock
  const hasVariants = variants.length > 0;
  // Made-to-order items and services have no stock to run out of (one rule
  // for the whole storefront: hasAvailableStock).
  const isOos = hasVariants && !hasAvailableStock(product);
  // A service shows how long it can be booked for.
  const lengths =
    product.item_kind === "service"
      ? [
          product.is_package ? (lang === "ar" ? "باقة" : "Package") : null,
          serviceLengthsText(variants, lang === "ar"),
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

  // Badge determination (Priority: Sale > New > Best Seller > Trending)
  const newBadgeDays = Number(settings?.new_badge_days ?? 14);
  const isNewProduct = (() => {
    if (!product.created_at || newBadgeDays <= 0) return false;
    const createdDate = new Date(product.created_at).getTime();
    const diffDays = (Date.now() - createdDate) / (1000 * 60 * 60 * 24);
    return diffDays <= newBadgeDays;
  })();

  let badgeLabel: string | null = null;
  // A percentage reads left to right on any page: "-20%" read "20%-" on an Arabic one.
  let badgeIsNumber = false;
  let badgeStyle = "bg-primary text-primary-foreground border-transparent";

  // The store's and the product's sale badge switches (as on the classic card).
  const saleBadge =
    price.onSale &&
    settings?.global_sale_badges_enabled !== false &&
    product.show_sale_badge !== false;

  if (shouldShowPrices(settings) && price.offerBadge?.kind === "discount") {
    // A store offer lowers the price: its percentage, struck price beside the new one.
    badgeLabel = `-${price.offerBadge.percent}%`;
    badgeIsNumber = true;
    badgeStyle = `${SALE_BADGE_CLASS} border-transparent`;
  } else if (saleBadge) {
    badgeLabel = price.percent ? `-${price.percent}%` : t("تخفيض", "Sale");
    badgeIsNumber = Boolean(price.percent);
    badgeStyle = `${SALE_BADGE_CLASS} border-transparent`;
  } else if (shouldShowPrices(settings) && price.offerBadge?.kind === "offer") {
    // An offer with terms (a minimum, buy X get Y): its terms are on the product's page.
    badgeLabel = t("عرض", "Offer");
    badgeStyle = `${SALE_BADGE_CLASS} border-transparent`;
  } else if (isNewProduct) {
    badgeLabel = t("جديد", "New");
    // Quiet: most of a young store's pieces are new, and a sale must still stand out.
    badgeStyle = "bg-background/90 text-foreground border-transparent backdrop-blur-xs";
  } else if (badge === "best") {
    badgeLabel = t("الأكثر طلباً", "Best Seller");
    badgeStyle = "bg-background/95 text-foreground border-border";
  } else if (badge === "trending") {
    badgeLabel = t("رائج", "Trending");
    badgeStyle = "bg-background/95 text-foreground border-border";
  }

  const displayName = isAr
    ? product.name_ar || product.name_en || product.name
    : product.name_en || product.name_ar || product.name;
  // "عباية | غُصن" reads as the piece, its kind small above it (src/lib/product-name.ts).
  const cardName = postName(displayName);

  // One entrance: the scroll reveal, staggered along a row (it once also ran a mount
  // animation, so a card below the fold faded in unseen, vanished and faded in again).
  const staggerClass = typeof index === "number" ? `sf-stagger-${(index % 8) + 1}` : "";

  // On a mouse's rest the card does one thing: its second photo fades in slowly over the first,
  // or, with no second photo, the photo grows a touch; its buttons follow. Only after a rest
  // (`HOVER_INTENT_MS`), with the photo fetched ahead and shown once decoded: it once waited on
  // the network at the first touch and then snapped in (src/lib/card-hover.ts). A finger's tap
  // also "enters" the card, so a phone never shows it: it swipes the photos instead.
  const hoverImage =
    settings?.product_card_hover_image !== false && secondaryImage ? secondaryImage : null;
  const canHover = useScreenCanHover();
  const hover = useCardHover(revealRef, Boolean(hoverImage), canHover);

  return (
    <div
      ref={revealRef}
      data-product-id={product.id}
      data-hover={hover.hovered || undefined}
      className={`group relative flex flex-col sf-reveal sf-cv-card ${staggerClass} ${className || "w-full"}`}
      onPointerEnter={hover.onPointerEnter}
      onPointerLeave={hover.onPointerLeave}
    >
      {/* Quick View Button (Desktop) */}
      {showQuickView && (
        <Button
          type="button"
          variant="ghost"
          size="icon-touch"
          onClick={handleTriggerQuickView}
          onPointerEnter={() => {
            if (!onOpenQuickView) void loadQuickView().catch(() => undefined);
          }}
          onFocus={() => {
            if (!onOpenQuickView) void loadQuickView().catch(() => undefined);
          }}
          aria-label={t("معاينة سريعة", "Quick view")}
          className="group/icon absolute end-11 top-1 z-20 hidden rounded-full bg-transparent shadow-none transition-opacity duration-(--motion-fast) hover:bg-transparent pointer-fine:opacity-0 pointer-fine:group-data-hover:opacity-100 pointer-fine:focus-visible:opacity-100 md:inline-flex"
        >
          <span className="grid size-8 place-items-center rounded-full bg-background/85 text-foreground shadow-xs backdrop-blur-xs transition-transform duration-(--motion-quick) group-hover/icon:scale-110">
            <Eye className="h-4 w-4" />
          </span>
        </Button>
      )}

      {/* Wishlist Button */}
      <Button
        type="button"
        variant="ghost"
        size="icon-touch"
        onClick={() => toggleWishlist(product.id)}
        aria-label={
          wished
            ? t("إزالة من المفضلة", "Remove from wishlist")
            : t("إضافة إلى المفضلة", "Add to wishlist")
        }
        // A small disc in a 44px tap area. With a mouse it shows on hover (always once liked).
        className={`group/icon absolute end-1 top-1 z-20 rounded-full bg-transparent shadow-none transition-opacity duration-(--motion-fast) hover:bg-transparent ${
          wished
            ? ""
            : "pointer-fine:opacity-0 pointer-fine:group-data-hover:opacity-100 pointer-fine:focus-visible:opacity-100"
        }`}
      >
        <span className="grid size-8 place-items-center rounded-full bg-background/85 text-foreground shadow-xs backdrop-blur-xs transition-transform duration-(--motion-quick) group-hover/icon:scale-110">
          <LikeHeart liked={wished} className="h-4 w-4" />
        </span>
      </Button>

      <Link
        to="/$slug/product/$id"
        params={{ slug: brand.slug, id: product.id }}
        preload="intent"
        viewTransition
        className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-xl"
        onClick={(event) => {
          nameTappedPhoto(event.currentTarget, product.id);
          void trackProductEngagement(brand.slug, product.id, "click");
        }}
      >
        {/* Card Media Container */}
        <div
          className={`${PRODUCT_PHOTO_CLASS[productCardRatio(settings)]} rounded-xl overflow-hidden bg-muted relative border border-border`}
        >
          {/* Badge */}
          {badgeLabel && (
            // The badge sits at the page's start (the heart and quick view are at its end); only
            // its words read left to right, or "-20%" would carry the badge to the other side.
            <span
              className={`absolute start-2.5 top-2.5 z-10 rounded-md px-2 py-0.5 text-xs font-semibold shadow-xs select-none ${badgeStyle} ${
                isAr && !badgeIsNumber ? "font-display leading-none" : "tracking-wider uppercase"
              }`}
            >
              <span dir={badgeIsNumber ? "ltr" : undefined}>{badgeLabel}</span>
            </span>
          )}

          {/* Its photos: swiped on a phone, the second faded in on a laptop's rest. */}
          {primaryImage ? (
            <CardPhotos
              photos={photos}
              hoverPhoto={hoverImage}
              hover={hover}
              canHover={canHover}
              alt={displayName}
              swipeable={!isOos}
              sizes={photoSizes}
            />
          ) : (
            <ProductPhotoPlaceholder />
          )}

          {/* Out of Stock Overlay */}
          {isOos && (
            <div className="absolute inset-0 bg-background/80 backdrop-blur-[2px] grid place-items-center p-3 text-center z-10">
              <span className="bg-background/95 border border-border px-3 py-1.5 rounded-full text-xs font-semibold text-foreground shadow-sm">
                {settings?.back_in_stock_enabled !== false
                  ? t("نفد — نبّهني عند التوفر", "Sold out — Notify me")
                  : t("نفد من المخزون", "Out of stock")}
              </span>
            </div>
          )}
        </div>

        {/* Product Details Info: the price sits at the card's foot (`mt-auto`), so a row's
            prices line up however many lines its names take, with no empty line kept under a
            short name. */}
        <div className="mt-2.5 flex flex-1 flex-col gap-1 text-start">
          {/* Product Title */}
          <h3
            // At most two lines. Each line must hold Arabic marks below the baseline: a tight line-height cuts them off.
            dir="auto"
            className="product-title text-sm font-medium leading-[1.8] line-clamp-2 break-words text-page-start"
            style={{ color: "var(--sf-product-title, var(--sf-heading))" }}
          >
            {cardName.kind && (
              <span className="block text-xs font-normal text-muted-foreground">
                {cardName.kind}
                <span className="sr-only"> </span>
              </span>
            )}
            <span className="block">{cardName.name}</span>
          </h3>
          <CardFactLine details={product.details} reserve={false} />

          {/* Price Tag */}
          <div
            className="price-tag mt-auto flex flex-wrap items-baseline gap-2 text-sm font-semibold"
            style={{ color: "var(--sf-price, var(--sf-heading))" }}
          >
            {!shouldShowPrices(settings) ? (
              <span className="text-xs font-normal text-muted-foreground">
                {t("تواصل معنا للسعر", "Contact us for price")}
              </span>
            ) : minPrice > 0 ? (
              minPrice === maxPrice ? (
                <>
                  <span>{formatPrice(minPrice, currency, lang)}</span>
                  {price.was && (
                    <span className="text-xs font-normal text-muted-foreground line-through">
                      {formatPrice(price.was, currency, lang)}
                    </span>
                  )}
                  <ApproxPrice amount={minPrice} className="basis-full" />
                </>
              ) : (
                <>
                  <span>
                    {t("من", "From")} {formatPrice(minPrice, currency, lang)}
                  </span>
                  {price.was && (
                    <span className="text-xs font-normal text-muted-foreground line-through">
                      {formatPrice(price.was, currency, lang)}
                    </span>
                  )}
                  <ApproxPrice amount={minPrice} className="basis-full" />
                </>
              )
            ) : (
              <span>{t("السعر عند الطلب", "Price on request")}</span>
            )}
          </div>
          {lengths && <p className="mt-0.5 text-xs text-muted-foreground">{lengths}</p>}
          {/* The colours come last (name, then price, then swatches), in a row of one height
              on every card, so a row's prices still line up when some cards have none. */}
          {settings?.product_card_color_dots !== false && (
            <div className="flex h-4 items-center">
              <ColorDots variants={variants} product={product} maxVisible={4} />
            </div>
          )}
        </div>
      </Link>

      {/* Quick add, shown over the photo on hover (a mouse): outside the card's link, so its
          buttons are buttons of their own and never a click on the link. The box takes the
          photo's own shape to sit at its foot. */}
      {!isOos &&
        settings?.product_card_quick_add !== false &&
        !isCatalogMode(settings) &&
        quickAddPlan.kind !== "none" && (
          <div
            className={`${PRODUCT_PHOTO_CLASS[productCardRatio(settings)]} pointer-events-none absolute inset-x-0 top-0 z-20`}
          >
            {/* It follows the photo: in after it, rising a little; out at once. */}
            <div className="absolute bottom-2 inset-x-2 translate-y-(--motion-distance-small) opacity-0 transition-[opacity,translate] duration-(--motion-quick) ease-(--motion-ease-smooth) pointer-events-none group-data-hover:translate-y-0 group-data-hover:opacity-100 group-data-hover:duration-(--motion-fast) group-data-hover:delay-(--motion-fast) group-data-hover:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100 group-focus-within:pointer-events-auto">
              <QuickAddPopover product={product} variants={variants} plan={quickAddPlan} />
            </div>
            {/* A phone or a tablet has no hover: one bag button opens the sheet with the same
                choices, or goes straight to the page the product needs (to be made to measure,
                details, a booking's day). */}
            <Button
              type="button"
              variant="ghost"
              size="icon-touch"
              onClick={() =>
                quickAddPlan.kind === "page"
                  ? quickAdd.openPage(quickAddPlan.reason)
                  : setQuickAddOpen(true)
              }
              aria-label={
                quickAddPlan.kind === "page"
                  ? `${pageWords(quickAddPlan.reason, customWord, t)}: ${displayName}`
                  : t(`إضافة ${displayName} إلى السلة`, `Add ${displayName} to bag`)
              }
              className="group/icon pointer-events-auto absolute bottom-1 end-1 rounded-full bg-transparent shadow-none hover:bg-transparent lg:hidden"
            >
              <span className="grid size-8 place-items-center rounded-full bg-background/85 text-foreground shadow-xs backdrop-blur-xs transition-transform duration-(--motion-quick) group-hover/icon:scale-110">
                {quickAddPlan.kind === "page" ? (
                  <PageIcon reason={quickAddPlan.reason} className="h-4 w-4" />
                ) : (
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
            </Button>
          </div>
        )}
      {quickAddOpen && (
        <Suspense
          fallback={
            <span
              role="status"
              className="absolute bottom-2 end-2 z-30 rounded-md bg-background px-2 py-1 text-xs shadow"
            >
              {t("جارٍ التحميل…", "Loading…")}
            </span>
          }
        >
          <QuickAddSheet product={product} onOpenChange={setQuickAddOpen} />
        </Suspense>
      )}

      {/* Quick View Modal */}
      {showQuickView && quickViewVisited && (
        <Suspense
          fallback={
            <span
              role="status"
              className="absolute top-12 end-2 z-30 rounded-md bg-background px-2 py-1 text-xs shadow"
            >
              {t("جارٍ التحميل…", "Loading…")}
            </span>
          }
        >
          <QuickViewModal
            open={quickViewOpen}
            onOpenChange={setQuickViewOpen}
            product={product}
            brandSlug={brand.slug}
          />
        </Suspense>
      )}
    </div>
  );
}
