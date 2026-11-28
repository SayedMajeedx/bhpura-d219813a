import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Banknote, CreditCard, QrCode } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { AppDialogBody } from "@/components/ui/app-dialog";
import { invalidateBusinessSettings, saveBusinessSettings } from "@/lib/data/business-settings";
import { friendlyError } from "@/lib/friendly-error";
import { SetupFooter } from "./SetupFooter";

/**
 * Screen three: how shoppers pay. Cash on delivery and BenefitPay are turned on here; a card
 * needs the store's own payment gateway first, so the screen says where that is set up rather
 * than switching on a card checkout that cannot take a payment.
 */
export function PaymentStep({
  brandId,
  lang,
  settings,
  onBack,
  onDone,
  onSkip,
}: {
  brandId: string;
  lang: "ar" | "en";
  settings: {
    cod_enabled?: boolean | null;
    benefit_enabled?: boolean | null;
    benefit_account_number?: string | null;
    card_enabled?: boolean | null;
  } | null;
  onBack: () => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  const ar = lang === "ar";
  const qc = useQueryClient();
  const [cod, setCod] = useState(settings?.cod_enabled ?? true);
  const [benefit, setBenefit] = useState(Boolean(settings?.benefit_enabled));
  const [account, setAccount] = useState(settings?.benefit_account_number ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = Boolean(settings?.card_enabled);

  const problem =
    !cod && !benefit && !card
      ? ar
        ? "اختر طريقة دفع واحدة على الأقل."
        : "Choose at least one way to pay."
      : benefit && !account.trim()
        ? ar
          ? "اكتب رقم أو آيبان حساب بنفت باي."
          : "Write your BenefitPay number or IBAN."
        : null;

  const save = async () => {
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveBusinessSettings(brandId, {
        cod_enabled: cod,
        benefit_enabled: benefit,
        benefit_account_number: benefit
          ? account.trim()
          : (settings?.benefit_account_number ?? null),
      });
      await invalidateBusinessSettings(qc, brandId);
      onDone();
    } catch (e) {
      setError(friendlyError(e, { lang, fallback: ar ? "تعذر الحفظ" : "Could not save" }));
    } finally {
      setSaving(false);
    }
  };

  const row = (
    id: string,
    Icon: React.ElementType,
    title: string,
    hint: string,
    checked: boolean,
    onChange: (value: boolean) => void,
  ) => (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3.5">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <Label htmlFor={id} className="text-sm font-semibold">
            {title}
          </Label>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );

  return (
    <>
      <AppDialogBody>
        <p className="text-sm text-muted-foreground">
          {ar
            ? "كيف يدفع عملاؤك؟ تقدر تختار أكثر من طريقة."
            : "How do your customers pay? You can choose more than one."}
        </p>
        {row(
          "setup-cod",
          Banknote,
          ar ? "الدفع عند الاستلام" : "Cash on delivery",
          ar ? "يدفع العميل نقداً عند التسليم" : "The customer pays in cash at hand-over",
          cod,
          setCod,
        )}
        {row(
          "setup-benefit",
          QrCode,
          "BenefitPay",
          ar
            ? "يحوّل العميل ويرفع الإيصال، وتعتمده أنت"
            : "The customer transfers and uploads the receipt; you approve it",
          benefit,
          setBenefit,
        )}
        {benefit && (
          <div className="space-y-1.5">
            <Label htmlFor="setup-benefit-account" className="text-xs font-semibold">
              {ar ? "رقم أو آيبان حساب بنفت باي" : "BenefitPay number or IBAN"}
            </Label>
            <Input
              id="setup-benefit-account"
              dir="ltr"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="3xxxxxxx / BH..."
            />
          </div>
        )}
        <div className="flex items-start gap-3 rounded-xl border border-dashed border-border p-3.5 text-xs text-muted-foreground">
          <CreditCard className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {card
              ? ar
                ? "الدفع بالبطاقة مفعّل في متجرك."
                : "Card payments are on for your store."
              : ar
                ? "الدفع بالبطاقة يحتاج بوابة الدفع الخاصة بك أولاً. أعدّها لاحقاً من الربط والتكامل، ونساعدك من زر المساعدة."
                : "Card payments need your own payment gateway first. Set it up later in Integrations, and we can help from Help."}
          </span>
        </div>
      </AppDialogBody>
      <SetupFooter
        lang={lang}
        onBack={onBack}
        onSkip={onSkip}
        primary={ar ? "احفظ وتابع" : "Save and continue"}
        onPrimary={() => void save()}
        busy={saving}
        error={error}
      />
    </>
  );
}
