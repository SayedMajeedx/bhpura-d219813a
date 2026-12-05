import * as React from "react";
import { Store, Scissors } from "lucide-react";
import { AppConfirm } from "@/components/ui/app-confirm";
import { Button } from "@/components/ui/button";
import { useLastWhileClosing } from "@/hooks/use-last-while-closing";
import type { useVocabulary } from "@/hooks/use-vocabulary";

type Answer = "incubator" | "custom" | null;
type Request = { name: string; partnerStock: number; resolve: (answer: Answer) => void };

let show: ((request: Request) => void) | null = null;

/**
 * Asks where a piece added to an order comes from when it could be a partner shop's or made to
 * order (`supplyNeedsChoice`): resolves the choice, or null when the person backs out. With no
 * host mounted (a test rendering one card) it answers `fallback`, the line's usual first source.
 */
export function askLineSupply(
  options: { name: string; partnerStock: number },
  fallback: Answer,
): Promise<Answer> {
  if (!show) return Promise.resolve(fallback);
  const open = show;
  return new Promise((resolve) => open({ ...options, resolve }));
}

/** Draws `askLineSupply`'s question; mounted once with the order's lines. */
export function LineSupplyAskHost({
  lang,
  vocabulary,
}: {
  lang: "ar" | "en";
  vocabulary: ReturnType<typeof useVocabulary>["vocabulary"];
}) {
  const [request, setRequest] = React.useState<Request | null>(null);
  React.useEffect(() => {
    show = (next) =>
      setRequest((current) => {
        current?.resolve(null);
        return next;
      });
    return () => {
      show = null;
    };
  }, []);
  const finish = (answer: Answer) => {
    request?.resolve(answer);
    setRequest(null);
  };
  const shown = useLastWhileClosing(request);
  const isAr = lang === "ar";
  const madeWord = vocabulary.made_to_order?.[lang] || (isAr ? "تفصيل حسب الطلب" : "Made to order");
  return (
    <AppConfirm
      open={request !== null}
      onOpenChange={(open) => !open && finish(null)}
      dir={isAr ? "rtl" : "ltr"}
      title={isAr ? "من أين تأتي هذه القطعة؟" : "Where does this piece come from?"}
      description={
        <>
          <bdi>{shown?.name}</bdi>
          {isAr ? ": لا قطع جاهزة في المخزون الرئيسي." : ": the store has no ready piece of it."}
        </>
      }
      action={null}
    >
      <div className="grid gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-auto min-h-11 justify-start gap-2 whitespace-normal py-2 text-start"
          onClick={() => finish("incubator")}
        >
          <Store className="h-4 w-4 shrink-0" aria-hidden />
          {isAr
            ? `من المحل الشريك (${shown?.partnerStock ?? 0})`
            : `From the partner shop (${shown?.partnerStock ?? 0})`}
        </Button>
        <Button
          type="button"
          className="h-auto min-h-11 justify-start gap-2 whitespace-normal py-2 text-start"
          onClick={() => finish("custom")}
        >
          <Scissors className="h-4 w-4 shrink-0" aria-hidden />
          {madeWord}
        </Button>
      </div>
    </AppConfirm>
  );
}
