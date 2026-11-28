import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppDialogBody } from "@/components/ui/app-dialog";
import { invalidateBusinessSettings, saveBusinessSettings } from "@/lib/data/business-settings";
import { normalizeWhatsAppDigits } from "@/lib/storefront-mode";
import { friendlyError } from "@/lib/friendly-error";
import { SetupFooter } from "./SetupFooter";

/**
 * Screen five: the store's WhatsApp, where shoppers ask and where order messages lead. Saved as
 * Settings → Contact saves it.
 */
export function WhatsAppStep({
  brandId,
  lang,
  number,
  onBack,
  onDone,
  onSkip,
}: {
  brandId: string;
  lang: "ar" | "en";
  number: string | null;
  onBack: () => void;
  onDone: () => void;
  onSkip: () => void;
}) {
  const ar = lang === "ar";
  const qc = useQueryClient();
  const [value, setValue] = useState(number ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const digits = normalizeWhatsAppDigits(value);
    if (digits.length < 8) {
      setError(
        ar
          ? "اكتب رقم الواتساب بمفتاح الدولة، مثل 973 3xxx xxxx."
          : "Write the WhatsApp number with its country code, like 973 3xxx xxxx.",
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await saveBusinessSettings(brandId, { whatsapp_number: value.trim() });
      await invalidateBusinessSettings(qc, brandId);
      onDone();
    } catch (e) {
      setError(friendlyError(e, { lang, fallback: ar ? "تعذر الحفظ" : "Could not save" }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AppDialogBody>
        <div className="flex items-start gap-3">
          <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p className="text-sm text-muted-foreground">
            {ar
              ? "يسألك العملاء عليه من المتجر، وترسل منه رسائل الطلبات."
              : "Shoppers ask you on it from the store, and you send order messages from it."}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="setup-whatsapp" className="text-xs font-semibold">
            {ar ? "رقم الواتساب" : "WhatsApp number"}
          </Label>
          <Input
            id="setup-whatsapp"
            dir="ltr"
            inputMode="tel"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="+973 3xxx xxxx"
          />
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
