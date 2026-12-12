import { fetchReturnPolicyBySlug } from "@/lib/data/returns";
import { productGoogleData } from "@/features/product-page/lib/google-data";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  useStorefront,
  formatPrice,
  pickName,
  pickDescription,
  useStoreModules,
} from "@/lib/storefront-context";
import { Card } from "@/components/ui/card";
import { useState, useMemo, useRef, useEffect } from "react";
import { formatSizeWithUnit } from "@/lib/format";
import { useVariantTranslations } from "@/lib/use-variant-translations";
import { isCatalogMode } from "@/lib/storefront-mode";
import { customFieldLabel, productInquiryUrl } from "@/features/product-page/lib/inquiry";
import { useStickyCtaOffset } from "@/hooks/use-sticky-cta-offset";
import { AddonSlot } from "@/components/addons/AddonSlot";
import { useAddons } from "@/components/addons/AddonsProvider";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { trackProductEngagement } from "@/lib/storefront-tracking";
import { toast } from "sonner";
import { storeLayoutData } from "@/features/storefront-shell/lib/layout-data";
import { trackStorefrontEvent } from "@/lib/storefront-analytics";
import {
  fetchBestSellerRows,
  fetchProductDetail,
  fetchProductDetailByBrandSlug,
  storefrontKeys,
  storefrontQueries,
  type RecommendationProduct,
  type StorefrontProductDetail as Product,
  type StorefrontVariant as Variant,
} from "@/lib/data/storefront";
import {
  matchingVariantsFor,
  offeredSizes,
  outOfStockByValue,
  shownVariantImage,
  choiceUnavailable,
  readyChoiceGone,
  unchosenOptions,
  fieldPriceDelta,
  sortVariants,
  uniqueOptionValues,
  resolveProductAxes,
  showsCustomSizing,
  tailoringState,
  workshopNotesShown,
  type VariantSelection,
} from "@/features/product-page/lib/variant-options";
import { madeToOrderLimit } from "@/lib/product-availability";
import {
  discountPercentFor,
  displayPriceFor,
  matchingPriceRange,
  originalPriceFor,
  wasPriceVariant,
} from "@/features/product-page/lib/pdp-pricing";
import type { CustomField } from "@/features/product-page/types";
import {
  galleryMaxWidth,
  galleryRatioClass,
  productMediaList,
} from "@/features/product-page/lib/product-media";
import {
  PDP_BEST_SELLER_LIMIT,
  useProductRecommendations,
} from "@/features/product-page/hooks/use-product-recommendations";
import {
  buyBarVariant,
  cartTargetVariant,
  productCartLine,
  productSelectionError,
} from "@/features/product-page/lib/cart-line";
import { ProductGallery } from "@/features/product-page/components/ProductGallery";
import { ProductOptionPickers } from "@/features/product-page/components/ProductOptionPickers";
import { ProductAddonsPicker } from "@/features/product-page/components/ProductAddonsPicker";
import { ProductCustomFields } from "@/features/product-page/components/ProductCustomFields";
import { TailoringNotesField } from "@/features/product-page/components/TailoringNotesField";
import { ProductMobileBuyBar } from "@/features/product-page/components/ProductMobileBuyBar";
import { productHead } from "@/features/product-page/lib/product-head";
import { productDeliveryLine } from "@/features/product-page/lib/delivery-line";
import { ProductAccordion } from "@/components/storefront/ProductAccordion";
import { BundleOffer } from "@/components/storefront/BundleOffer";
import { ReturnsLine } from "@/components/storefront/ReturnsLine";
import { ProductReviews } from "@/features/product-page/components/ProductReviews";
import {
  fetchProductReviews,
  reviewsQueries,
  type ProductReviews as ProductReviewsData,
} from "@/lib/data/reviews";
import { rendersOnServer } from "@/features/product-page/lib/render-side";
import { openCartDrawer } from "@/lib/cart-drawer";
import { isMeasurementField } from "@/features/product-page/lib/quick-add";
import { chooseReadySize } from "@/features/product-page/lib/size-mode";
import { SocialProofBadge } from "@/features/product-page/components/SocialProofBadge";
import { ProductPagePending } from "@/features/product-page/components/ProductPagePending";
import { RecentlyViewed, recordRecentlyViewed } from "@/components/storefront/RecentlyViewed";
import { getProductRecentPurchaseCount } from "@/lib/storefront-social-proof";

import { RecommendationRail } from "@/features/product-page/components/RecommendationRail";
import { suggestionRail } from "@/features/product-page/lib/suggestions";
import { ProductBreadcrumb } from "@/features/product-page/components/ProductBreadcrumb";
import { ProductPurchaseActions } from "@/features/product-page/components/ProductPurchaseActions";
import { soldOnlyByBooking } from "@/lib/bookings/service";
import { useServiceBookingTerms } from "@/features/product-page/hooks/use-service-booking-terms";
import { ServicePurchasePanel } from "@/features/product-page/components/ServicePurchasePanel";
import { ServiceMobileBookBar } from "@/features/product-page/components/ServiceMobileBookBar";
import { useVariantSelectionSync } from "@/features/product-page/hooks/use-variant-selection-sync";
import { ProductTitleAndPrice } from "@/features/product-page/components/ProductTitleAndPrice";
import { ProductUnavailable } from "@/features/product-page/components/ProductUnavailable";
import { resolveInitialLang } from "@/features/storefront-shell/lib/initial-lang";
export const Route = createFileRoute("/$slug/product/$id")({
  loader: async ({ params, location, parentMatchPromise }) => {
    const initialLang = await resolveInitialLang(params.slug, location?.search);

    // One round trip, not two: the product (matched to the store by a join) and the best sellers are
    // asked for at once, beside the store layout's own call, instead of after a lookup of the store.
    // The "you may also like" products are in that layout call already (same columns, same order).
    const productRequest = fetchProductDetailByBrandSlug(params.slug, params.id);
    // The "Purchased N times" badge is part of the same round trip, so it is in the page that is
    // sent and nothing moves when it would otherwise arrive later. It never rejects.
    const socialProofRequest = getProductRecentPurchaseCount(params.slug, params.id);
    // In the browser the page opens on the product; the rest arrives after (`rendersOnServer`).
    const server = rendersOnServer();
    const bestSellersRequest = server
      ? fetchBestSellerRows(params.slug, PDP_BEST_SELLER_LIMIT)
      : Promise.resolve(undefined);
    const reviewsRequest = server
      ? fetchProductReviews(params.slug, params.id) // never rejects
      : Promise.resolve(undefined);
    const returnPolicyRequest = server
      ? fetchReturnPolicyBySlug(params.slug) // never rejects
      : Promise.resolve(undefined);
    // Whichever way this loader ends, a request nobody awaits must not become an unhandled rejection.
    for (const request of [productRequest, bestSellersRequest]) request.catch(() => undefined);
    const layout = storeLayoutData((await parentMatchPromise).loaderData);
    const brand = layout.brand;
    if (!brand) throw notFound();

    let product = await productRequest;
    if (!product && typeof brand.id === "string") {
      // Not an id (an old name-style address) or not found by id: the slower name lookup.
      product = await fetchProductDetail(brand.id, params.id);
    }
    // A product that does not exist is a 404 (it used to be a 200 page that said "not found").
    if (!product) throw notFound();

    return {
      brand,
      product,
      recommendationCatalog: (layout.bootstrapData?.products ??
        []) as unknown as RecommendationProduct[],
      bestSellerRows: await bestSellersRequest,
      socialProofCount: await socialProofRequest,
      productReviews: await reviewsRequest,
      returnPolicy: await returnPolicyRequest,
      initialLang,
      // For the page's Google data: the store's currency, kind and prices, how it delivers.
      ...productGoogleData(layout),
    };
  },
  head: productHead,
  component: ProductDetail,
  // A tap from a card shows the page's shape at once while the product is read.
  pendingComponent: ProductPagePending,
  // Inside the store, as a missing category is: the layout's own screen says the store does not exist.
  notFoundComponent: ProductUnavailable,
});

function ProductDetail({ splatId }: { splatId?: string } = {}) {
  const loaderData = Route.useLoaderData() as
    | {
        product: Product | null;
        recommendationCatalog: RecommendationProduct[];
        bestSellerRows: Array<{ product_id: string; units_sold: number }>;
        socialProofCount?: number | null;
        productReviews?: ProductReviewsData | null;
      }
    | undefined;
  const params = Route.useParams() as any;
  // A link may name a size (`?variant=`, the shopping feed's links do): the page opens on it; a
  // card's "tailor to your measurements" opens it on tailoring (`?mode=custom`).
  const linkSearch = Route.useSearch() as { variant?: string; mode?: string };
  const linkedVariantId = linkSearch.variant ?? null;
  const id = splatId || params?.id || params?._splat || params?.["_"] || params?.["$"] || "";
  const { brand, settings, currency, lang, t, addToCart, isWishlisted, toggleWishlist } =
    useStorefront();
  const { addons } = useAddons();
  const { vocabulary } = useVocabulary();
  const modules = useStoreModules();
  // A services store's booking rules: a service's page shows its booking terms.
  const serviceTerms = useServiceBookingTerms(Boolean(modules.bookings));
  const navigate = useNavigate();
  const [mediaIdx, setMediaIdx] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [cfValues, setCfValues] = useState<Record<string, string>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedFabric, setSelectedFabric] = useState<string | null>(null);
  const [selectedOptionFour, setSelectedOptionFour] = useState<string | null>(null);
  const [selectedOptionFive, setSelectedOptionFive] = useState<string | null>(null);
  const [sizeMode, setSizeMode] = useState<"ready" | "custom">(
    linkSearch.mode === "custom" ? "custom" : "ready",
  );
  const [measurementsApplied, setMeasurementsApplied] = useState(false);
  const [measurementsProblem, setMeasurementsProblem] = useState<string | null>(null);
  const [tailoringNotes, setTailoringNotes] = useState("");
  const [uploadingField, setUploadingField] = useState<Record<string, boolean>>({});
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const galleryTouchStartX = useRef<number | null>(null);

  // Links shared with a corrupted id ("…-b5/a-33d84/9e04b8": a "7" turned into
  // "/") are repaired from the full path and tried after the id itself.
  const repairedId = useMemo(() => {
    if (typeof window === "undefined") return null;
    const match = window.location.pathname.match(/\/product\/(.+)$/i);
    const suffix = match?.[1] ? decodeURIComponent(match[1]) : id;
    const repaired = suffix.replace(/\//g, "7").trim();
    return repaired && repaired !== id ? repaired : null;
  }, [id]);

  const { data: product, isLoading } = useQuery({
    ...storefrontQueries.product(brand, id, repairedId ? [repairedId] : []),
    initialData: loaderData?.product ?? undefined,
  });

  // When the repaired id found the product, show the canonical URL.
  useEffect(() => {
    if (!product || !repairedId || product.id !== repairedId) return;
    if (typeof window !== "undefined" && window.history?.replaceState) {
      window.history.replaceState(null, "", `/${brand.slug}/product/${product.id}`);
    }
  }, [product, repairedId, brand.slug]);

  useEffect(() => {
    if (!product) return;
    if (brand?.slug && product?.id) {
      recordRecentlyViewed(brand.slug, product.id);
    }
    const first = product.product_variants?.[0];
    trackStorefrontEvent(
      "view_item",
      {
        currency,
        value: Number(first?.selling_price ?? 0),
        content_ids: [product.id],
        content_type: "product",
        items: [
          {
            item_id: product.id,
            item_name: pickName(lang, product),
            price: Number(first?.selling_price ?? 0),
          },
        ],
      },
      product.id,
    );
  }, [product, currency, lang, brand?.slug]);

  const stickyCtaRef = useStickyCtaOffset<HTMLDivElement>();

  const socialProofQuery = useQuery({
    queryKey: storefrontKeys.socialProof(brand.slug, product?.id),
    queryFn: async () => {
      if (!brand?.slug || !product?.id) return null;
      return getProductRecentPurchaseCount(brand.slug, product.id);
    },
    // The loader asked in the same round trip as the product: no second request after the page shows.
    initialData: loaderData?.socialProofCount,
    enabled: Boolean(brand?.id && product?.id && settings?.social_proof_enabled !== false),
    staleTime: 10 * 60_000,
  });

  // In the browser the loader leaves the reviews to this query (`rendersOnServer`).
  const { data: productReviews } = useQuery({
    ...reviewsQueries.product(brand.slug, product?.id ?? ""),
    initialData: loaderData?.productReviews,
  });

  const { relatedProducts, bestSellingProducts } = useProductRecommendations({
    brand,
    product,
    initialCatalog: loaderData?.recommendationCatalog ?? undefined,
    initialBestSellerRows: loaderData?.bestSellerRows ?? undefined,
  });

  const variants = useMemo<Variant[]>(() => {
    return sortVariants(product?.product_variants ?? []);
  }, [product]);
  const variant = variantId ? variants.find((v) => v.id === variantId) : null;

  const uniqueColors = useMemo(() => uniqueOptionValues(variants, (v) => v.color), [variants]);

  const uniqueSizes = useMemo(() => offeredSizes(variants), [variants]);

  const uniqueFabrics = useMemo(() => uniqueOptionValues(variants, (v) => v.fabric), [variants]);

  const uniqueFour = useMemo(() => uniqueOptionValues(variants, (v) => v.option_four), [variants]);

  const uniqueFive = useMemo(() => uniqueOptionValues(variants, (v) => v.option_five), [variants]);

  const allOptionTerms = useMemo(() => {
    return [...uniqueSizes, ...uniqueColors, ...uniqueFabrics, ...uniqueFour, ...uniqueFive];
  }, [uniqueSizes, uniqueColors, uniqueFabrics, uniqueFour, uniqueFive]);

  useVariantTranslations(allOptionTerms, lang === "ar" ? "ar" : "en");

  const storeVertical = settings?.store_vertical ?? null;
  const { axes: resolvedAxes, isVisualColorAxis } = useMemo(
    () =>
      resolveProductAxes({
        product,
        addons,
        storeVertical,
        lang: lang === "ar" ? "ar" : "en",
        offered: {
          size: uniqueSizes,
          color: uniqueColors,
          fabric: uniqueFabrics,
          four: uniqueFour,
          five: uniqueFive,
        },
      }),
    [
      product,
      addons,
      storeVertical,
      lang,
      uniqueSizes,
      uniqueColors,
      uniqueFabrics,
      uniqueFour,
      uniqueFive,
    ],
  );

  // Dynamic out of stock maps for each option dimension, checking current other active options
  const optionSelection = useMemo<VariantSelection>(
    () => ({
      size: selectedSize,
      color: selectedColor,
      fabric: selectedFabric,
      four: selectedOptionFour,
      five: selectedOptionFive,
    }),
    [selectedSize, selectedColor, selectedFabric, selectedOptionFour, selectedOptionFive],
  );
  // The chosen variant's photo, else a fitting one's, else the chosen colour's (see previewVariant).
  const shownImage = shownVariantImage(variant, variants, optionSelection);
  const media = useMemo(() => productMediaList(product, shownImage), [product, shownImage]);
  useEffect(() => {
    if (!shownImage) return;
    const idx = media.findIndex((m) => m.url === shownImage);
    if (idx !== -1) setMediaIdx(idx);
  }, [shownImage, media]);

  const isColorOutOfStock = useMemo(
    () => outOfStockByValue(variants, "color", uniqueColors, optionSelection),
    [variants, uniqueColors, optionSelection],
  );

  const isSizeOutOfStock = useMemo(
    () => outOfStockByValue(variants, "size", uniqueSizes, optionSelection),
    [variants, uniqueSizes, optionSelection],
  );

  const isFabricOutOfStock = useMemo(
    () => outOfStockByValue(variants, "fabric", uniqueFabrics, optionSelection),
    [variants, uniqueFabrics, optionSelection],
  );

  useVariantSelectionSync({
    linkedVariantId,
    variants,
    variantId,
    setVariantId,
    uniqueSizes,
    uniqueColors,
    uniqueFabrics,
    uniqueFour,
    uniqueFive,
    selectedSize,
    setSelectedSize,
    selectedColor,
    setSelectedColor,
    selectedFabric,
    setSelectedFabric,
    selectedOptionFour,
    setSelectedOptionFour,
    selectedOptionFive,
    setSelectedOptionFive,
  });

  // Dynamic image swapping based on selected color name matching media filename/URL
  useEffect(() => {
    if (!selectedColor) return;
    const colorLower = selectedColor.toLowerCase();
    const idx = media.findIndex((m) => {
      if (m.type !== "image") return false;
      const urlLower = m.url.toLowerCase();
      return urlLower.includes(colorLower) || urlLower.includes(encodeURIComponent(colorLower));
    });
    if (idx !== -1) {
      setMediaIdx(idx);
    }
  }, [selectedColor, media]);

  // The store's limit on made-to-order pieces of this product. Used up: it is sold as a ready
  // piece only (no measurements or options to fill, a ready size that must be in stock).
  const madeToOrder = madeToOrderLimit(product);
  const customFields = useMemo<CustomField[]>(
    () =>
      Array.isArray(product?.custom_fields) && !madeToOrder.closed
        ? (product!.custom_fields as CustomField[])
        : [],
    [product, madeToOrder.closed],
  );

  const hasMeasurementFields = customFields.some((f) => isMeasurementField(f.key));
  const visibleCustomFields = hasMeasurementFields
    ? customFields.filter((field) => !isMeasurementField(field.key))
    : customFields;

  useEffect(() => {
    if (!product?.id) return;
    const key = `product-view:${product.id}:${new Date().toISOString().slice(0, 10)}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Storage can be unavailable (private mode, quota) — safe to continue either way.
    }
    void trackProductEngagement(brand.slug, product.id, "view");
  }, [brand.slug, product?.id]);

  const { data: customizationOptions = [] } = useQuery({
    ...storefrontQueries.customizationOptions(brand),
    enabled: Boolean(brand.id),
  });

  const applicableAddons = useMemo(() => {
    if (!product?.id || !customizationOptions.length) return [];
    return customizationOptions.filter((c: any) => {
      const pIds = c.product_ids;
      if (!pIds || !Array.isArray(pIds) || pIds.length === 0) return true;
      return pIds.includes(product.id);
    });
  }, [product?.id, customizationOptions]);

  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectedAddOnPrice = useMemo(() => {
    let total = 0;
    for (const f of customFields) {
      total += fieldPriceDelta(f, cfValues[f.key]);
    }
    for (const addonId of selectedAddonIds) {
      const opt = applicableAddons.find((a: any) => a.id === addonId);
      if (opt) {
        total += Number(opt.price_delta || 0);
      }
    }
    return total;
  }, [customFields, cfValues, selectedAddonIds, applicableAddons]);

  const basePrice = Number(product?.base_price || 0);

  // Find all variants that match the currently selected attributes (even if partially selected)
  const matchingVariants = useMemo(
    () => matchingVariantsFor(variants, optionSelection),
    [variants, optionSelection],
  );

  // Compute prices for matching variants
  const matchingPrices = useMemo(() => {
    return matchingVariants.map((v) => Number(v.selling_price || basePrice) + selectedAddOnPrice);
  }, [matchingVariants, basePrice, selectedAddOnPrice]);

  // Derived flags + effect run before any early return so hook order is stable.
  const isMadeToOrder = Boolean(product?.is_made_to_order) && !madeToOrder.closed;
  const hasCustomFields = customFields.length > 0;
  const chooseReady = () =>
    chooseReadySize({ setSizeMode, setErrorMsg, setCfValues, setMeasurementsApplied });
  const { hasReadySizes, showSizeModeToggle, isTailoringActive, tailoredOnly } = tailoringState({
    isMadeToOrder,
    offeredSizes: uniqueSizes,
    hasCustomFields,
    madeToOrderModule: Boolean(modules.made_to_order),
    sizeMode,
  });

  useEffect(() => {
    if (tailoredOnly) {
      setSizeMode("custom");
    }
  }, [tailoredOnly]);

  // Measurements finished: the message that asked for them goes.
  useEffect(() => {
    if (measurementsApplied) setErrorMsg(null);
  }, [measurementsApplied]);

  // A made-to-order piece cannot be asked for in more pieces than the store can still make.
  useEffect(() => {
    if (isTailoringActive && madeToOrder.left !== null && madeToOrder.left > 0) {
      setQty((q) => Math.min(q, madeToOrder.left as number));
    }
  }, [isTailoringActive, madeToOrder.left]);

  if (isLoading && !product) {
    // The same shape as a tap's wait, in the store's own photo frame.
    return <ProductPagePending />;
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-lg p-8 text-center">
        <Card className="p-8">
          <p className="mb-4">{t("لم يتم العثور على المنتج.", "Product not found.")}</p>
          <Link to="/$slug" params={{ slug: brand.slug }} className="underline">
            {t("العودة للرئيسية", "Back to home")}
          </Link>
        </Card>
      </div>
    );
  }

  const hasVariants = variants.length > 0;

  const { min: minMatchingPrice, max: maxMatchingPrice } = matchingPriceRange(
    matchingPrices,
    basePrice,
    selectedAddOnPrice,
  );

  // The unique matched variant's price, else the lowest matching price.
  const displayPrice = displayPriceFor(
    matchingVariants,
    basePrice,
    selectedAddOnPrice,
    minMatchingPrice,
  );

  const maxStock = Number(variant?.stock_main ?? 0) + Number(variant?.stock_incubator ?? 0);

  const displayName = pickName(lang, product);
  const displayDescription = pickDescription(lang, product);
  // A service is booked, not bought: its own panel, terms and mobile bar.
  const isService = soldOnlyByBooking(product, modules);
  const bookingTerms = isService ? serviceTerms(lang === "ar") : null;
  const serviceFromPrice = Math.min(
    ...(product.product_variants ?? []).map((v) => Number(v.selling_price) || Infinity),
  );
  const bundleItems = relatedProducts.filter((item) => item.item_kind !== "service").slice(0, 3);
  // One rail under the page, leaving out what the bundle already offers (suggestions.ts).
  const suggestions = suggestionRail({
    related: relatedProducts,
    bestSelling: bestSellingProducts,
    exclude: isService ? [] : bundleItems.map((item) => item.id),
  });

  const cfLabel = (f: CustomField) => customFieldLabel(f, lang);

  const primary = settings.primary_color || "#111111";

  const scrollToOptions = () => {
    optionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const selectedVariantOutOfStock = choiceUnavailable({
    variant,
    variants,
    product,
    isTailoringActive,
    selection: optionSelection,
  });

  // A colour or size with no ready piece, on a piece the store can make: it is offered at once.
  const tailorInstead =
    showSizeModeToggle && sizeMode === "ready" && readyChoiceGone(variants, optionSelection);
  const tailoringTime = tailorInstead
    ? productDeliveryLine({ settings, lang, madeForShopper: true })
    : null;

  const unchosenLabels = unchosenOptions(
    optionSelection,
    {
      size: uniqueSizes,
      color: uniqueColors,
      fabric: uniqueFabrics,
      four: uniqueFour,
      five: uniqueFive,
    },
    isTailoringActive,
  ).map((axis) => resolvedAxes[axis].label);

  const validate = (): string | null =>
    productSelectionError({
      showSizeModeToggle,
      sizeMode,
      hasVariants,
      variant,
      hasMeasurementFields,
      measurementsApplied,
      visibleCustomFields,
      cfValues,
      hasCustomFields,
      uniqueSizes,
      isTailoringActive,
      cfLabel,
      unchosenLabels,
      measurementsProblem,
      t,
    });

  // The piece the cart gets; the phone's bar names it once nothing is left to choose.
  const targetVariant = cartTargetVariant({
    isTailoringActive,
    variant,
    matchingVariants,
    variants,
    selectedColor,
  });

  const doAdd = (thenBuy = false): boolean => {
    if (isCatalogMode(settings)) return false;
    const err = validate();
    if (err) {
      setErrorMsg(err);
      toast.error(err);
      scrollToOptions();
      return false;
    }

    if (!targetVariant && hasVariants && !isTailoringActive) {
      const msg = t("يرجى اختيار خيار أولاً", "Please select an option first");
      setErrorMsg(msg);
      toast.error(msg);
      scrollToOptions();
      return false;
    }
    setErrorMsg(null);

    if (tailoringNotes.trim()) {
      try {
        localStorage.setItem(`pura_guest_tailoring_notes_${brand.slug}`, tailoringNotes.trim());
      } catch {
        // localStorage can be unavailable (private mode, quota) — draft just won't persist.
      }
    }

    addToCart(
      productCartLine({
        showSizeModeToggle,
        sizeMode,
        visibleCustomFields,
        cfValues,
        measurementsApplied,
        isMeasurementField,
        lang,
        applicableAddons,
        selectedAddonIds,
        currency,
        t,
        tailoringNotes,
        vocabulary,
        targetVariant,
        isTailoringActive,
        madeToOrderLeft: madeToOrder.left,
        product,
        displayName,
        media,
        displayPrice,
        originalPriceWithAddons,
        selectedColor,
        selectedFabric,
        selectedOptionFour,
        selectedOptionFive,
        qty,
      }) as any,
    );
    if (thenBuy) {
      navigate({ to: "/$slug/checkout", params: { slug: brand.slug } });
    } else if (!openCartDrawer()) {
      // The cart opens on what was added; a page with no drawer says so in a toast.
      toast.success(t("تمت الإضافة إلى السلة", "Added to cart"));
    }
    return true;
  };

  const isRange = minMatchingPrice !== maxMatchingPrice;
  const priceLabel = isRange
    ? `${formatPrice(minMatchingPrice, currency, lang)} – ${formatPrice(maxMatchingPrice, currency, lang)}`
    : displayPrice > 0
      ? formatPrice(displayPrice, currency, lang)
      : t("السعر عند الطلب", "Price on request");

  // Calculate original price only when displaying a single price
  const originalPrice = originalPriceFor({
    isRange,
    variant: wasPriceVariant(variant, matchingVariants),
    basePrice,
    productOriginalPrice: Number((product as any).original_price || 0),
  });
  const originalPriceWithAddons = originalPrice > 0 ? originalPrice + selectedAddOnPrice : 0;
  const discountPercent = discountPercentFor(originalPriceWithAddons, displayPrice);
  const priceRange = { min: minMatchingPrice, max: maxMatchingPrice };

  const inquiryUrl = productInquiryUrl({
    settings,
    lang,
    brandName: lang === "ar" ? brand.name_ar || brand.name_en : brand.name_en,
    productName: displayName,
    priceLabel,
    variantLabel: variant
      ? [
          showsCustomSizing({ showSizeModeToggle, sizeMode, hasReadySizes, isTailoringActive })
            ? vocabulary.custom_sizing?.[lang] || t("قياس خاص", "Custom Sizing")
            : formatSizeWithUnit(variant.size, variant.size_unit, lang),
          variant.color,
          variant.fabric,
        ]
          .filter(Boolean)
          .join(" · ")
      : null,
  });

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 sm:py-8 pb-28 md:pb-10 overflow-x-clip w-full max-w-full">
      <ProductBreadcrumb category={product.category} displayName={displayName} />
      <div className="grid md:grid-cols-12 gap-6 lg:gap-10 items-start w-full max-w-full">
        <ProductGallery
          displayName={displayName}
          galleryRatioClass={galleryRatioClass(settings?.pdp_gallery_aspect_ratio)}
          galleryMaxWidth={galleryMaxWidth(settings?.pdp_gallery_aspect_ratio)}
          galleryTouchStartX={galleryTouchStartX}
          media={media}
          mediaIdx={mediaIdx}
          primary={primary}
          product={product}
          setMediaIdx={setMediaIdx}
          settings={settings}
          t={t}
        />

        <div className="md:col-span-7 w-full min-w-0 overflow-x-clip">
          <ProductTitleAndPrice
            currency={currency}
            discountPercent={discountPercent}
            displayName={displayName}
            displayPrice={displayPrice}
            isWishlisted={isWishlisted}
            lang={lang}
            madeForShopper={Boolean(product.is_made_to_order) && isTailoringActive}
            onChooseReady={showSizeModeToggle ? chooseReady : undefined}
            originalPrice={originalPrice}
            priceLabel={priceLabel}
            priceRange={priceRange}
            product={product}
            reviews={productReviews}
            settings={settings}
            t={t}
            toggleWishlist={toggleWishlist}
          />

          {settings?.social_proof_enabled !== false && socialProofQuery.data && (
            <SocialProofBadge count={socialProofQuery.data} lang={lang} />
          )}

          {!isService && (hasVariants || customFields.length > 0) && (
            <ProductOptionPickers
              hasReadySizes={hasReadySizes}
              hasVariants={hasVariants}
              isColorOutOfStock={isColorOutOfStock}
              isFabricOutOfStock={isFabricOutOfStock}
              isMadeToOrder={isMadeToOrder}
              isMeasurementField={isMeasurementField}
              isSizeOutOfStock={isSizeOutOfStock}
              isTailoringActive={isTailoringActive}
              isVisualColorAxis={isVisualColorAxis}
              lang={lang}
              optionsRef={optionsRef}
              primary={primary}
              product={product}
              resolvedAxes={resolvedAxes}
              selectedColor={selectedColor}
              selectedFabric={selectedFabric}
              selectedOptionFive={selectedOptionFive}
              selectedOptionFour={selectedOptionFour}
              selectedSize={selectedSize}
              setCfValues={setCfValues}
              setErrorMsg={setErrorMsg}
              setMeasurementsApplied={setMeasurementsApplied}
              setQty={setQty}
              setSelectedColor={setSelectedColor}
              setSelectedFabric={setSelectedFabric}
              setSelectedOptionFive={setSelectedOptionFive}
              setSelectedOptionFour={setSelectedOptionFour}
              setSelectedSize={setSelectedSize}
              setSizeMode={setSizeMode}
              setVariantId={setVariantId}
              showSizeModeToggle={showSizeModeToggle}
              sizeMode={sizeMode}
              t={t}
              tailorInstead={tailorInstead}
              tailoringTime={tailoringTime}
              uniqueColors={uniqueColors}
              uniqueFabrics={uniqueFabrics}
              uniqueFive={uniqueFive}
              uniqueFour={uniqueFour}
              uniqueSizes={uniqueSizes}
              variantId={variantId}
              variants={variants}
              vocabulary={vocabulary}
            />
          )}

          {!isService && applicableAddons.length > 0 && (
            <ProductAddonsPicker
              applicableAddons={applicableAddons}
              currency={currency}
              lang={lang}
              selectedAddonIds={selectedAddonIds}
              settings={settings}
              t={t}
              toggleAddon={toggleAddon}
            />
          )}

          <AddonSlot
            placement="storefront.product.afterOptions"
            props={{
              product,
              customFields,
              cfValues,
              setCfValues,
              sizeMode,
              onApplied: (applied: boolean, problem: string | null) => {
                setMeasurementsApplied(applied);
                setMeasurementsProblem(problem);
              },
            }}
          />

          {!isService &&
            visibleCustomFields.length > 0 &&
            (!showSizeModeToggle || sizeMode === "custom") && (
              <ProductCustomFields
                brand={brand}
                cfLabel={cfLabel}
                cfValues={cfValues}
                lang={lang}
                setCfValues={setCfValues}
                setErrorMsg={setErrorMsg}
                setUploadingField={setUploadingField}
                showSizeModeToggle={showSizeModeToggle}
                sizeMode={sizeMode}
                t={t}
                uploadingField={uploadingField}
                visibleCustomFields={visibleCustomFields}
                vocabulary={vocabulary}
              />
            )}

          {/* Notes for the workshop: with every piece being made for the shopper. */}
          {workshopNotesShown({
            isService,
            isTailoringActive,
            madeToOrderModule: Boolean(modules.made_to_order),
          }) && (
            <TailoringNotesField
              value={tailoringNotes}
              onChange={setTailoringNotes}
              lang={lang}
              t={t}
              vocabulary={vocabulary}
            />
          )}

          <AddonSlot
            placement="storefront.product.afterCta"
            props={{
              product,
              selectedSize,
              onSelectSize: (sz: string) => setSelectedSize(sz),
            }}
          />

          {/* A service is sold only with a booking: "Book", no cart buttons. */}
          {isService ? (
            <ServicePurchasePanel product={product} />
          ) : (
            <ProductPurchaseActions
              brand={brand}
              doAdd={doAdd}
              errorMsg={errorMsg}
              inquiryUrl={inquiryUrl}
              isTailoringActive={isTailoringActive}
              lang={lang}
              maxStock={maxStock}
              tailoringLeft={madeToOrder.left}
              product={product}
              qty={qty}
              selectedVariantOutOfStock={selectedVariantOutOfStock}
              setQty={setQty}
              settings={settings}
              t={t}
              variant={variant}
              vocabulary={vocabulary}
            />
          )}

          {!isService && <ReturnsLine className="mt-3" />}

          {/* The description, the details, delivery and returns, the size guide: drawn once, here. */}
          <ProductAccordion
            description={displayDescription}
            product={product}
            hasSizeGuide={Boolean(
              modules?.size_guide || (product?.size_guide_id && !product?.size_guide_hidden),
            )}
            bookingTerms={bookingTerms}
            deliveryKinds={{ ready: !isMadeToOrder || hasReadySizes, tailored: isMadeToOrder }}
          />

          {!isService && bundleItems.length > 0 && (
            <BundleOffer
              mainProduct={product}
              mainVariant={variant}
              madeToOrderChoice={isTailoringActive}
              madeToOrderModule={Boolean(modules.made_to_order)}
              bundleItems={bundleItems}
            />
          )}
        </div>

        {/* Mobile sticky purchase bar. Publishes its height so bottom-fixed
            overlays (consent banner) stack above it rather than over it. */}
        {isService ? (
          <ServiceMobileBookBar
            productId={product.id}
            fromPrice={Number.isFinite(serviceFromPrice) ? serviceFromPrice : 0}
            askUrl={inquiryUrl}
          />
        ) : (
          <ProductMobileBuyBar
            brand={brand}
            doAdd={doAdd}
            hasReadySizes={hasReadySizes}
            inquiryUrl={inquiryUrl}
            isTailoringActive={isTailoringActive}
            lang={lang}
            priceLabel={priceLabel}
            priceShown={{ ...priceRange, price: displayPrice, was: originalPriceWithAddons }}
            primary={primary}
            product={product}
            scrollToOptions={scrollToOptions}
            selectedVariantOutOfStock={selectedVariantOutOfStock}
            settings={settings}
            showSizeModeToggle={showSizeModeToggle}
            sizeMode={sizeMode}
            stickyCtaRef={stickyCtaRef}
            t={t}
            variant={buyBarVariant(targetVariant, variant, unchosenLabels)}
            vocabulary={vocabulary}
          />
        )}
      </div>

      {productReviews && <ProductReviews reviews={productReviews} lang={lang} />}

      {suggestions.length > 0 && (
        <div className="mt-10 border-t pt-8 sm:mt-14 sm:pt-10">
          <RecommendationRail
            title={t("قد يعجبك أيضاً", "You may also like")}
            products={suggestions}
          />
        </div>
      )}

      {/* Layer 2 Recently Viewed Carousel */}
      {settings?.recently_viewed_enabled !== false && (
        <RecentlyViewed excludeProductId={product.id} />
      )}
    </div>
  );
}
