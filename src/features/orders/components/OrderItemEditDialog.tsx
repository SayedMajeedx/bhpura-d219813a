import { productColours } from "@/features/orders/lib/product-colours";
import { AddonSlot } from "@/components/addons/AddonSlot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Minus, Pencil } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { useT, useI18n } from "@/lib/i18n";
import { useProfileOptional } from "@/lib/profile-context";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { useCustomerFitPassport } from "@/features/orders/hooks/use-customer-fit-passport";
import { useId, useState, type Dispatch, type SetStateAction } from "react";
import type { OrderItem } from "@/features/orders/types";
import { lineEdited } from "@/features/orders/lib/order-editor";
import type { OrderDetailData } from "@/features/orders/hooks/use-order-detail-data";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";

/**
 * Edit one order line: variant, description, quantity, price, cost and specs. Its fields change
 * the line as they are typed (the line's summary follows), so the line as it was when the editor
 * opened is kept: Cancel, the close button and Escape put it back (asking first when something
 * changed), and only Save keeps the changes. Cancel once kept everything typed.
 */
export function OrderItemEditDialog({
  currency,
  customerPassportQ,
  editingItemSheetIdx,
  idx,
  isAr,
  it,
  lang,
  pickVariant,
  product,
  productsQ,
  restoreItem,
  setEditingItemSheetIdx,
  storeProfile,
  t,
  updateItem,
  variantsQ,
  vocabulary,
}: {
  currency: string;
  customerPassportQ: ReturnType<typeof useCustomerFitPassport>;
  editingItemSheetIdx: number | null;
  idx: number;
  isAr: boolean;
  it: OrderItem;
  lang: ReturnType<typeof useI18n>["lang"];
  pickVariant: (idx: number, variantId: string) => void;
  product: any;
  productsQ: OrderDetailData["productsQ"];
  /** Puts the line back as it was (Cancel). */
  restoreItem: (item: OrderItem) => void;
  setEditingItemSheetIdx: Dispatch<SetStateAction<number | null>>;
  storeProfile: ReturnType<typeof useAdminStoreProfile>["profile"];
  t: ReturnType<typeof useT>;
  updateItem: (idx: number, patch: Partial<OrderItem>) => void;
  variantsQ: OrderDetailData["variantsQ"];
  vocabulary: ReturnType<typeof useVocabulary>["vocabulary"];
}) {
  // Without a profile (none loaded) the figures stay hidden.
  const canViewFinancials = useProfileOptional()?.canViewFinancials ?? false;
  const open = editingItemSheetIdx === idx;
  const fieldId = useId();
  // The line as the editor found it, taken when it opens (state adjusted while rendering).
  const [before, setBefore] = useState<OrderItem | null>(null);
  if (open && before === null) setBefore(it);
  if (!open && before !== null) setBefore(null);
  const changed = before !== null && lineEdited(before, it);
  const discard = () => {
    if (before && changed) restoreItem(before);
    setEditingItemSheetIdx(null);
  };
  return (
    <AppDialog
      open={open}
      onOpenChange={(next) => (next ? setEditingItemSheetIdx(idx) : discard())}
      kind="form"
      dirty={changed}
    >
      <AppDialogHeader
        title={
          <>
            <Pencil className="h-4.5 w-4.5 text-primary shrink-0" />
            <span>{isAr ? "تعديل المنتج" : "Edit Product"}</span>
          </>
        }
        description={
          <>{it.description || (product?.name ?? (isAr ? "منتج مخصص" : "Custom Item"))}</>
        }
      />

      <AppDialogBody>
        <div className="space-y-4 py-1">
          {/* Inventory Variant Picker */}
          <div>
            <Label className="text-xs font-semibold">{t("orderDetail.fromInventory")}</Label>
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
              <SelectTrigger className="mt-1.5 h-10 rounded-xl">
                <SelectValue placeholder={t("orderDetail.pickVariant")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">
                  {vocabulary.custom_sizing?.[lang]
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

          {/* Description */}
          <div>
            <Label htmlFor={`${fieldId}-description`} className="text-xs font-semibold">
              {t("orderDetail.description")}
            </Label>
            <Textarea
              id={`${fieldId}-description`}
              rows={2}
              value={it.description}
              onChange={(e) => updateItem(idx, { description: e.target.value })}
              className="mt-1.5 text-xs rounded-xl resize-none"
            />
          </div>

          {/* Quantity, Unit Price & Product Cost (COGS) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-xs font-semibold">{t("orderDetail.qty")}</Label>
              <div className="flex items-center rounded-xl border border-border bg-background overflow-hidden h-10 pointer-coarse:h-auto mt-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  onClick={() =>
                    updateItem(idx, {
                      quantity: Math.max(1, Number(it.quantity || 1) - 1),
                    })
                  }
                  aria-label={isAr ? "إنقاص" : "Decrease"}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <Input
                  type="number"
                  min={1}
                  value={it.quantity}
                  onChange={(e) =>
                    updateItem(idx, {
                      quantity: Math.max(1, Number(e.target.value)),
                    })
                  }
                  className="h-10 border-0 text-center font-bold text-sm bg-transparent"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-10 w-10 shrink-0"
                  onClick={() =>
                    updateItem(idx, {
                      quantity: Number(it.quantity || 1) + 1,
                    })
                  }
                  aria-label={isAr ? "إضافة" : "Add"}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div>
              <Label className="text-xs font-semibold">{t("orderDetail.unitPrice")}</Label>
              <Input
                type="number"
                step="0.001"
                value={it.unit_price}
                onChange={(e) => updateItem(idx, { unit_price: Number(e.target.value) })}
                className="mt-1.5 h-10 text-sm font-bold rounded-xl"
              />
            </div>

            {canViewFinancials && (
              <div>
                <Label className="text-xs font-semibold">
                  {isAr ? "تكلفة المنتج" : "Product cost"}
                </Label>
                <Input
                  type="number"
                  step="0.001"
                  placeholder="0.000"
                  value={it.unit_cost ?? ""}
                  onChange={(e) =>
                    updateItem(idx, {
                      unit_cost: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                  className="mt-1.5 h-10 text-sm rounded-xl"
                />
              </div>
            )}
          </div>

          {/* Made-To-Order & Tailoring Specs Customizer */}
          <AddonSlot
            placement="admin.order.itemPanel"
            props={{
              item: it,
              isAr,
              passport: customerPassportQ.data,
              productCategory: product?.category,
              productName: product?.name,
              fitPassportEnabled: storeProfile.modules.fit_passport,
              colours: productColours(
                (variantsQ.data ?? []).filter((v: any) => v.product_id === it.product_id),
              ),
              productFields: product?.custom_fields,
              customerId: customerPassportQ.customerId,
              onChange: (patch: any) => updateItem(idx, patch),
            }}
          />
        </div>
      </AppDialogBody>
      <AppDialogFooter>
        <Button
          type="button"
          variant="outline"
          className="h-10 px-4 rounded-xl text-xs font-semibold"
          onClick={discard}
        >
          {isAr ? "إلغاء" : "Cancel"}
        </Button>
        <Button
          type="button"
          className="h-10 px-5 font-bold text-xs rounded-xl bg-primary text-primary-foreground shadow-md hover:bg-primary/90"
          onClick={() => setEditingItemSheetIdx(null)}
        >
          {isAr ? "حفظ التعديلات" : "Save Changes"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
