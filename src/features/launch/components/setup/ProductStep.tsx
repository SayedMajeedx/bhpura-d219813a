import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialogBody } from "@/components/ui/app-dialog";
import { ProductDialog } from "@/features/inventory/components/ProductDialog";
import { catalogKeys } from "@/lib/data/catalog";
import { SetupFooter } from "./SetupFooter";

/**
 * Screen two: the first product, or service, with its photo. It opens the product editor itself
 * (name, photos, price and sizes on its first screen), so a product made here is made the way
 * every product is.
 */
export function ProductStep({
  brandId,
  lang,
  services,
  done,
  onBack,
  onDone,
  onSkip,
}: {
  brandId: string;
  lang: "ar" | "en";
  /** A store that books: its first is a service. */
  services: boolean;
  /** The store already has a product on sale. */
  done: boolean;
  onBack: () => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  const ar = lang === "ar";
  const qc = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [session, setSession] = useState(0);
  const what = services
    ? { one: ar ? "خدمة" : "a service", first: ar ? "أول خدمة" : "your first service" }
    : { one: ar ? "منتج" : "a product", first: ar ? "أول منتج" : "your first product" };

  return (
    <>
      <AppDialogBody>
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
          {done ? (
            <CheckCircle2 className="h-10 w-10 text-success" aria-hidden />
          ) : (
            <PackagePlus className="h-10 w-10 text-primary" aria-hidden />
          )}
          <p className="text-base font-semibold">
            {done
              ? ar
                ? `في متجرك ${services ? "خدمة" : "منتج"} جاهز للبيع.`
                : `Your store has ${what.one} on sale.`
              : ar
                ? `أضف ${what.first} بصورته وسعره.`
                : `Add ${what.first}, with its photo and price.`}
          </p>
          <p className="max-w-sm text-xs text-muted-foreground">
            {ar
              ? "الاسم والصور والسعر والمقاسات في الشاشة الأولى، والباقي تقدر تكمله لاحقاً."
              : "Name, photos, price and sizes are on the first screen; the rest can wait."}
          </p>
          <Button
            type="button"
            variant={done ? "outline" : "default"}
            onClick={() => {
              setSession((value) => value + 1);
              setEditorOpen(true);
            }}
          >
            {done
              ? ar
                ? `أضف ${services ? "خدمة" : "منتجاً"} آخر`
                : `Add another`
              : ar
                ? `أضف ${what.first}`
                : `Add ${what.first}`}
          </Button>
        </div>
      </AppDialogBody>
      <SetupFooter
        lang={lang}
        onBack={onBack}
        onSkip={done ? undefined : onSkip}
        primary={ar ? "التالي" : "Next"}
        onPrimary={onDone}
        disabled={!done}
      />
      <ProductDialog
        key={session}
        open={editorOpen}
        onOpenChange={setEditorOpen}
        product={null}
        onSaved={() => {
          setEditorOpen(false);
          // The launch checklist counts the products on sale: read again.
          void qc.invalidateQueries({ queryKey: catalogKeys.products(brandId) });
        }}
      />
    </>
  );
}
