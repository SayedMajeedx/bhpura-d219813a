import { useState } from "react";
import { toast } from "sonner";
import { removeProducts, updateProduct, updateProducts } from "@/lib/data/catalog";
import { deletePublicMediaUrl } from "@/lib/r2-upload";
import type { Product } from "@/features/inventory/types";
import { addPresetToProduct, type PresetLike } from "@/features/inventory/lib/bulk-preset";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import {
  productDeleteError,
  removedProductsMessage,
} from "@/features/inventory/lib/product-delete";
import { getFriendlyErrorMessage } from "@/lib/utils";

/** Products written at once when a preset is added (each product keeps its own fields). */
const PRESET_BATCH = 6;

/**
 * Product selection in the inventory list, plus bulk delete (with media), category change,
 * showing or hiding on the storefront, and adding a customization preset (Fit Passport...),
 * each behind its confirmation dialog.
 */
export function useProductBulkActions({
  brandId,
  products,
  presets,
  isAr,
  onChanged,
}: {
  brandId: string;
  products: Product[];
  presets: PresetLike[];
  isAr: boolean;
  onChanged: () => void;
}) {
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkCategoryOpen, setBulkCategoryOpen] = useState(false);
  const [bulkSelectedCategory, setBulkSelectedCategory] = useState<string>("");
  const [bulkCategoryApplying, setBulkCategoryApplying] = useState(false);

  // true = publish, false = hide, null = dialog closed.
  const [bulkVisibilityTarget, setBulkVisibilityTarget] = useState<boolean | null>(null);
  const [bulkVisibilityApplying, setBulkVisibilityApplying] = useState(false);
  const [bulkPresetOpen, setBulkPresetOpen] = useState(false);
  const [bulkPresetKey, setBulkPresetKey] = useState("");
  const [bulkPresetApplying, setBulkPresetApplying] = useState(false);

  const toggleSelectedProduct = (productId: string) =>
    setSelectedProductIds((current) => {
      const next = new Set(current);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });

  const deleteSelectedProducts = async () => {
    const ids = [...selectedProductIds];
    if (ids.length === 0) return;
    setBulkDeleting(true);
    try {
      const removed = await removeProducts(ids);
      // An archived product keeps its pictures: it can be restored.
      const deleted = new Set(removed.deleted);
      const mediaUrls = new Set(
        products
          .filter((product) => deleted.has(product.id))
          .flatMap((product) => [
            product.image_url,
            ...(product.media ?? []).map((item) => item.url),
          ])
          .filter((url): url is string => Boolean(url)),
      );
      for (const url of mediaUrls) void deletePublicMediaUrl(brandId, url).catch(() => undefined);
      toast.success(
        removedProductsMessage(
          { deleted: removed.deleted.length, archived: removed.archived.length },
          isAr,
        ),
      );
      setSelectedProductIds(new Set());
      setBulkDeleteOpen(false);
      onChanged();
    } catch (error) {
      toast.error(productDeleteError(error, isAr));
    } finally {
      setBulkDeleting(false);
    }
  };

  const applyBulkCategory = async () => {
    const ids = [...selectedProductIds];
    if (ids.length === 0) return;
    setBulkCategoryApplying(true);
    try {
      const catToSave =
        bulkSelectedCategory && bulkSelectedCategory.trim() !== ""
          ? bulkSelectedCategory.trim()
          : null;
      await updateProducts(brandId, ids, { category: catToSave });
      toast.success(
        isAr
          ? catToSave
            ? `تم تحديث قسم ${arNounOblique(ids.length, "product")} بنجاح`
            : `تم تعيين ${arNounOblique(ids.length, "product")} كـ "بدون قسم" بنجاح`
          : `Updated category for ${countOf(ids.length, "product", "en")}`,
      );
      setSelectedProductIds(new Set());
      setBulkCategoryOpen(false);
      onChanged();
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr ? "تعذر تحديث قسم المنتجات" : "Could not update products category",
        ),
      );
    } finally {
      setBulkCategoryApplying(false);
    }
  };

  const applyBulkVisibility = async () => {
    const ids = [...selectedProductIds];
    if (ids.length === 0 || bulkVisibilityTarget === null) return;
    const isActive = bulkVisibilityTarget;
    setBulkVisibilityApplying(true);
    try {
      await updateProducts(brandId, ids, { is_active: isActive });
      toast.success(
        isAr
          ? isActive
            ? `تم نشر ${arNounOblique(ids.length, "product")} في المتجر`
            : `تم إخفاء ${arNounOblique(ids.length, "product")} من المتجر`
          : isActive
            ? `${countOf(ids.length, "product", "en")} published to the storefront`
            : `${countOf(ids.length, "product", "en")} hidden from the storefront`,
      );
      setBulkVisibilityTarget(null);
      onChanged();
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr ? "تعذر تغيير حالة المنتجات" : "Could not change the products' visibility",
        ),
      );
    } finally {
      setBulkVisibilityApplying(false);
    }
  };

  const applyBulkPreset = async () => {
    const preset = presets.find((candidate) => candidate.key === bulkPresetKey);
    if (!preset || selectedProductIds.size === 0) return;
    const chosen = products.filter((product) => selectedProductIds.has(product.id));
    setBulkPresetApplying(true);
    let added = 0;
    let alreadyHad = 0;
    let failed = 0;
    try {
      for (let start = 0; start < chosen.length; start += PRESET_BATCH) {
        const results = await Promise.allSettled(
          chosen.slice(start, start + PRESET_BATCH).map(async (product) => {
            const patch = addPresetToProduct(product, preset);
            if (!patch) return "had" as const;
            await updateProduct(brandId, product.id, patch);
            return "added" as const;
          }),
        );
        for (const result of results) {
          if (result.status === "rejected") failed++;
          else if (result.value === "had") alreadyHad++;
          else added++;
        }
      }
      const summary = isAr
        ? `أُضيف إلى ${arNounOblique(added, "product")}` +
          (alreadyHad ? `، و${alreadyHad} كان عنده من قبل` : "") +
          (failed ? `، وتعذر ${failed}` : "")
        : `Added to ${countOf(added, "product", "en")}` +
          (alreadyHad ? `, ${alreadyHad} already had it` : "") +
          (failed ? `, ${failed} failed` : "");
      if (failed > 0) toast.error(summary);
      else toast.success(summary);
      if (failed === 0) {
        setBulkPresetOpen(false);
        setBulkPresetKey("");
      }
      onChanged();
    } finally {
      setBulkPresetApplying(false);
    }
  };

  return {
    selectedProductIds,
    setSelectedProductIds,
    toggleSelectedProduct,
    bulkDeleteOpen,
    setBulkDeleteOpen,
    bulkDeleting,
    deleteSelectedProducts,
    bulkCategoryOpen,
    setBulkCategoryOpen,
    bulkSelectedCategory,
    setBulkSelectedCategory,
    bulkCategoryApplying,
    applyBulkCategory,
    bulkVisibilityTarget,
    setBulkVisibilityTarget,
    bulkVisibilityApplying,
    applyBulkVisibility,
    bulkPresetOpen,
    setBulkPresetOpen,
    bulkPresetKey,
    setBulkPresetKey,
    bulkPresetApplying,
    applyBulkPreset,
  };
}
