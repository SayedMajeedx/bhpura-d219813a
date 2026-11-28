import type { Dispatch, SetStateAction } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { useT } from "@/lib/i18n";
import { assignableCategories } from "@/lib/smart-categories";
import type { ProductForm } from "@/features/inventory/lib/product-form";
import type { ProductDialogData } from "@/features/inventory/hooks/use-product-dialog-data";

/** A product's category: one of the store's, none, or (with no categories yet) a word typed. */
export function ProductCategoryField({
  t,
  isAr,
  categoriesQ,
  form,
  setForm,
}: {
  t: ReturnType<typeof useT>;
  isAr: boolean;
  categoriesQ: ProductDialogData["categoriesQ"];
  form: ProductForm;
  setForm: Dispatch<SetStateAction<ProductForm>>;
}) {
  const categories = categoriesQ.data ?? [];
  const matches = (c: (typeof categories)[number]) =>
    c.slug?.toLowerCase() === form.category.toLowerCase() ||
    c.name_en?.toLowerCase() === form.category.toLowerCase() ||
    c.name_ar?.toLowerCase() === form.category.toLowerCase() ||
    c.id === form.category;
  const selected = (() => {
    if (!form.category) return "";
    const match = categories.find(matches);
    return match ? match.slug || match.name_en || "" : form.category;
  })();

  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <Label htmlFor="product-category" className="text-xs font-bold text-muted-foreground">
          {t("inventory.category")}
        </Label>
        {form.category ? (
          <button
            type="button"
            onClick={() => setForm({ ...form, category: "" })}
            className="text-xs font-medium text-destructive hover:underline"
          >
            {isAr ? "بدون قسم" : "No category"}
          </button>
        ) : null}
      </div>
      {categories.length > 0 ? (
        <select
          id="product-category"
          className="h-10 w-full max-w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          value={selected}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        >
          <option value="">{isAr ? "بدون قسم" : "No category"}</option>
          {assignableCategories(categories, form.category).map((c) => (
            <option key={c.id} value={c.slug || c.name_en || ""}>
              {isAr ? c.name_ar || c.name_en : c.name_en}
            </option>
          ))}
          {form.category && !categories.some(matches) && (
            <option value={form.category}>
              {form.category} ({isAr ? "قسم حالي غير مسجل" : "Current unlisted category"})
            </option>
          )}
        </select>
      ) : (
        <>
          <Input
            id="product-category"
            placeholder={t("inventory.categoryPh")}
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {isAr
              ? "أنشئ أقسامًا من صفحة الأقسام لتظهر هنا كقائمة منسدلة."
              : "Create categories in the Categories page to get a dropdown here."}
          </p>
        </>
      )}
    </div>
  );
}
