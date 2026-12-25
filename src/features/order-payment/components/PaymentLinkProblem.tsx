import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Link2Off, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { homeCountryOf } from "@/lib/home-country";
import { useStorefront } from "@/lib/storefront-context";
import { whatsappChatUrl, whatsappMessageUrl } from "@/lib/whatsapp-phone";

/**
 * A payment link that opens nothing: cut short when it was copied, another store's, or for an order
 * the store no longer takes a transfer for (`broken`); or an order that could not be read just now
 * (`failed`, which offers to try again). Drawn inside the store, in the shopper's language, with a
 * way to ask the store for a new link. The page once left the store for the layout's own screen,
 * which said in English that the brand has no storefront.
 */
export function PaymentLinkProblem({ reason }: { reason: "broken" | "failed" }) {
  const { brand, settings, t } = useStorefront();
  const router = useRouter();
  const [trying, setTrying] = useState(false);
  const home = homeCountryOf(settings);
  const reachable =
    settings.whatsapp_enabled && whatsappChatUrl(settings.whatsapp_number, home) !== null;
  const failed = reason === "failed";

  const tryAgain = async () => {
    setTrying(true);
    try {
      await router.invalidate();
    } finally {
      setTrying(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-16 text-center sm:py-20">
      <Link2Off className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-4 font-display text-2xl sm:text-3xl">
        {failed
          ? t("تعذّر فتح صفحة الدفع", "The payment page could not be opened")
          : t("رابط الدفع لا يعمل", "This payment link does not work")}
      </h1>
      <p className="mt-3 text-muted-foreground">
        {failed
          ? t(
              "تحقق من الاتصال وحاول مرة أخرى بعد قليل.",
              "Check your connection and try again in a moment.",
            )
          : t(
              "ربما نُسخ الرابط ناقصًا أو لم يعد صالحًا. اطلب من المتجر رابطًا جديدًا.",
              "It may have been copied incompletely, or is no longer valid. Ask the store for a new one.",
            )}
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {failed && (
          <Button type="button" className="min-h-11" onClick={tryAgain} disabled={trying}>
            {trying && <Loader2 className="me-2 size-4 animate-spin" aria-hidden="true" />}
            {t("حاول مرة أخرى", "Try again")}
          </Button>
        )}
        {reachable && (
          <Button asChild variant={failed ? "outline" : "default"} className="min-h-11">
            <a
              href={whatsappMessageUrl(
                settings.whatsapp_number,
                t(
                  "رابط الدفع الذي وصلني لا يعمل. أحتاج رابطًا جديدًا.",
                  "The payment link I received does not work. I need a new one.",
                ),
                home,
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("تواصل مع المتجر على واتساب", "Message the store on WhatsApp")}
            </a>
          </Button>
        )}
      </div>
      <Link
        to="/$slug"
        params={{ slug: brand.slug }}
        className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4"
      >
        {t("العودة للرئيسية", "Back to home")}
      </Link>
    </div>
  );
}
