import { AlertTriangle, Ruler } from "lucide-react";
import { AppConfirm } from "@/components/ui/app-confirm";
import { gapWords, type WorkshopReadiness } from "@/features/orders/lib/workshop-readiness";

const WARNING_WORDS = {
  no_customer: {
    ar: "الطلب بدون عميل: لن يُعرف لمن القطعة حين تجهز.",
    en: "The order has no customer: nobody to hand the piece to when it is ready.",
  },
  unconfirmed: {
    ar: "لم يؤكد العميل المقاسات بعد: أرسلها له من «تأكيد العميل للمقاسات».",
    en: "The customer has not confirmed the measurements yet: send them from Customer's confirmation.",
  },
  unpaid: {
    ar: "لم يُسجَّل أي دفع على الطلب بعد.",
    en: "No payment is recorded on this order yet.",
  },
} as const;

/**
 * What stands between an order and the workshop, said before "Send to workshop" goes on: a piece
 * made to measure without its required measurements waits (no way to send), and an order with no
 * customer or no payment is said and may still go.
 */
export function WorkshopReadinessCheck({
  open,
  onOpenChange,
  readiness,
  lang,
  title,
  onContinue,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  readiness: WorkshopReadiness;
  lang: "ar" | "en";
  /** The send's words in this store ("Send to workshop"). */
  title: string;
  onContinue: () => void;
}) {
  const isAr = lang === "ar";
  const blocked = readiness.blockers.length > 0;
  return (
    <AppConfirm
      open={open}
      onOpenChange={onOpenChange}
      dir={isAr ? "rtl" : "ltr"}
      icon={blocked ? <Ruler className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
      title={
        blocked
          ? isAr
            ? "ليست جاهزة للورشة بعد"
            : "Not ready for the workshop yet"
          : isAr
            ? "قبل الإرسال للورشة"
            : "Before it goes to the workshop"
      }
      description={
        blocked
          ? isAr
            ? "أكمل المقاسات المطلوبة من «المقاسات والملاحظات» على البند، ثم أرسل."
            : "Complete the required measurements from the line's Measurements & notes, then send."
          : undefined
      }
      cancelLabel={blocked ? (isAr ? "حسناً" : "OK") : isAr ? "رجوع" : "Back"}
      confirmLabel={isAr ? `${title} رغم ذلك` : `${title} anyway`}
      action={blocked ? null : undefined}
      onConfirm={onContinue}
    >
      <ul className="space-y-2 text-sm">
        {readiness.blockers.map((b, i) => (
          <li
            key={b.lineId ?? i}
            className="rounded-lg border border-destructive/30 bg-destructive/5 p-2.5"
          >
            <span className="font-semibold">{b.name}</span>
            <span className="block text-xs text-muted-foreground">
              {isAr ? "ناقص: " : "Missing: "}
              {gapWords(b.gaps, lang)}
            </span>
          </li>
        ))}
        {readiness.warnings.map((w) => (
          <li
            key={w}
            className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-xs"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            {WARNING_WORDS[w][lang]}
          </li>
        ))}
      </ul>
    </AppConfirm>
  );
}
