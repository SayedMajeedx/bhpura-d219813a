import { useMemo, useState } from "react";
import { countOf } from "@/lib/arabic-count";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import { displayVariantParts } from "@/lib/variant-sku-utils";
import type { Product, Variant } from "@/features/inventory/types";
import { stockIntelligence, type StockSale } from "../lib/stock-intelligence";

export type StockSalesState = "ready" | "loading" | "failed";

export function InventoryInsights({
  products,
  variants,
  sales,
  state,
  canViewCosts,
  currency,
  lang,
  onRetry,
  onEdit,
  initialTab,
}: {
  products: Product[];
  variants: Variant[];
  sales: readonly StockSale[];
  state: StockSalesState;
  canViewCosts: boolean;
  currency: string;
  lang: "ar" | "en";
  onRetry?: () => void;
  onEdit: (product: Product) => void;
  initialTab?: "risk" | "slow" | "best";
}) {
  const ar = lang === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [tab, setTab] = useState<"risk" | "slow" | "best">(initialTab ?? "risk");
  const data = useMemo(
    () =>
      state === "ready"
        ? stockIntelligence({ products, variants, orders: sales, canViewCosts })
        : null,
    [products, variants, sales, state, canViewCosts],
  );
  const byProduct = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const byVariant = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const number = (n: number) =>
    n.toLocaleString(ar ? "ar-u-nu-latn" : "en", { maximumFractionDigits: 1 });
  const rows = data?.[tab] ?? [];
  return (
    <details
      open={initialTab ? true : undefined}
      className="rounded-xl border border-border-subtle bg-card px-3 py-2"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        {t("How stock is selling", "حركة المخزون")}
        {!data && (
          <span className="ms-2 text-xs font-normal text-muted-foreground">
            {state === "failed"
              ? t("History unavailable", "السجل غير متاح")
              : t("Loading", "جارٍ التحميل")}
          </span>
        )}
        {data && (
          <span className="ms-2 text-xs font-normal text-muted-foreground">
            {t("Running out", "تقارب النفاد")}: {number(data.risk.length)} ·{" "}
            {t("Slow-moving pieces", "قطع بطيئة الحركة")}: {number(data.slowPieces)}
          </span>
        )}
      </summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-muted-foreground">
          {t(
            "Store-order demand over 45 days, against stock in your store only. Excludes made-to-order, partner sales and incoming supplier stock.",
            "طلب المتجر خلال 45 يومًا مقارنة بمخزون المتجر فقط. لا يشمل التفصيل حسب الطلب أو مبيعات الشركاء أو الشحنات الواردة.",
          )}
        </p>
        {state === "loading" && (
          <p role="status" className="text-sm">
            {t("Loading sales history…", "جارٍ تحميل سجل المبيعات…")}
          </p>
        )}
        {state === "failed" && (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            {t(
              "Sales history unavailable. Insights cannot be calculated.",
              "سجل المبيعات غير متاح. لا يمكن حساب المؤشرات.",
            )}
            {onRetry && (
              <Button size="sm" variant="outline" onClick={onRetry}>
                {t("Retry", "إعادة المحاولة")}
              </Button>
            )}
          </div>
        )}
        {data && (
          <>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label={t("Insight type", "نوع المؤشر")}
            >
              {(
                [
                  ["risk", t("Stock risk", "خطر النفاد"), data.risk.length],
                  ["slow", t("Slow-moving", "بطيء الحركة"), data.slow.length],
                  ["best", t("Best sellers", "الأكثر مبيعًا"), data.best.length],
                ] as const
              ).map(([key, label, count]) => (
                <Button
                  key={key}
                  variant={tab === key ? "default" : "outline"}
                  size="sm"
                  aria-pressed={tab === key}
                  onClick={() => setTab(key)}
                >
                  {label} ({number(count)})
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {tab === "risk"
                ? t(
                    "Sizes with recorded demand and 21 days of stock coverage or less. Check open supplier orders before replenishing.",
                    "خيارات لها طلب مسجل ومخزون يكفي 21 يومًا أو أقل. راجع طلبات الموردين المفتوحة قبل إعادة الطلب.",
                  )
                : tab === "slow"
                  ? t(
                      "Sizes listed for at least 45 days with no recorded store sales or at least 90 days of estimated stock coverage. Listing age is not stock receipt age.",
                      "خيارات مدرجة منذ 45 يومًا على الأقل دون مبيعات متجر مسجلة أو بمخزون يكفي 90 يومًا على الأقل. عمر الإدراج لا يعني عمر المخزون.",
                    )
                  : t(
                      "Product options ranked by recorded store-order units, not revenue.",
                      "خيارات المنتجات مرتبة حسب عدد القطع المباعة عبر طلبات المتجر، وليس الإيرادات.",
                    )}
            </p>
            {tab === "slow" && canViewCosts && data.slowKnownCost !== null && (
              <p className="text-sm font-medium">
                {t("Slow stock at recorded cost", "تكلفة المخزون بطيء الحركة")}:{" "}
                {formatMoney(data.slowKnownCost, currency, lang)}
                {(data.slowPiecesWithoutCost ?? 0) > 0 && (
                  <span className="ms-2 text-xs font-normal text-muted-foreground">
                    · {t("Without a recorded cost", "دون تكلفة مسجلة")}:{" "}
                    {countOf(data.slowPiecesWithoutCost ?? 0, "piece", lang)}
                  </span>
                )}
              </p>
            )}
            {rows.length === 0 ? (
              <p className="py-2 text-sm text-muted-foreground">
                {t("No matching product options.", "لا توجد خيارات منتجات مطابقة.")}
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {rows.slice(0, 10).map((row) => {
                  const product = byProduct.get(row.productId);
                  const variant = byVariant.get(row.variantId);
                  if (!product || !variant) return null;
                  const name = ar
                    ? product.name_ar || product.name
                    : product.name_en || product.name;
                  const option = displayVariantParts(variant, lang).join(" / ") || variant.sku;
                  return (
                    <li
                      key={row.variantId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <div className="min-w-0">
                        <Button
                          variant="link"
                          size="touch"
                          type="button"
                          className="block h-auto min-w-0 whitespace-normal px-0 text-start text-foreground underline-offset-2"
                          onClick={() => onEdit(product)}
                        >
                          {name}
                          {option && <span className="ms-1 text-muted-foreground">· {option}</span>}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          {number(row.stock)} {t("in store", "في المتجر")} · {number(row.sold)}{" "}
                          {t("sold", "مباعة")} · {number(row.weekly)} {t("/ week", "/ أسبوع")}
                        </p>
                      </div>
                      <span className="text-sm tabular-nums">
                        {row.coverage === null
                          ? t("No recorded sales", "دون مبيعات مسجلة")
                          : t(
                              `Lasts about ${countOf(Math.floor(row.coverage), "day", "en")}`,
                              `يكفي نحو ${countOf(Math.floor(row.coverage), "day", "ar")}`,
                            )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {rows.length > 10 && (
              <p className="text-xs text-muted-foreground">
                {t("Showing 10 of", "عرض 10 من")} {number(rows.length)}
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}
