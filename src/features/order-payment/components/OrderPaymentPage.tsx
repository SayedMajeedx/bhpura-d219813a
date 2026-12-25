import { useState, type FormEvent } from "react";
import { useRouter } from "@tanstack/react-router";
import { CheckCircle2, Clock, Loader2, Wallet, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BenefitTransferDetails } from "@/features/checkout/components/BenefitTransferDetails";
import { uploadBenefitReceipt } from "@/lib/benefit-receipt";
import { orderNumberLabel } from "@/lib/order-number";
import { sendOrderReceipt, type OrderPayment } from "@/lib/order-payment-link.functions";
import { formatPrice, useStorefront } from "@/lib/storefront-context";

/**
 * Where a customer pays an order the store wrote for them: the amount, the store's BenefitPay
 * details and their receipt. Opened from the link staff send; once the receipt is in, the page
 * says it is being checked, and a paid or cancelled order says so.
 */
export function OrderPaymentPage({ payment, token }: { payment: OrderPayment; token: string }) {
  const { brand, lang, settings, t } = useStorefront();
  const router = useRouter();
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const number = orderNumberLabel(payment.number, payment.numberFormat);
  const money = (amount: number) => formatPrice(amount, payment.currency, lang);
  const state = sent ? "checking" : payment.state;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!receipt) {
      setProblem(t("أرفق صورة إيصال التحويل.", "Attach the transfer receipt."));
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const receiptId = await uploadBenefitReceipt(brand.id, receipt);
      const result = await sendOrderReceipt({ data: { slug: brand.slug, token, receiptId } });
      if (result.ok) {
        setSent(true);
      } else if (result.code === "changed") {
        await router.invalidate();
      } else {
        setProblem(
          result.code === "limited"
            ? t("محاولات كثيرة. حاول بعد قليل.", "Too many tries. Please try again in a while.")
            : t(
                "تعذّر إرسال الإيصال. حاول مرة أخرى أو تواصل مع المتجر.",
                "The receipt could not be sent. Try again or contact the store.",
              ),
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      setProblem(
        /JPG|5 MB/.test(message)
          ? t(
              "الصورة بصيغة JPG أو PNG أو WebP وبحجم أقل من 5 ميغابايت.",
              "Use a JPG, PNG or WebP picture under 5 MB.",
            )
          : t(
              "تعذّر رفع الإيصال. تحقق من الاتصال وحاول مرة أخرى.",
              "The receipt could not be uploaded. Check your connection and try again.",
            ),
      );
    } finally {
      setBusy(false);
    }
  };

  const done = {
    paid: {
      icon: CheckCircle2,
      tone: "text-success",
      title: t("الطلب مدفوع", "This order is paid"),
      text: t("لا شيء مطلوب الآن. شكراً لك.", "There is nothing to pay now. Thank you."),
    },
    checking: {
      icon: Clock,
      tone: "text-primary",
      title: t("وصل الإيصال", "We have your receipt"),
      text: t(
        "يراجع المتجر التحويل ثم يبدأ تجهيز الطلب.",
        "The store checks the transfer, then prepares your order.",
      ),
    },
    closed: {
      icon: XCircle,
      tone: "text-muted-foreground",
      title: t("الطلب ملغي", "This order was cancelled"),
      text: t("تواصل مع المتجر لأي استفسار.", "Contact the store with any question."),
    },
  };

  return (
    <div className="mx-auto w-full max-w-lg space-y-6 px-4 py-8 sm:py-12">
      <div className="space-y-2 text-center">
        <Wallet className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-2xl sm:text-3xl">{t("دفع الطلب", "Pay your order")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("رقم الطلب", "Order")} <bdi dir="ltr">{number}</bdi>
        </p>
      </div>
      {state === "open" ? (
        <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <div className="text-center">
            <p className="text-sm text-muted-foreground">
              {payment.part ? t("المطلوب الآن", "To pay now") : t("المبلغ", "Amount")}
            </p>
            <p className="mt-1 font-display text-3xl font-semibold leading-tight tabular-nums">
              {money(payment.due)}
            </p>
            {payment.part && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("من إجمالي", "Out of a total of")} {money(payment.total)}
              </p>
            )}
          </div>
          <BenefitTransferDetails
            brand={brand}
            settings={settings}
            receipt={receipt}
            setReceipt={(file) => {
              setReceipt(file);
              setProblem(null);
            }}
            action={t("ثم أرفق الإيصال وأرسله.", "then attach the receipt and send it.")}
            t={t}
          />
          {problem && (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          )}
          <Button type="submit" className="min-h-12 w-full text-base" disabled={busy}>
            {busy && <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />}
            {busy ? t("جارٍ الإرسال…", "Sending…") : t("إرسال الإيصال", "Send the receipt")}
          </Button>
        </form>
      ) : (
        (() => {
          const { icon: Icon, tone, title, text } = done[state];
          return (
            <div
              role="status"
              className="space-y-2 rounded-2xl border border-border bg-card p-6 text-center"
            >
              <Icon className={`mx-auto size-8 ${tone}`} aria-hidden="true" />
              <p className="text-lg font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          );
        })()
      )}
    </div>
  );
}
