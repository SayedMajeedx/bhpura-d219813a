import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import type { OfferForm } from "@/features/offers/lib/offer-form";

/**
 * A bundle's set (`store_offers.bundle_quantity`, `bundle_price`; migration 20270107100000): how
 * many pieces, what they cost together, and how many times an order may take it. The database
 * makes the sets of the dearest pieces and never one that would cost more than its pieces.
 */
export function BundlePriceFields({
  form,
  patch,
  isAr,
  money,
}: {
  form: OfferForm;
  patch: (next: Partial<OfferForm>) => void;
  isAr: boolean;
  money: (n: number) => string;
}) {
  const id = useId();
  const pieces = Number(form.bundle_quantity);
  const price = Number(form.bundle_price);
  const example =
    Number.isInteger(pieces) && pieces >= 2 && price > 0
      ? isAr
        ? `يدفع العميل ${money(price)} مقابل أي ${arNounOblique(pieces, "piece")} من المنتجات التي يشملها العرض.`
        : `A shopper pays ${money(price)} for any ${countOf(pieces, "piece", "en")} of the products it covers.`
      : null;

  return (
    <fieldset className="space-y-3 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-semibold text-muted-foreground">
        {isAr ? "القطع وسعرها معًا" : "The pieces and their price together"}
      </legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-pieces`}>{isAr ? "عدد القطع" : "Pieces"}</Label>
          <Input
            id={`${id}-pieces`}
            inputMode="numeric"
            value={form.bundle_quantity}
            onChange={(event) => patch({ bundle_quantity: event.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-price`}>{isAr ? "سعرها معًا" : "Price together"}</Label>
          <Input
            id={`${id}-price`}
            inputMode="decimal"
            value={form.bundle_price}
            onChange={(event) => patch({ bundle_price: event.target.value })}
          />
        </div>
      </div>
      {example && <p className="text-xs text-foreground">{example}</p>}
      <p className="text-xs text-muted-foreground">
        {isAr
          ? "تُحسب أغلى القطع في السلة أولًا، ويتكرر العرض بقدر ما تسمح السلة. لا يُطبّق على قطع سعرها معًا أقل من سعر العرض. القطع الزائدة تأخذ عرض النسبة الذي يشملها إن وُجد، وإلا فبسعرها."
          : "The dearest pieces in the cart are counted first, as many times as the cart allows. It never applies to pieces that cost less together than the offer. Pieces left over take a percentage offer that covers them, if there is one, else their own price."}
      </p>
      <div className="space-y-1.5 sm:max-w-xs">
        <Label htmlFor={`${id}-sets`}>
          {isAr ? "أقصى عدد مرات في الطلب (اختياري)" : "Most times per order (optional)"}
        </Label>
        <Input
          id={`${id}-sets`}
          inputMode="numeric"
          value={form.max_sets}
          onChange={(event) => patch({ max_sets: event.target.value })}
        />
      </div>
    </fieldset>
  );
}
