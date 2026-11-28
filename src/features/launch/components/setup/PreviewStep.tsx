import { Copy, ExternalLink, PartyPopper } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialogBody } from "@/components/ui/app-dialog";
import type { LaunchChecklist } from "@/features/launch/hooks/use-launch-checklist";
import { SetupFooter } from "./SetupFooter";

/**
 * Screen six: see the store as a shopper does, and copy its link to share. Opening or copying it
 * marks the launch checklist's "share your store" step, as the dashboard's buttons do.
 */
export function PreviewStep({
  lang,
  storefrontUrl,
  milestones,
  stepsLeft,
  onBack,
  onFinish,
}: {
  lang: "ar" | "en";
  storefrontUrl: string;
  milestones: LaunchChecklist["milestones"];
  /** Launch steps still open, said on the last screen so nothing is thought finished early. */
  stepsLeft: number;
  onBack: () => void;
  onFinish: () => void;
}) {
  const ar = lang === "ar";
  return (
    <>
      <AppDialogBody>
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-8 text-center">
          <PartyPopper className="h-10 w-10 text-primary" aria-hidden />
          <p className="text-base font-semibold">
            {ar ? "شاهد متجرك كما يراه عملاؤك." : "See your store as your customers do."}
          </p>
          <p className="max-w-sm break-all font-mono text-xs text-muted-foreground" dir="ltr">
            {storefrontUrl}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <a
                href={storefrontUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={milestones.handlePreviewStorefront}
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                {ar ? "افتح متجرك" : "Open your store"}
              </a>
            </Button>
            <Button type="button" variant="outline" onClick={milestones.handleCopyStoreLink}>
              <Copy className="h-4 w-4" aria-hidden />
              {ar ? "انسخ الرابط" : "Copy the link"}
            </Button>
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">
            {stepsLeft > 0
              ? ar
                ? `باقي خطوات في قائمة الإطلاق: ${stepsLeft}. تجدها في لوحة التحكم.`
                : `${stepsLeft} launch ${stepsLeft === 1 ? "step is" : "steps are"} left; you'll find them on the dashboard.`
              : ar
                ? "أنجزت كل خطوات الإطلاق."
                : "Every launch step is done."}
          </p>
        </div>
      </AppDialogBody>
      <SetupFooter
        lang={lang}
        onBack={onBack}
        primary={ar ? "انتهيت" : "Done"}
        onPrimary={onFinish}
      />
    </>
  );
}
