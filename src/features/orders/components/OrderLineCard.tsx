import { gapWords, measurementGaps } from "@/features/orders/lib/workshop-readiness";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Minus, Pencil, Trash2, Scissors, FileText } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { useT, useI18n } from "@/lib/i18n";
import { useProfileOptional } from "@/lib/profile-context";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { resolveAllVariantAxes, type variantAxisDefaultsFrom } from "@/lib/addons/addon-registry";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { leavingTailoringLosesWork, readyPiecePatch } from "@/features/orders/lib/line-supply";
import { useCustomerFitPassport } from "@/features/orders/hooks/use-customer-fit-passport";
import { useId, type Dispatch, type SetStateAction } from "react";
import type { OrderItem } from "@/features/orders/types";
import type { OrderDetailData } from "@/features/orders/hooks/use-order-detail-data";

import { OrderItemEditDialog } from "@/features/orders/components/OrderItemEditDialog";
import { isTailoredLine, orderLineFromVariant } from "@/features/orders/lib/order-editor";
import { orderLineName, serviceLengthLabel } from "@/lib/order-line-name";
import { LineThumbnail } from "@/features/orders/components/LineThumbnail";
import { LineSpecsSummary } from "@/features/orders/components/LineSpecsSummary";
import { LineSupplyChoice } from "@/features/orders/components/LineSupplyChoice";
/** One order line: image, SKU, stock, quantity and price, with its edit dialog. */
export function OrderLineCard({
  addonDefaults,
  appointment = false,
  currency,
  customQ,
  customerPassportQ,
  editingItemSheetIdx,
  idx,
  isReadOnly = false,
  it,
  items,
  lang,
  pickVariant,
  productsQ,
  setEditingItemSheetIdx,
  setItems,
  storeProfile,
  t,
  toggleCustom,
  updateItem,
  variantsQ,
  vocabulary,
}: {
  addonDefaults: ReturnType<typeof variantAxisDefaultsFrom>;
  /**
   * The order is a booking's: a line is a booked service (its length, not a size) or an add-on,
   * never a made-to-order piece or stock, and the product's own customizations are not offered.
   */
  appointment?: boolean;
  currency: string;
  customQ: OrderDetailData["customQ"];
  customerPassportQ: ReturnType<typeof useCustomerFitPassport>;
  editingItemSheetIdx: number | null;
  idx: number;
  /** View mode: the line's edit and remove buttons are left out, not shown greyed. */
  isReadOnly?: boolean;
  it: OrderItem;
  items: OrderItem[];
  lang: ReturnType<typeof useI18n>["lang"];
  pickVariant: (idx: number, variantId: string) => void;
  productsQ: OrderDetailData["productsQ"];
  setEditingItemSheetIdx: Dispatch<SetStateAction<number | null>>;
  setItems: Dispatch<SetStateAction<OrderItem[]>>;
  storeProfile: ReturnType<typeof useAdminStoreProfile>["profile"];
  t: ReturnType<typeof useT>;
  toggleCustom: (idx: number, c: { name: string; price_delta: number }) => void;
  updateItem: (idx: number, patch: Partial<OrderItem>) => void;
  variantsQ: OrderDetailData["variantsQ"];
  vocabulary: ReturnType<typeof useVocabulary>["vocabulary"];
}) {
  // Each line's labels name its own fields (an order has several lines).
  const fieldId = useId();
  // What a piece made to measure still lacks of the store's required measurements.
  const gaps = measurementGaps(it, storeProfile.fitProfiles ?? []);
  // What a piece cost the store is for staff who may see its finances.
  // Without a profile (none loaded) the figures stay hidden.
  const canViewFinancials = useProfileOptional()?.canViewFinancials ?? false;
  const variant = it.variant_id
    ? (variantsQ.data ?? []).find((x: any) => x.id === it.variant_id)
    : null;
  const product =
    (variant ? productsQ.data?.find((x: any) => x.id === (variant as any).product_id) : null) ??
    (it.product_id ? (productsQ.data ?? []).find((x: any) => x.id === it.product_id) : null) ??
    (productsQ.data ?? []).find((x: any) =>
      it.description && x.name
        ? String(it.description)
            .trim()
            .toLowerCase()
            .includes(String(x.name).trim().toLowerCase()) ||
          String(x.name).trim().toLowerCase().includes(String(it.description).trim().toLowerCase())
        : false,
    );

  const getMediaUrl = (obj: any) => {
    if (!obj) return null;
    if (typeof obj.image_url === "string" && obj.image_url) return obj.image_url;
    if (typeof obj.image === "string" && obj.image) return obj.image;
    if (Array.isArray(obj.images) && obj.images[0]) return obj.images[0];
    if (Array.isArray(obj.media) && obj.media[0]) {
      const m = obj.media[0];
      return typeof m === "string" ? m : m.url || m.poster_url || null;
    }
    return null;
  };

  const sku = (variant as any)?.sku || (product as any)?.sku;
  const mainStock = Number((variant as any)?.stock_main ?? 0);
  const incStock = Number((variant as any)?.stock_incubator ?? 0);
  const isAr = lang === "ar";
  const title = orderLineName({ ...it, product }, isAr ? "ar" : "en");
  const length = appointment ? serviceLengthLabel(variant, isAr ? "ar" : "en") : null;
  const tailored = !appointment && isTailoredLine(it);
  // Made to order back to a ready piece: its catalogue size and text come back, and what was
  // typed for the workshop comes off (asking first).
  const chooseSupply = async (location: NonNullable<OrderItem["location"]>) => {
    if (location === "custom") return updateItem(idx, { location });
    if (it.location === "custom" && leavingTailoringLosesWork(it)) {
      const ok = await confirmDialog({
        title: isAr ? "تحويلها لقطعة جاهزة؟" : "Make it a ready piece?",
        description: isAr
          ? "تُحذف مقاسات القطعة وملاحظات الورشة من هذا البند، ويرجع مقاسها من المخزون."
          : "The piece's measurements and notes for the workshop come off this line, and it takes its stock size back.",
        confirmLabel: isAr ? "تحويل" : "Make it ready",
      });
      if (!ok) return;
    }
    const variantLine = variant
      ? orderLineFromVariant(
          variant,
          product,
          resolveAllVariantAxes({ product, addonDefaults, lang: isAr ? "ar" : "en" }),
        )
      : null;
    updateItem(idx, readyPiecePatch(it, location, variantLine));
  };
  return (
    <div
      key={idx}
      className="space-y-3 rounded-xl border border-border-strong bg-card p-3.5 shadow-xs transition"
    >
      {/* Item Thumbnail & SKU Header */}
      <div className="flex items-center gap-3 pb-2.5 border-b border-border-subtle">
        <div className="h-12 w-12 rounded-lg border bg-muted/30 overflow-hidden shrink-0 flex items-center justify-center">
          <LineThumbnail sources={[getMediaUrl(variant), getMediaUrl(product)]} alt={title} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm line-clamp-2 break-words text-foreground">
            {title || (isAr ? "منتج مخصص" : "Custom Item")}
          </p>
          {sku ? (
            <span className="inline-flex max-w-full items-center break-all text-xs font-mono font-medium px-2 py-0.5 rounded bg-muted/80 text-muted-foreground border border-border-subtle mt-1">
              SKU: {sku}
            </span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {appointment
                ? length ||
                  (it.product_id ? (isAr ? "خدمة" : "Service") : isAr ? "إضافة" : "Add-on")
                : it.location === "custom" || !it.variant_id
                  ? vocabulary.custom_order?.[lang] || (isAr ? "طلب مخصص" : "Custom Order")
                  : variant
                    ? `${variant.size || ""} ${variant.color || ""}`.trim() ||
                      (isAr ? "خيار" : "Variant")
                    : isAr
                      ? "بند مخصص"
                      : "Custom Line"}
            </span>
          )}
        </div>
        {!isReadOnly && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs font-semibold gap-1.5 shrink-0 rounded-lg border border-border-strong touch-manipulation"
            onClick={() => setEditingItemSheetIdx(idx)}
          >
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            <span>{isAr ? "تعديل المنتج" : "Product / Edit"}</span>
          </Button>
        )}
      </div>

      {/* Mobile Read-Only Compact Summary Row (< 640px) */}
      <div className="flex sm:hidden items-center justify-between gap-2 pt-1 pb-0.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span className="bg-muted/80 text-foreground px-2.5 py-1 rounded-md border border-border-subtle">
            {it.quantity} × {formatMoney(it.unit_price, currency, isAr ? "ar" : "en")}
          </span>
        </div>
        <div className="text-end">
          <span className="text-xs text-muted-foreground font-semibold block">
            {isAr ? "المجموع" : "Total"}
          </span>
          <span className="font-extrabold text-sm text-foreground">
            {formatMoney(it.line_total, currency, isAr ? "ar" : "en")}
          </span>
        </div>
      </div>

      {/* Desktop Full Inline Input Grid (>= 640px) */}
      <div className="hidden sm:grid sm:grid-cols-12 gap-3">
        <div className="sm:col-span-3">
          <Label htmlFor={`${fieldId}-variant`}>
            {appointment
              ? isAr
                ? "الخدمة والمدة"
                : "Service & length"
              : t("orderDetail.fromInventory")}
          </Label>
          <Select
            value={it.variant_id ?? "custom"}
            onValueChange={(v) => {
              if (v === "custom") {
                updateItem(idx, { variant_id: null });
              } else {
                pickVariant(idx, v);
              }
            }}
          >
            <SelectTrigger id={`${fieldId}-variant`}>
              <SelectValue placeholder={t("orderDetail.pickVariant")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">
                {appointment
                  ? isAr
                    ? "بند بدون خدمة محددة"
                    : "A line with no service"
                  : vocabulary.custom_sizing?.[lang]
                    ? `${vocabulary.custom_sizing[lang]} / ${isAr ? "بدون مخزون جاهز" : "No Ready Stock"}`
                    : isAr
                      ? "طلب مخصص / بدون مخزون جاهز"
                      : "Custom Order / No Ready Stock"}
              </SelectItem>
              {(variantsQ.data ?? []).map((v: any) => {
                const p = productsQ.data?.find((x: any) => x.id === v.product_id);
                if (!p) return null;
                return (
                  <SelectItem key={v.id} value={v.id}>
                    {p.name} {v.size ? `· ${v.size}` : ""} {v.color ? `· ${v.color}` : ""} —{" "}
                    {formatMoney(v.selling_price, currency, isAr ? "ar" : "en")}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
        <div className="sm:col-span-3">
          <p className="text-xs text-muted-foreground mb-1">{t("orderDetail.description")}</p>
          <div className="text-xs font-medium text-foreground bg-muted/20 border border-border-subtle rounded-lg p-2.5 min-h-[42px] flex items-center">
            {title || (isAr ? "لا يوجد وصف إضافي" : "No additional description")}
          </div>
        </div>
        {/* Three of the twelve columns (the row used eleven): the stepper's two buttons and its
            number did not fit in two on a laptop, and the card cut them off. */}
        <div className="min-w-0 sm:col-span-3">
          <Label htmlFor={`${fieldId}-qty`}>{t("orderDetail.qty")}</Label>
          <div className="flex w-full max-w-36 items-center rounded-lg border border-border-strong bg-background overflow-hidden h-9 pointer-coarse:h-auto shadow-2xs mt-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-8 shrink-0 rounded-none hover:bg-muted active:scale-95 text-muted-foreground hover:text-foreground"
              onClick={() =>
                updateItem(idx, {
                  quantity: Math.max(1, Number(it.quantity || 1) - 1),
                })
              }
              title={isAr ? "إنقاص الكمية" : "Decrease quantity"}
            >
              <Minus className="h-3.5 w-3.5" />
            </Button>
            <Input
              id={`${fieldId}-qty`}
              type="number"
              min={1}
              value={it.quantity}
              onChange={(e) => updateItem(idx, { quantity: Math.max(1, Number(e.target.value)) })}
              className="h-9 min-w-0 flex-1 border-0 p-0 text-center font-bold text-xs focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-8 shrink-0 rounded-none hover:bg-muted active:scale-95 text-muted-foreground hover:text-foreground"
              onClick={() => updateItem(idx, { quantity: Number(it.quantity || 1) + 1 })}
              title={isAr ? "زيادة الكمية" : "Increase quantity"}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        <div className="sm:col-span-3">
          <p className="text-xs text-muted-foreground mb-1">{t("orderDetail.unitPrice")}</p>
          <div className="text-xs font-bold text-foreground bg-muted/20 border border-border-subtle rounded-lg p-2.5 min-h-[42px] flex items-center">
            {formatMoney(it.unit_price, currency, isAr ? "ar" : "en")}
          </div>
          {Number(it.original_price ?? (variant as any)?.original_price ?? 0) >
            Number(it.unit_price) && (
            <p className="mt-1 text-xs text-muted-foreground">
              {isAr ? "السعر الأصلي" : "Original"}:{" "}
              <span className="line-through">
                {formatMoney(
                  Number(it.original_price ?? (variant as any)?.original_price),
                  currency,
                )}
              </span>
              <span className="mx-1">·</span>
              {isAr ? "سعر التخفيض" : "Sale"}:{" "}
              <span className="font-medium text-foreground">
                {formatMoney(it.unit_price, currency, isAr ? "ar" : "en")}
              </span>
            </p>
          )}
        </div>
      </div>

      {/* Custom Item / Specifications */}
      {tailored || (it.custom_field_values && it.custom_field_values.length > 0) ? (
        <div className="space-y-2">
          {tailored && !it.variant_id && (
            <div className="rounded-lg border border-primary/20 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                {storeProfile.modules.made_to_order ? (
                  <Scissors className="h-4 w-4" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                {storeProfile.modules.made_to_order
                  ? vocabulary.custom_order?.[lang]
                    ? `${vocabulary.custom_order[lang]} / ${isAr ? "بند يدوي (لا يخصم من المخزون)" : "Manual Item (No Ready Stock Deduction)"}`
                    : isAr
                      ? "طلب مخصص / بند يدوي (لا يخصم من المخزون)"
                      : "Custom Order / Manual Item (No Ready Stock Deduction)"
                  : isAr
                    ? "بند يدوي إضافي (لا يخصم من المخزون)"
                    : "Manual Item (No Ready Stock Deduction)"}
              </span>
              <div className="flex items-center gap-2">
                {!canViewFinancials ? null : it.unit_cost != null && Number(it.unit_cost) > 0 ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                    {isAr ? "التكلفة المسجلة:" : "Cost:"}{" "}
                    {formatMoney(it.unit_cost, currency, isAr ? "ar" : "en")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-md">
                    {isAr
                      ? "بدون تكلفة مسجلة (اضغط تعديل لإضافتها)"
                      : "No cost set (click edit to set)"}
                  </span>
                )}
              </div>
            </div>
          )}

          <LineSpecsSummary
            it={it}
            product={product}
            addonDefaults={addonDefaults}
            length={length}
            appointment={appointment}
            madeToOrderModule={Boolean(storeProfile.modules.made_to_order)}
            lang={isAr ? "ar" : "en"}
            vocabulary={vocabulary}
          />
          {gaps.length > 0 && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs"
            >
              <span className="min-w-0">
                <span className="font-semibold">
                  {isAr ? "مقاسات مطلوبة ناقصة: " : "Required measurements missing: "}
                </span>
                {gapWords(gaps, isAr ? "ar" : "en")}
              </span>
              {!isReadOnly && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => setEditingItemSheetIdx(idx)}
                >
                  {isAr ? "أكمل المقاسات" : "Complete measurements"}
                </Button>
              )}
            </div>
          )}
        </div>
      ) : null}

      {it.variant_id && !appointment && (
        <LineSupplyChoice
          it={it}
          mainStock={mainStock}
          partnerStock={incStock}
          madeToOrderModule={Boolean(storeProfile.modules.made_to_order)}
          isReadOnly={isReadOnly}
          lang={isAr ? "ar" : "en"}
          vocabulary={vocabulary}
          onChoose={(location) => void chooseSupply(location)}
          onOpenEditor={() => setEditingItemSheetIdx(idx)}
        />
      )}

      {Boolean(it.product_id) && !appointment && (
        <div>
          <Label className="text-xs">{t("orderDetail.customizations")}</Label>
          <div className="flex flex-wrap gap-2 mt-1">
            {(customQ.data ?? [])
              .filter((c: any) => {
                const pIds = Array.isArray(c.product_ids) ? c.product_ids : [];
                if (pIds.length === 0) return true;
                return pIds.includes(it.product_id);
              })
              .map((c: any) => {
                const active = it.customizations.some((x) => x.name === c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      toggleCustom(idx, {
                        name: c.name,
                        price_delta: Number(c.price_delta),
                      })
                    }
                    className={`text-xs px-2 py-1 rounded-full border ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border hover:bg-secondary"
                    }`}
                  >
                    {c.name} +{formatMoney(c.price_delta, currency, isAr ? "ar" : "en")}
                  </button>
                );
              })}
            {(customQ.data ?? []).filter((c: any) => {
              const pIds = Array.isArray(c.product_ids) ? c.product_ids : [];
              if (pIds.length === 0) return true;
              return pIds.includes(it.product_id);
            }).length === 0 && (
              <span className="text-xs text-muted-foreground">{t("orderDetail.addonsHint")}</span>
            )}
          </div>
        </div>
      )}
      <div className="flex items-center justify-between pt-2 border-t border-border">
        <span className="text-sm text-muted-foreground">{t("orderDetail.lineTotal")}</span>
        <div className="flex items-center gap-3">
          <span className="font-medium">
            {formatMoney(it.line_total, currency, isAr ? "ar" : "en")}
          </span>
          {!isReadOnly && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setItems(items.filter((_, i) => i !== idx))}
              aria-label={lang === "ar" ? "حذف بند الطلب" : "Remove order item"}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Centered Modal Dialog for Web Desktop View (min-width: 768px) */}
      <OrderItemEditDialog
        currency={currency}
        customerPassportQ={customerPassportQ}
        editingItemSheetIdx={editingItemSheetIdx}
        idx={idx}
        isAr={isAr}
        it={it}
        lang={lang}
        pickVariant={pickVariant}
        product={product}
        productsQ={productsQ}
        restoreItem={(item) => setItems((prev) => prev.map((x, i) => (i === idx ? item : x)))}
        setEditingItemSheetIdx={setEditingItemSheetIdx}
        storeProfile={storeProfile}
        t={t}
        updateItem={updateItem}
        variantsQ={variantsQ}
        vocabulary={vocabulary}
      />
    </div>
  );
}
