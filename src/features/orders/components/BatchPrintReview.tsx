import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import type { PreparedPrint } from "@/features/orders/hooks/use-print-orders";
import type { PrintSkip } from "@/features/orders/lib/batch-print";
import { orderNumberLabel } from "@/lib/order-number";

const reasons: Record<PrintSkip, { ar: string; en: string }> = {
  filtered: { ar: "خارج نتائج التصفية الحالية", en: "Outside the current filtered list" },
  unavailable: { ar: "تعذر قراءة الطلب", en: "Could not read this order" },
  draft: { ar: "مسودة أو بلا رقم طلب", en: "Draft or missing order number" },
  closed: { ar: "طلب مغلق أو ملغى", en: "Closed or cancelled order" },
  not_physical: { ar: "ليس طلب توصيل أو استلام", en: "Not a delivery or pickup order" },
  no_items: { ar: "لا توجد قطع بكميات صالحة", en: "No valid item quantities" },
  no_workshop: { ar: "لا توجد قطع تحتاج إلى ورقة عمل للورشة", en: "No active workshop pieces" },
  invalid_totals: {
    ar: "تعذر التحقق من مبالغ الطلب المسجلة",
    en: "Saved order amounts could not be verified",
  },
};

export function BatchPrintReview({
  prepared,
  lang,
  onClose,
  onPrint,
}: {
  prepared: PreparedPrint | null;
  lang: "ar" | "en";
  onClose: () => void;
  onPrint: () => void;
}) {
  if (!prepared) return null;
  const ar = lang === "ar";
  const ready = prepared.entries.filter((entry) => !entry.skip).length;
  const skipped = prepared.entries.length - ready;
  const title =
    prepared.kind === "delivery_notes"
      ? ar
        ? "مراجعة أوراق التسليم"
        : "Review delivery notes"
      : prepared.kind === "thermal_receipts"
        ? ar
          ? "مراجعة الإيصالات الحرارية"
          : "Review thermal receipts"
        : ar
          ? "مراجعة أوراق العمل"
          : "Review job sheets";
  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      kind="task"
      size="md"
    >
      <AppDialogHeader
        title={title}
        description={
          ar
            ? "راجع الطلبات الجاهزة والمستبعدة قبل فتح نافذة الطباعة."
            : "Review included and skipped orders before opening the print preview."
        }
      />
      <AppDialogBody>
        <p className="mb-3 text-sm font-medium" role="status">
          {ar
            ? `جاهز للطباعة: ${ready} · مستبعد: ${skipped}`
            : `${ready} ready · ${skipped} skipped`}
        </p>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {prepared.entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
            >
              <span className="font-medium" dir="ltr">
                {orderNumberLabel(entry.invoiceNumber, prepared.numberFormat, entry.id)}
              </span>
              <span className={entry.skip ? "text-muted-foreground" : "text-foreground"}>
                {entry.skip ? reasons[entry.skip][lang] : ar ? "جاهز" : "Ready"}
              </span>
            </li>
          ))}
        </ul>
      </AppDialogBody>
      <AppDialogFooter>
        <Button variant="outline" onClick={onClose}>
          {ar ? "إغلاق" : "Close"}
        </Button>
        <Button disabled={ready === 0} onClick={onPrint}>
          {ar ? `طباعة المستندات (${ready})` : `Print documents (${ready})`}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
