import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { AppDialog, AppDialogBody, AppDialogHeader } from "@/components/ui/app-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useStoreCurrency } from "@/hooks/use-store-currency";
import { isServicesProfile } from "@/lib/store-profile";
import { normalizeWhatsAppDigits } from "@/lib/storefront-mode";
import { useLaunchChecklist } from "@/features/launch/hooks/use-launch-checklist";
import {
  firstOpenStep,
  guidedSteps,
  type SetupFacts,
  type SetupStepId,
} from "@/features/launch/lib/guided-setup";
import { LookStep } from "./setup/LookStep";
import { ProductStep } from "./setup/ProductStep";
import { PaymentStep } from "./setup/PaymentStep";
import { DeliveryStep } from "./setup/DeliveryStep";
import { WhatsAppStep } from "./setup/WhatsAppStep";
import { PreviewStep } from "./setup/PreviewStep";

const TITLES: Record<SetupStepId, { ar: string; en: string }> = {
  look: { ar: "شعارك ولون متجرك", en: "Your logo and colour" },
  product: { ar: "أول منتج", en: "Your first product" },
  payment: { ar: "كيف يدفع عملاؤك", en: "How customers pay" },
  delivery: { ar: "كيف توصل الطلبات", en: "How orders reach customers" },
  whatsapp: { ar: "واتساب متجرك", en: "Your WhatsApp" },
  preview: { ar: "شاهد متجرك", en: "See your store" },
};

/**
 * The guided first hour: six screens after sign-up (the owner's choice of 2026-11-28), each
 * saving what it asks, each skippable, opening on the first one still to do. What it saves is
 * what Settings saves, and the launch checklist is its record.
 */
export function GuidedSetup({
  open,
  onOpenChange,
  brandId,
  slug,
  lang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  brandId: string;
  slug: string;
  lang: "ar" | "en";
}) {
  const ar = lang === "ar";
  const checklist = useLaunchChecklist({ brandId, slug, lang, enabled: open });
  const settingsQ = useQuery({ ...businessSettingsQueries.detail(brandId), enabled: open });
  const settings = settingsQ.data ?? null;
  const { profile } = useAdminStoreProfile(brandId);
  const currency = useStoreCurrency(brandId);
  const services = isServicesProfile(profile.modules);
  const catalog = settings?.storefront_mode === "catalog";
  const steps = useMemo(() => guidedSteps({ services, catalog }), [services, catalog]);

  const facts: SetupFacts = useMemo(() => {
    const done = (id: string) => checklist.steps.some((s) => s.id === id && s.isComplete);
    return {
      logo: done("logo"),
      colour: done("palette"),
      products: done("products"),
      payments: done("payments"),
      delivery: done("fulfillment"),
      whatsapp: normalizeWhatsAppDigits(settings?.whatsapp_number).length > 0,
      previewed: done("share"),
    };
  }, [checklist.steps, settings?.whatsapp_number]);

  // Opens on the first screen still to do, once what it knows has arrived.
  const [index, setIndex] = useState(0);
  const placed = useRef(false);
  useEffect(() => {
    if (!open) {
      placed.current = false;
      return;
    }
    if (placed.current || !checklist.ready || settingsQ.isPending) return;
    placed.current = true;
    setIndex(firstOpenStep(steps, facts));
  }, [open, checklist.ready, settingsQ.isPending, steps, facts]);

  const step = steps[Math.min(index, steps.length - 1)];
  const next = () => setIndex((i) => Math.min(i + 1, steps.length - 1));
  const back = () => setIndex((i) => Math.max(i - 1, 0));
  const finish = () => onOpenChange(false);
  const ready = checklist.ready && !settingsQ.isPending;
  const common = { lang, onBack: back, onDone: next, onSkip: next };

  return (
    <AppDialog open={open} onOpenChange={onOpenChange} kind="task" size="md">
      <AppDialogHeader
        icon={<Sparkles />}
        title={ar ? "جهّز متجرك" : "Set up your store"}
        description={step ? TITLES[step][lang] : undefined}
        meta={
          <div className="space-y-1.5">
            <span>
              {ar
                ? `الخطوة ${index + 1} من ${steps.length}`
                : `Step ${index + 1} of ${steps.length}`}
            </span>
            <div className="flex gap-1" aria-hidden>
              {steps.map((id, i) => (
                <span
                  key={id}
                  className={`h-1 flex-1 rounded-full ${i <= index ? "bg-primary" : "bg-muted"}`}
                />
              ))}
            </div>
          </div>
        }
      />
      {!ready ? (
        <AppDialogBody>
          <Skeleton className="h-40 w-full rounded-2xl" />
        </AppDialogBody>
      ) : step === "look" ? (
        <LookStep
          key="look"
          brandId={brandId}
          lang={lang}
          logoUrl={settings?.logo_url ?? null}
          accent={settings?.storefront_accent_color ?? null}
          onDone={next}
          onSkip={next}
        />
      ) : step === "product" ? (
        <ProductStep
          key="product"
          brandId={brandId}
          services={services}
          done={facts.products}
          {...common}
        />
      ) : step === "payment" ? (
        <PaymentStep key="payment" brandId={brandId} settings={settings} {...common} />
      ) : step === "delivery" ? (
        <DeliveryStep
          key="delivery"
          brandId={brandId}
          currency={currency}
          settings={settings}
          {...common}
        />
      ) : step === "whatsapp" ? (
        <WhatsAppStep
          key="whatsapp"
          brandId={brandId}
          number={settings?.whatsapp_number ?? null}
          {...common}
        />
      ) : (
        <PreviewStep
          key="preview"
          lang={lang}
          storefrontUrl={checklist.storefrontUrl}
          milestones={checklist.milestones}
          stepsLeft={checklist.total - checklist.completed}
          onBack={back}
          onFinish={finish}
        />
      )}
    </AppDialog>
  );
}
