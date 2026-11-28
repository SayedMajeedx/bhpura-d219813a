import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialogFooter } from "@/components/ui/app-dialog";

/**
 * The guided setup's buttons, the same on every screen: back, skip for now, and the screen's own
 * step (save and go on). A screen may be skipped: the launch checklist keeps what is left.
 */
export function SetupFooter({
  lang,
  onBack,
  onSkip,
  primary,
  onPrimary,
  busy = false,
  disabled = false,
  error,
}: {
  lang: "ar" | "en";
  onBack?: () => void;
  onSkip?: () => void;
  primary: string;
  onPrimary: () => void;
  busy?: boolean;
  disabled?: boolean;
  error?: string | null;
}) {
  const ar = lang === "ar";
  return (
    <AppDialogFooter error={error}>
      {onBack && (
        <Button type="button" variant="ghost" onClick={onBack} disabled={busy}>
          {ar ? "السابق" : "Back"}
        </Button>
      )}
      {onSkip && (
        <Button type="button" variant="outline" onClick={onSkip} disabled={busy}>
          {ar ? "تخطَّ الآن" : "Skip for now"}
        </Button>
      )}
      <Button type="button" onClick={onPrimary} disabled={busy || disabled}>
        {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {primary}
      </Button>
    </AppDialogFooter>
  );
}
