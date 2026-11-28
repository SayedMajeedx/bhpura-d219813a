import { useNavigate } from "@tanstack/react-router";
import { Package, ReceiptText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Lang = "ar" | "en";
type Words = { ar: string; en: string };

/** What a period with nothing in it is missing, in the reader's words. */
const WHAT: Record<"sales" | "orders" | "products" | "customers" | "export", Words> = {
  sales: { ar: "لا مبيعات في هذه الفترة", en: "No sales in this period" },
  orders: { ar: "لا طلبات في هذه الفترة", en: "No orders in this period" },
  products: { ar: "لم يُبَع أي منتج في هذه الفترة", en: "Nothing was sold in this period" },
  customers: { ar: "لم يطلب أي عميل في هذه الفترة", en: "No customer ordered in this period" },
  export: {
    ar: "لا شيء للتصدير في هذه الفترة",
    en: "There is nothing to export in this period",
  },
};

const HINT: Words = {
  ar: "جرّب فترة أطول. تمتلئ هذه الصفحة مع أول طلب يصل متجرك.",
  en: "Try a longer period. This fills in as orders come in.",
};

export type ReportEmptyKind = keyof typeof WHAT;

/** The sentence a report says for an empty period, with what to try: for a toast or a file. */
export function reportEmptyText(kind: ReportEmptyKind, lang: Lang): string {
  return `${WHAT[kind][lang]}. ${HINT[lang]}`;
}

/**
 * A report with nothing in its period: what is missing, what to try, and (where there is room)
 * the two ways a new store gets its first figures. It read "No data for this period", which says
 * nothing a merchant can act on (the ease-of-use review of 2026-11-28).
 */
export function ReportEmpty({
  kind,
  lang,
  slug,
  compact = false,
  className,
}: {
  kind: ReportEmptyKind;
  lang: Lang;
  /** With the store's slug, the empty state offers to record an order or add a product. */
  slug?: string;
  /** A chart's or a table's own space: the words only. */
  compact?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  const ar = lang === "ar";
  const go = (path: string) =>
    void navigate({ href: `/admin/b/${encodeURIComponent(slug!)}/${path}` });
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1.5 text-center",
        compact ? "min-h-32 p-4" : "rounded-xl border border-dashed border-border p-10",
        className,
      )}
    >
      <p className="text-sm font-medium text-foreground">{WHAT[kind][lang]}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{HINT[lang]}</p>
      {slug && !compact && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => go("orders/new")}>
            <ReceiptText className="h-3.5 w-3.5" aria-hidden />
            {ar ? "سجّل طلباً" : "Record an order"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => go("inventory?action=new")}
          >
            <Package className="h-3.5 w-3.5" aria-hidden />
            {ar ? "أضف منتجاً" : "Add a product"}
          </Button>
        </div>
      )}
    </div>
  );
}
