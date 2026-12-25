import type { SettingsFieldDef } from "@/features/settings/registry";

/**
 * What the storefront says about delivery time: one estimate for ready pieces and one for pieces
 * made to order (src/lib/delivery-estimate.ts decides which the shopper sees). Kept apart so the
 * registry file does not grow; SETTINGS_REGISTRY spreads it in where the estimate fields were.
 */
export const DELIVERY_ESTIMATE_SETTINGS: SettingsFieldDef[] = [
  {
    key: "delivery_estimate_ar",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "text",
    label: { ar: "مدة التوصيل المتوقعة (عربي)", en: "Estimated Delivery Text (Arabic)" },
    keywords: { ar: ["مدة التوصيل عربي"], en: ["delivery estimate ar"] },
  },
  {
    key: "delivery_estimate_en",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "text",
    label: { ar: "مدة التوصيل المتوقعة (إنجليزي)", en: "Estimated Delivery Text (English)" },
    keywords: { ar: ["مدة التوصيل إنجليزي"], en: ["delivery estimate en"] },
  },
  {
    key: "delivery_estimate_tailored_ar",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "text",
    label: { ar: "مدة توصيل التفصيل (عربي)", en: "Made-to-order Delivery Text (Arabic)" },
    keywords: { ar: ["مدة التفصيل", "توصيل التفصيل"], en: ["tailored delivery estimate ar"] },
  },
  {
    key: "delivery_estimate_tailored_en",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "text",
    label: { ar: "مدة توصيل التفصيل (إنجليزي)", en: "Made-to-order Delivery Text (English)" },
    keywords: { ar: ["مدة التفصيل إنجليزي"], en: ["tailored delivery estimate en"] },
  },
  {
    // The store's own country (migration 20270109100000): what is local, the address checkout asks
    // for and the code of a phone typed with none (src/lib/home-country.ts).
    key: "store_country",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "select",
    label: { ar: "بلد المتجر", en: "Store country" },
    keywords: {
      ar: ["دولة", "بلد", "البحرين", "السعودية", "الكويت", "الإمارات", "قطر", "عمان"],
      en: ["country", "home country", "bahrain", "saudi", "kuwait", "uae", "qatar", "oman"],
    },
  },
  {
    key: "delivery_schedule",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "json",
    label: { ar: "يختار العميل يوم الاستلام ووقته", en: "Shoppers pick the day and time" },
    keywords: {
      ar: ["موعد التوصيل", "يوم الاستلام", "وقت التوصيل", "مواعيد"],
      en: ["delivery date", "delivery time", "time slots", "pickup time"],
    },
  },
  {
    key: "opening_hours",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "advanced",
    owner: "settings",
    type: "json",
    label: { ar: "ساعات العمل", en: "Opening hours" },
    keywords: {
      ar: ["ساعات العمل", "مغلق", "مفتوح", "أوقات الدوام"],
      en: ["opening hours", "business hours", "closed", "open"],
    },
  },
  {
    // Whether the order page offers "Alter this piece" (migration 20261117100000): on for the
    // fashion family, off for the rest; a free fix of a piece the store had made is always offered.
    key: "offers_alterations",
    table: "business_settings",
    tab: "orders",
    group: "fulfillment",
    level: "basic",
    owner: "settings",
    type: "boolean",
    label: { ar: "نقدّم التعديلات", en: "We do alterations" },
    keywords: {
      ar: ["تعديل", "تعديلات", "تقصير", "تضييق", "خياط"],
      en: ["alterations", "alter", "hemming", "tailor"],
    },
  },
];
