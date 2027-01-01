import { ServicePricingFields } from "@/features/inventory/components/ServicePricingFields";
import { ProductOffSaleField } from "@/features/inventory/components/ProductOffSaleField";
import { ProductFactsFields } from "@/features/inventory/components/ProductFactsFields";
import { ProductSeoFields } from "@/features/inventory/components/ProductSeoFields";
import { ServiceDetailsFields } from "@/features/inventory/components/ServiceDetailsFields";
import { ServicePackageFields } from "@/features/inventory/components/ServicePackageFields";
import { ServiceOptionsFields } from "@/features/inventory/components/ServiceOptionsFields";
import { ServiceBookingFields } from "@/features/inventory/components/ServiceBookingFields";
import type { ServicePricing } from "@/features/inventory/lib/service-pricing";
import { ItemKindPicker } from "@/features/inventory/components/ItemKindPicker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileText, Settings2, Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import { Switch } from "@/components/ui/switch";
import { BilingualField } from "@/components/bilingual-field";

import type { Product } from "@/features/inventory/types";

import { type ProductFormErrors } from "@/features/inventory/lib/product-form";
import type { Dispatch, SetStateAction } from "react";
import type { ProductForm } from "@/features/inventory/lib/product-form";
import type { ProductDialogData } from "@/features/inventory/hooks/use-product-dialog-data";

import { ProductAdvancedDetails } from "@/features/inventory/components/ProductAdvancedDetails";
import { SaleModeSection } from "@/features/inventory/components/SaleModeSection";
import { currencyLabel } from "@/lib/currency-label";
import { ProductCostField } from "@/features/inventory/components/ProductCostField";
import { NewProductSizesField } from "@/features/inventory/components/NewProductSizesField";
import { EditorFold } from "@/features/inventory/components/EditorFold";
import { ProductCategoryField } from "@/features/inventory/components/ProductCategoryField";
import { ProductMediaTab } from "@/features/inventory/components/ProductMediaTab";
import { setStoryPublished } from "@/lib/shoppable-stories";
/**
 * The product editor's first screen: what every product needs in view (its name, photos, price,
 * sizes, how it is sold, its category, shown or hidden), and the rest in folds that open on
 * demand (the ease-of-use review of 2026-11-28: the first tab held some fifteen sections, and
 * the photos were a tab of their own).
 */
export function ProductBasicTab({
  t,
  isAr,
  brandId,
  product,
  storeProfile,
  addonAxisDefaults,
  categoriesQ,
  sizeGuidesQ,
  form,
  setForm,
  errors,
  setErrors,
  advancedOpen,
  setAdvancedOpen,
  showExtraAxes,
  setShowExtraAxes,
  servicePricing,
  onServicePricing,
  pricingError,
  currency = "BHD",
  media,
}: {
  t: ReturnType<typeof useT>;
  isAr: boolean;
  brandId: string;
  product: Product | null;
  storeProfile: ProductDialogData["storeProfile"];
  addonAxisDefaults: ProductDialogData["addonAxisDefaults"];
  categoriesQ: ProductDialogData["categoriesQ"];
  sizeGuidesQ: ProductDialogData["sizeGuidesQ"];
  form: ProductForm;
  setForm: Dispatch<SetStateAction<ProductForm>>;
  errors: ProductFormErrors;
  setErrors: Dispatch<SetStateAction<ProductFormErrors>>;
  advancedOpen: boolean;
  setAdvancedOpen: Dispatch<SetStateAction<boolean>>;
  showExtraAxes: boolean;
  setShowExtraAxes: Dispatch<SetStateAction<boolean>>;
  /** A service's prices (null while they load, and for products). */
  servicePricing?: ServicePricing | null;
  onServicePricing?: (pricing: ServicePricing) => void;
  pricingError?: string | null;
  currency?: string;
  /** The photos and videos, drawn under the name. */
  media: {
    uploading: boolean;
    photoProgress: { done: number; total: number } | null;
    handleFilesPicked: (files: File[]) => Promise<void>;
    removeMedia: (index: number) => void;
    moveMedia: (index: number, direction: -1 | 1) => void;
  };
}) {
  const isService = form.item_kind === "service";
  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {storeProfile?.modules?.bookings && (
        <ItemKindPicker
          value={form.item_kind}
          isAr={isAr}
          onChange={(kind) =>
            setForm({
              ...form,
              item_kind: kind,
              is_made_to_order: kind === "service" ? true : form.is_made_to_order,
            })
          }
        />
      )}
      <BilingualField
        labelAr={isService ? "اسم الخدمة — عربي" : "اسم المنتج — عربي"}
        labelEn={isService ? "Service name — English" : "Product name — English"}
        valueAr={form.name_ar}
        valueEn={form.name_en}
        onChangeAr={(v) => {
          setForm({ ...form, name_ar: v });
          if (v.trim() || form.name_en.trim()) setErrors((prev) => ({ ...prev, name: undefined }));
        }}
        onChangeEn={(v) => {
          setForm({ ...form, name_en: v });
          if (v.trim() || form.name_ar.trim()) setErrors((prev) => ({ ...prev, name: undefined }));
        }}
      />
      {errors.name && (
        <p className="text-xs text-destructive font-semibold mt-1" role="alert">
          {errors.name}
        </p>
      )}
      <ProductMediaTab
        isAr={isAr}
        form={form}
        {...media}
        onStoryChange={
          !isService
            ? (index, published) =>
                setForm((current) => ({
                  ...current,
                  media: setStoryPublished(current.media, index, published),
                }))
            : undefined
        }
      />

      {isService ? (
        servicePricing &&
        onServicePricing && (
          <ServicePricingFields
            pricing={servicePricing}
            onChange={onServicePricing}
            isAr={isAr}
            currency={currency}
            error={pricingError}
          />
        )
      ) : (
        <div>
          <Label className="text-xs font-bold text-muted-foreground">
            {isAr
              ? `السعر الأساسي للمنتج (${currencyLabel(currency, isAr ? "ar" : "en")})`
              : `Base Price (${currencyLabel(currency, isAr ? "ar" : "en")})`}
          </Label>
          <Input
            type="number"
            step="0.001"
            min="0"
            className={`mt-1 h-10.5 rounded-lg ${errors.price ? "border-destructive focus-visible:ring-destructive" : ""}`}
            placeholder="0.000"
            value={form.base_price}
            onChange={(e) => {
              setForm({ ...form, base_price: e.target.value });
              const v = e.target.value.trim();
              if (v && !isNaN(Number(v)) && Number(v) >= 0) {
                setErrors((prev) => ({ ...prev, price: undefined }));
              }
            }}
          />
          {errors.price ? (
            <p className="text-xs text-destructive font-semibold mt-1" role="alert">
              {errors.price}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground mt-1.5">
              {isAr
                ? "السعر العادي للمنتج، ويُورّث تلقائياً لكل متغير جديد."
                : "The product's regular price, inherited automatically by every new variant."}
            </p>
          )}
        </div>
      )}
      {!isService && (
        <SaleModeSection
          brandId={brandId}
          product={product}
          isAr={isAr}
          madeToOrder={Boolean(form.is_made_to_order)}
          onMadeToOrder={(madeToOrder) => setForm({ ...form, is_made_to_order: madeToOrder })}
          draftLimit={form.made_to_order_limit}
          onDraftLimit={(text) => setForm({ ...form, made_to_order_limit: text })}
        />
      )}
      {!product && !isService && (
        <NewProductSizesField
          brandId={brandId}
          addonAxisDefaults={addonAxisDefaults}
          form={form}
          setForm={setForm}
          isAr={isAr}
        />
      )}
      {/* With sizes chosen, each size takes its own pieces above. */}
      {!product && !isService && form.sizes.length === 0 && (
        <div>
          <Label className="text-xs font-bold text-muted-foreground">
            {form.is_made_to_order
              ? isAr
                ? "قطع جاهزة في المحل (اختياري)"
                : "Ready pieces in store (optional)"
              : isAr
                ? "الكمية المتوفرة بالمحل (المخزون الأولي)"
                : "In-Store Available Quantity (Initial Stock)"}
          </Label>
          <Input
            type="number"
            step="1"
            min="0"
            className="mt-1 h-10.5 rounded-lg"
            placeholder="10"
            value={form.initial_stock}
            onChange={(e) => setForm({ ...form, initial_stock: e.target.value })}
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {isAr
              ? "الكمية الجاهزة للبيع فوراً. يُباع المنتج بدون خيارات حتى تضيف له مقاسات أو ألواناً."
              : "Ready-to-sell quantity. The product is sold with no options until you add sizes or colours."}
          </p>
        </div>
      )}
      <ProductCategoryField
        t={t}
        isAr={isAr}
        categoriesQ={categoriesQ}
        form={form}
        setForm={setForm}
      />

      <div className="flex items-center justify-between rounded-xl border border-border-strong p-4 bg-secondary/10 transition hover:bg-secondary/20">
        <div>
          <p className="text-sm font-bold text-foreground">
            {isAr
              ? isService
                ? "الخدمة مفعّلة في المتجر"
                : "المنتج مفعّل في المتجر"
              : "Active in storefront"}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isAr ? "إظهار للعملاء في المتجر العام" : "Show to customers in the public storefront"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`text-xs font-bold ${form.is_active ? "text-success" : "text-muted-foreground"}`}
          >
            {form.is_active ? (isAr ? "مفعّل" : "Active") : isAr ? "مخفي" : "Hidden"}
          </span>
          <Switch
            checked={form.is_active}
            onCheckedChange={(v) => setForm({ ...form, is_active: v })}
            aria-label={isAr ? "إظهار المنتج في المتجر" : "Show product in storefront"}
          />
        </div>
      </div>

      {/* The rest, on demand: what a shopper reads, then what only the store needs. */}
      <EditorFold
        icon={FileText}
        title={isAr ? "الوصف والتفاصيل" : "Description and details"}
        summary={
          isService
            ? isAr
              ? "الوصف، المكان وما تشمله الخدمة"
              : "Description, where it happens, what it includes"
            : isAr
              ? "الوصف وما يقرؤه العميل عن القطعة"
              : "Description and what a shopper reads about the piece"
        }
      >
        <BilingualField
          multiline
          labelAr="الوصف — عربي"
          labelEn="Description — English"
          valueAr={form.description_ar}
          valueEn={form.description_en}
          onChangeAr={(v) => setForm({ ...form, description_ar: v })}
          onChangeEn={(v) => setForm({ ...form, description_en: v })}
        />
        {!isService && (
          <ProductFactsFields
            vertical={storeProfile?.vertical}
            value={form.details}
            onChange={(details) => setForm({ ...form, details })}
            isAr={isAr}
          />
        )}

        {isService && (
          <ServiceDetailsFields
            location={form.service_location}
            includes={form.service_includes}
            onLocation={(location) => setForm({ ...form, service_location: location })}
            onIncludes={(includes) => setForm({ ...form, service_includes: includes })}
            isAr={isAr}
          />
        )}
      </EditorFold>

      {isService && (
        <EditorFold
          icon={Sparkles}
          title={isAr ? "الباقات والإضافات وقواعد الحجز" : "Packages, add-ons and booking rules"}
          summary={
            isAr
              ? "ما تجمعه الباقة، الإضافات، والسعة ووقت التجهيز"
              : "What a package holds, add-ons, capacity and setup time"
          }
          attention={Boolean(errors.booking || errors.package)}
        >
          <ServicePackageFields
            productId={product?.id ?? null}
            isPackage={form.is_package}
            lines={form.package_items}
            onPackage={(isPackage) => setForm({ ...form, is_package: isPackage })}
            onLines={(package_items) => setForm({ ...form, package_items })}
            pricing={servicePricing ?? null}
            onPricing={onServicePricing}
            currency={currency}
            isAr={isAr}
            error={errors.package}
          />
          <ServiceOptionsFields
            options={form.service_options}
            onOptions={(service_options) => setForm({ ...form, service_options })}
            extraHour={form.extra_hour_price}
            onExtraHour={(extra_hour_price) => setForm({ ...form, extra_hour_price })}
            isAr={isAr}
          />
          <ServiceBookingFields
            value={form}
            onChange={(patch) => setForm({ ...form, ...patch })}
            isAr={isAr}
            error={errors.booking}
          />
        </EditorFold>
      )}

      <EditorFold
        icon={Settings2}
        title={isAr ? "إعدادات أخرى" : "More settings"}
        summary={
          product && !isService
            ? isAr
              ? "التكلفة، إيقاف البيع مؤقتاً، الظهور في Google، رابط الصورة"
              : "Cost, taking it off sale, the Google listing, a photo's address"
            : isAr
              ? "التكلفة، الظهور في Google، رابط الصورة"
              : "Cost, the Google listing, a photo's address"
        }
        attention={Boolean(errors.cost)}
      >
        <ProductCostField
          isAr={isAr}
          isService={isService}
          value={form.cost_price}
          parts={form.cost_parts}
          currency={currency}
          error={errors.cost}
          onChange={(cost) => setForm({ ...form, cost_price: cost })}
          onPartsChange={(parts, cost) => setForm({ ...form, cost_parts: parts, cost_price: cost })}
        />
        {product && !isService && (
          <ProductOffSaleField brandId={brandId} product={product} isAr={isAr} />
        )}
        <ProductSeoFields product={product} form={form} setForm={setForm} isAr={isAr} />
        <div>
          <Label htmlFor="product-image-url" className="text-xs font-bold text-muted-foreground">
            {t("inventory.imageUrl")}
          </Label>
          <Input
            id="product-image-url"
            className="mt-1 h-10.5 rounded-lg"
            value={form.image_url}
            onChange={(e) => setForm({ ...form, image_url: e.target.value })}
          />
        </div>
      </EditorFold>
      <ProductAdvancedDetails
        isService={isService}
        isAr={isAr}
        product={product}
        storeProfile={storeProfile}
        addonAxisDefaults={addonAxisDefaults}
        sizeGuidesQ={sizeGuidesQ}
        form={form}
        setForm={setForm}
        advancedOpen={advancedOpen}
        setAdvancedOpen={setAdvancedOpen}
        showExtraAxes={showExtraAxes}
        setShowExtraAxes={setShowExtraAxes}
      />
    </div>
  );
}
