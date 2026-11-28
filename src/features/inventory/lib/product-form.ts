import { parseMadeToOrderLimit } from "@/features/inventory/lib/made-to-order-limit";
import { cleanFacts } from "@/lib/product-facts";
import { partProblems, rowsFrom } from "@/features/inventory/lib/cost-parts";
import { matchCustomFieldToMeasurement } from "@/lib/addons/addon-presets";
import type { CustomField, MediaItem, Product } from "@/features/inventory/types";
import {
  serviceBookingColumns,
  serviceBookingError,
  serviceBookingForm,
} from "@/lib/bookings/service-capacity";
import { packageError, type PackageLine } from "@/lib/bookings/service-package";
import type { OptionForm } from "@/lib/bookings/service-options";
import {
  serviceIncludesFrom,
  serviceIncludesToSave,
  serviceLocationFrom,
  type ServiceLocation,
} from "@/lib/bookings/service-details";

/**
 * Rules for the product editor: the form's starting values, validation, the
 * product columns saved from it, and the default variant a product gets when
 * it has none.
 */

/**
 * `service`: what a new item is in a bookings store. A service is sold only
 * with a booking and is made to order (it has no stock), so its checkout
 * never waits on stock; the database keeps a service made to order too.
 */
export function productFormFrom(product: Product | null, defaults: { service?: boolean } = {}) {
  const isService = product ? product.item_kind === "service" : Boolean(defaults.service);
  return {
    item_kind: (isService ? "service" : "product") as "service" | "product",
    name_ar: product?.name_ar ?? "",
    name_en: product?.name_en ?? product?.name ?? "",
    description_ar: product?.description_ar ?? "",
    description_en: product?.description_en ?? product?.description ?? "",
    // What Google shows for the product, in each language (empty: the page says what it always did).
    seo_title_ar: product?.seo_title_ar ?? "",
    seo_title_en: product?.seo_title_en ?? "",
    seo_description_ar: product?.seo_description_ar ?? "",
    seo_description_en: product?.seo_description_en ?? "",
    category: product?.category ?? "",
    base_price: product?.base_price ? String(product.base_price) : "0",
    cost_price: product?.cost_price ? String(product.cost_price) : "",
    // The cost in parts (null: one number); saved on the product's cost, never in its columns.
    cost_parts: rowsFrom(product?.cost_parts ?? null),
    image_url: product?.image_url ?? "",
    is_active: product ? product.is_active : true,
    initial_stock: "0",
    // A new product's sizes, chosen before its first save, each with its opening stock as typed.
    // None chosen: it is sold as its default variant (no options). A saved product's sizes are
    // its variants, edited in its table.
    sizes: [] as string[],
    size_stock: {} as Record<string, string>,
    featured_trending: product?.featured_trending ?? false,
    show_sale_badge: product?.show_sale_badge ?? true,
    media: (product?.media ?? []) as MediaItem[],
    custom_fields: (Array.isArray(product?.custom_fields)
      ? product!.custom_fields
      : []) as CustomField[],
    variant_label_size_ar: product?.variant_label_size_ar ?? "",
    variant_label_size_en: product?.variant_label_size_en ?? "",
    variant_label_color_ar: product?.variant_label_color_ar ?? "",
    variant_label_color_en: product?.variant_label_color_en ?? "",
    variant_label_fabric_ar: product?.variant_label_fabric_ar ?? "",
    variant_label_fabric_en: product?.variant_label_fabric_en ?? "",
    variant_label_four_ar: product?.variant_label_four_ar ?? "",
    variant_label_four_en: product?.variant_label_four_en ?? "",
    variant_label_five_ar: product?.variant_label_five_ar ?? "",
    variant_label_five_en: product?.variant_label_five_en ?? "",
    fabric_type: product?.fabric_type ?? "",
    occasion: product?.occasion ?? "",
    // Its facts by the store's vertical (product-facts.ts), kept clean as they are edited.
    details: cleanFacts(product?.details),
    size_guide_id: product?.size_guide_id ?? null,
    size_guide_hidden: product?.size_guide_hidden ?? false,
    is_made_to_order: isService || (product?.is_made_to_order ?? false),
    // A new made-to-order product's first limit, as typed (empty: no limit). A saved product
    // changes its limit on its own, through the database setter, never with this form.
    made_to_order_limit: "",
    service_location: (serviceLocationFrom(product?.service_location) ??
      (isService ? "customer" : null)) as ServiceLocation | null,
    service_includes: serviceIncludesFrom(product?.service_includes),
    // A package: a service made of other services (its lines load with the editor).
    is_package: Boolean(product?.is_package),
    package_items: [] as PackageLine[],
    // A service's add-ons (they load with the editor) and its price for extra hours.
    service_options: [] as OptionForm[],
    extra_hour_price: product?.extra_hour_price ? String(product.extra_hour_price) : "",
    // A service's own capacity, scope, setup time and notice (the booking engine's rules).
    ...serviceBookingForm(product),
  };
}

export type ProductForm = ReturnType<typeof productFormFrom>;
export type ProductFormErrors = {
  name?: string;
  price?: string;
  cost?: string;
  booking?: string;
  package?: string;
  madeToOrderLimit?: string;
};
/** The editor's two steps: the details with the photos, then what a customer is asked. */
export type ProductDialogTab = "basic" | "customizer";

/** Option axes four and five start open when the product already names them. */
export function hasExtraAxisLabels(product: Product | null): boolean {
  return Boolean(
    product?.variant_label_four_ar ||
    product?.variant_label_four_en ||
    product?.variant_label_five_ar ||
    product?.variant_label_five_en,
  );
}

/** A name in either language, a price of 0 or more, and an empty or non-negative cost. */
export function validateProductForm(form: ProductForm, isAr: boolean): ProductFormErrors {
  const nameAr = form.name_ar.trim();
  const nameEn = form.name_en.trim();
  const basePrice = form.base_price.trim();

  const newErrors: ProductFormErrors = {};

  if (!nameAr && !nameEn) {
    newErrors.name = isAr
      ? "يجب إدخال اسم المنتج (بالعربية أو الإنجليزية)"
      : "Product name is required (Arabic or English)";
  }

  if (!basePrice || isNaN(Number(basePrice)) || Number(basePrice) < 0) {
    newErrors.price = isAr
      ? "يجب إدخال سعر صحيح أكبر من أو يساوي الصفر"
      : "A valid price greater than or equal to 0 is required";
  }
  if (form.cost_price.trim() && (isNaN(Number(form.cost_price)) || Number(form.cost_price) < 0)) {
    newErrors.cost = isAr
      ? "أدخل تكلفة صحيحة غير سالبة أو اترك الحقل فارغاً"
      : "Enter a valid non-negative cost or leave empty";
  }
  if (form.cost_parts && partProblems(form.cost_parts).size > 0) {
    newErrors.cost = isAr
      ? "لكل جزء من التكلفة اسم ومبلغ (صفر أو أكثر)."
      : "Each part of the cost needs a name and an amount (zero or more).";
  }
  if (form.item_kind !== "service" && form.is_made_to_order) {
    const limit = parseMadeToOrderLimit(form.made_to_order_limit);
    if (!limit.ok) newErrors.madeToOrderLimit = limit.error[isAr ? "ar" : "en"];
  }
  if (form.item_kind === "service") {
    const booking = serviceBookingError(form, isAr);
    if (booking) newErrors.booking = booking;
    const pack = form.is_package ? packageError(form.package_items, isAr) : null;
    if (pack) newErrors.package = pack;
  }
  return newErrors;
}

/** The first image in the gallery, else the legacy image URL. */
export function primaryImageUrl(form: ProductForm): string | null {
  const primaryMediaImage = form.media.find((m) => m.type === "image" || !m.type)?.url;
  return primaryMediaImage || (form.image_url.trim() ? form.image_url.trim() : null);
}

/**
 * Once a product asks for Fit Passport measurements (`passport_*` fields), its
 * older hand-made measurement fields (length, bust, ...) would ask the customer
 * for the same measurement twice, so they are dropped on save. Products without
 * passport fields keep every field.
 */
export function cleanPassportCustomFields(fields: CustomField[]) {
  const passportMode = fields.some((field) => field.key.includes("passport_"));
  if (!passportMode) return fields;
  return fields.filter(
    (field) => field.key.includes("passport_") || !matchCustomFieldToMeasurement(field),
  );
}

/**
 * Product columns saved from the form, for both create and update. The legacy
 * `name`/`description` columns take the English value, else the Arabic one.
 */
export function productColumnsFrom(form: ProductForm) {
  const nameAr = form.name_ar.trim();
  const nameEn = form.name_en.trim();
  return {
    name: nameEn || nameAr,
    name_ar: nameAr || null,
    name_en: nameEn || null,
    description: form.description_en.trim() || form.description_ar.trim() || null,
    description_ar: form.description_ar.trim() || null,
    description_en: form.description_en.trim() || null,
    seo_title_ar: form.seo_title_ar.trim() || null,
    seo_title_en: form.seo_title_en.trim() || null,
    seo_description_ar: form.seo_description_ar.trim() || null,
    seo_description_en: form.seo_description_en.trim() || null,
    category: form.category && form.category.trim() !== "" ? form.category.trim() : null,
    base_price: form.base_price ? Number(form.base_price) : 0,
    // TODO (Tech Debt / Financial Reporting): Currently defaults to 0 due to database NOT NULL constraint.
    // In a future migration, alter column to nullable to distinguish between 'unknown cost' (null) and 'zero cost' (0),
    // preventing false 100% gross profit margins on financial reports/expenses screens.
    cost_price: form.cost_price ? Number(form.cost_price) : 0,
    image_url: primaryImageUrl(form),
    is_active: form.is_active,
    featured_trending: form.featured_trending,
    show_sale_badge: form.show_sale_badge,
    media: form.media,
    custom_fields: cleanPassportCustomFields(form.custom_fields ?? []),
    variant_label_size_ar: (form.variant_label_size_ar || "").trim() || null,
    variant_label_size_en: (form.variant_label_size_en || "").trim() || null,
    variant_label_color_ar: (form.variant_label_color_ar || "").trim() || null,
    variant_label_color_en: (form.variant_label_color_en || "").trim() || null,
    variant_label_fabric_ar: (form.variant_label_fabric_ar || "").trim() || null,
    variant_label_fabric_en: (form.variant_label_fabric_en || "").trim() || null,
    variant_label_four_ar: (form.variant_label_four_ar || "").trim() || null,
    variant_label_four_en: (form.variant_label_four_en || "").trim() || null,
    variant_label_five_ar: (form.variant_label_five_ar || "").trim() || null,
    variant_label_five_en: (form.variant_label_five_en || "").trim() || null,
    fabric_type: (form.fabric_type || "").trim() || null,
    occasion: (form.occasion || "").trim() || null,
    details: cleanFacts(form.details),
    size_guide_id: form.size_guide_hidden ? null : form.size_guide_id || null,
    size_guide_hidden: Boolean(form.size_guide_hidden),
    item_kind: form.item_kind === "service" ? "service" : "product",
    is_made_to_order: form.item_kind === "service" || Boolean(form.is_made_to_order),
    // A service's details; a product keeps none.
    service_location: form.item_kind === "service" ? form.service_location : null,
    service_includes:
      form.item_kind === "service" ? serviceIncludesToSave(form.service_includes) : [],
    is_package: form.item_kind === "service" && form.is_package,
    extra_hour_price:
      form.item_kind === "service" && Number(form.extra_hour_price) > 0
        ? Number(form.extra_hour_price)
        : null,
    ...serviceBookingColumns(form, form.item_kind === "service"),
  };
}

/**
 * The default variant created for a product with none, so it can be sold right away: no option
 * value at all (`isDefaultVariant`), the form's price, cost and opening stock. It once took the
 * word قياسي (Standard, on an English admin) as its size and the product's fabric, so it read as
 * a size on the storefront and its fabric made it look like a real option.
 *
 * It has no picture of its own: a variant with none shows the product's. It used to be given
 * the product's first picture, a second pointer to the same file that nothing kept up to date,
 * so replacing that picture left the variant (and the storefront card, which prefers a
 * variant's picture) on a deleted file.
 */
export function defaultVariantValues(form: ProductForm) {
  const initialQty = Math.max(0, parseInt(form.initial_stock || "0", 10) || 0);
  const baseP = form.base_price ? Number(form.base_price) : 0;
  const costP = form.cost_price ? Number(form.cost_price) : 0;
  return {
    size: null,
    color: null,
    fabric: null,
    cost_price: costP,
    selling_price: baseP,
    stock_main: initialQty,
    stock_incubator: 0,
    stock: initialQty,
    sku: null,
    barcode: null,
    image_url: null,
  };
}

const piecesTyped = (typed: string | undefined) => Math.max(0, parseInt(typed || "0", 10) || 0);

/**
 * The variants a new product is created with: one per size chosen before its first save, each
 * at the form's price and cost with its own opening stock, or, with none chosen, its default
 * variant. It once always got the default first, and the sizes added after it left that line
 * beside them.
 */
export function newProductVariants(form: ProductForm) {
  const base = defaultVariantValues(form);
  if (form.item_kind === "service" || form.sizes.length === 0) return [base];
  return form.sizes.map((size) => {
    const qty = piecesTyped(form.size_stock[size]);
    return { ...base, size, stock_main: qty, stock: qty };
  });
}
