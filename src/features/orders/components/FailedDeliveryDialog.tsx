import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { cn, getFriendlyErrorMessage } from "@/lib/utils";
import { recordFailedDelivery, type FailedDeliveryResult } from "@/lib/data/orders";
import {
  FAILURE_REASONS,
  failureFormProblem,
  failureReasonLabel,
  type FailureReason,
} from "@/features/orders/lib/delivery-failure";

/**
 * "Couldn't deliver": why the parcel did not reach the customer, recorded by the courier at the
 * door (or by staff for them) through `record_failed_delivery`. The order then waits on the team,
 * who send it again, take it back to the store or cancel it.
 */
export function FailedDeliveryDialog({
  open,
  onOpenChange,
  orderId,
  lang,
  onRecorded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  lang: "ar" | "en";
  onRecorded: (result: FailedDeliveryResult) => void | Promise<void>;
}) {
  const isAr = lang === "ar";
  const noteId = useId();
  const [reason, setReason] = useState<FailureReason | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = failureFormProblem(reason, note, lang);

  const reset = (next: boolean) => {
    if (!next) {
      setReason(null);
      setNote("");
      setTried(false);
    }
    onOpenChange(next);
  };

  const submit = async () => {
    setTried(true);
    if (problem || !reason) return;
    setBusy(true);
    try {
      const result = await recordFailedDelivery(orderId, reason, note);
      toast.success(isAr ? "تم تسجيل تعذّر التوصيل" : "Failed delivery recorded");
      await onRecorded(result);
      setBusy(false);
      reset(false);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, isAr ? "تعذّر تسجيل ذلك" : "Could not record it"));
      setBusy(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={reset}
      kind="form"
      size="sm"
      busy={busy}
      dirty={reason !== null || note.trim() !== ""}
      onSubmit={submit}
    >
      <AppDialogHeader
        title={isAr ? "تعذّر التوصيل" : "Couldn't deliver"}
        description={
          isAr
            ? "ما الذي حدث؟ يصل السبب إلى فريق المتجر ليقرر الخطوة التالية."
            : "What happened? The team sees the reason and decides what comes next."
        }
      />
      <AppDialogBody>
        <div className="space-y-4">
          <div role="radiogroup" aria-label={isAr ? "السبب" : "Reason"} className="grid gap-2">
            {FAILURE_REASONS.map((key) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={reason === key}
                onClick={() => setReason(key)}
                className={cn(
                  "min-h-12 rounded-xl border px-3 py-2 text-start text-sm font-semibold transition-colors duration-(--motion-quick)",
                  reason === key
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                {failureReasonLabel(key, lang)}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={noteId}>
              {reason === "other"
                ? isAr
                  ? "السبب"
                  : "Reason"
                : isAr
                  ? "ملاحظة (اختياري)"
                  : "Note (optional)"}
            </Label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={
                isAr ? "مثال: الباب مغلق، اتصلت مرتين" : "e.g. gate locked, called twice"
              }
            />
          </div>
        </div>
      </AppDialogBody>
      <AppDialogFooter error={tried && problem ? problem : undefined}>
        <Button
          type="button"
          variant="outline"
          className="h-12"
          disabled={busy}
          onClick={() => reset(false)}
        >
          {isAr ? "رجوع" : "Back"}
        </Button>
        <Button
          type="submit"
          variant="destructive"
          className="h-12 gap-2 font-bold"
          disabled={busy}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {isAr ? "تسجيل تعذّر التوصيل" : "Record failed delivery"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
