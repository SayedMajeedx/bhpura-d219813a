import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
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
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { formatMoney } from "@/lib/format";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { friendlyError } from "@/lib/friendly-error";
import { recordOrderRefund } from "@/lib/data/orders";
import { refundOrderToCard } from "@/lib/order-refund.functions";
import {
  defaultRefundMethod,
  refundFormProblem,
  refundMethodLabel,
  refundMethodsFor,
  type RefundMethod,
  type RefundOrder,
} from "@/features/orders/lib/refunds";

/**
 * Gives back money on a cancelled order: to the card through Tap (the server asks Tap and records
 * what it says), or recorded as given back by the store itself (cash, BenefitPay, a transfer, the
 * card machine). The amount starts at what is left; the database refuses more.
 */
export function RefundDialog({
  open,
  onOpenChange,
  order,
  orderId,
  left,
  currency,
  lang,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: RefundOrder;
  orderId: string;
  left: number;
  currency: string;
  lang: "ar" | "en";
  onDone: () => void | Promise<void>;
}) {
  const isAr = lang === "ar";
  const amountId = useId();
  const methodId = useId();
  const referenceId = useId();
  const noteId = useId();
  const [amount, setAmount] = useState(left.toFixed(3));
  const [method, setMethod] = useState<RefundMethod>(defaultRefundMethod(order));
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const problem = refundFormProblem(amount, left, lang);
  const money = (n: number) => formatMoney(n, currency, lang);

  const close = (next: boolean) => {
    if (!next) {
      setAmount(left.toFixed(3));
      setMethod(defaultRefundMethod(order));
      setReference("");
      setNote("");
      setTried(false);
      setRequestId(crypto.randomUUID());
    }
    onOpenChange(next);
  };

  const submit = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    const value = Math.round(Number(amount) * 1000) / 1000;
    try {
      if (method === "tap") {
        const result = await refundOrderToCard({
          data: { orderId, amount: value, note: note.trim() || undefined, requestId },
        });
        if (result.status === "failed") {
          toast.error(
            isAr
              ? `لم يقبل Tap الاسترداد: ${friendlyError(result.failure ?? "", { lang })}`
              : `Tap did not take the refund: ${friendlyError(result.failure ?? "", { lang })}`,
          );
          await onDone();
          setBusy(false);
          close(false);
          return;
        }
        toast.success(
          isAr ? `أُعيد ${money(value)} إلى البطاقة` : `${money(value)} refunded to the card`,
        );
      } else {
        await recordOrderRefund({ orderId, amount: value, method, reference, note, requestId });
        toast.success(
          isAr ? `سُجّل استرداد ${money(value)}` : `Refund of ${money(value)} recorded`,
        );
      }
      await onDone();
      setBusy(false);
      close(false);
    } catch (error) {
      toast.error(getFriendlyErrorMessage(error, isAr ? "تعذّر الاسترداد" : "Could not refund"));
      await onDone();
      setBusy(false);
    }
  };

  return (
    <AppDialog open={open} onOpenChange={close} kind="form" size="sm" busy={busy} onSubmit={submit}>
      <AppDialogHeader
        title={isAr ? "استرداد المبلغ" : "Refund the customer"}
        description={isAr ? `بقي للاسترداد ${money(left)}.` : `${money(left)} is left to refund.`}
      />
      <AppDialogBody>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor={amountId}>
              {isAr ? `المبلغ (${currency})` : `Amount (${currency})`}
            </Label>
            <Input
              id={amountId}
              dir="ltr"
              inputMode="decimal"
              className="font-bold tabular-nums"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={methodId}>{isAr ? "طريقة الاسترداد" : "How it goes back"}</Label>
            <Select value={method} onValueChange={(v) => setMethod(v as RefundMethod)}>
              <SelectTrigger id={methodId} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {refundMethodsFor(order).map((m) => (
                  <SelectItem key={m} value={m}>
                    {refundMethodLabel(m, lang)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {method === "tap"
                ? isAr
                  ? "يُرسل الطلب إلى Tap الآن، ويصل المبلغ إلى بطاقة العميل خلال أيام حسب البنك."
                  : "Tap is asked now; the money reaches the customer's card within days, by their bank."
                : isAr
                  ? "سجّل ما أعدته للعميل بنفسك. لا يُرسل شيء تلقائيًا."
                  : "Record what you gave back yourself. Nothing is sent automatically."}
            </p>
          </div>
          {method !== "tap" && (
            <div className="space-y-1.5">
              <Label htmlFor={referenceId}>
                {isAr ? "المرجع (اختياري)" : "Reference (optional)"}
              </Label>
              <Input
                id={referenceId}
                maxLength={200}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                placeholder={isAr ? "رقم التحويل أو الإيصال" : "Transfer or receipt number"}
              />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={noteId}>{isAr ? "ملاحظة (اختياري)" : "Note (optional)"}</Label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
        </div>
      </AppDialogBody>
      <AppDialogFooter error={tried && problem ? problem : undefined}>
        <Button type="button" variant="outline" disabled={busy} onClick={() => close(false)}>
          {isAr ? "رجوع" : "Back"}
        </Button>
        <Button type="submit" className="gap-2 font-bold" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {method === "tap"
            ? isAr
              ? "استرداد إلى البطاقة"
              : "Refund to the card"
            : isAr
              ? "تسجيل الاسترداد"
              : "Record the refund"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
