import { useQuery } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { tailoredReadyDay } from "@/addons/made-to-order/lib/tailored-piece";

/**
 * When the piece should be ready if it goes to the workshop today, from the made-to-order time
 * the store wrote (Orders → Fulfillment): what staff promise the customer at the counter. A store
 * that wrote none sees nothing; a day is never made up.
 */
export function TailoredReadyDay({ brandId, isAr }: { brandId: string; isAr: boolean }) {
  const settingsQ = useQuery(businessSettingsQueries.detail(brandId));
  const ready = tailoredReadyDay(settingsQ.data, isAr ? "ar" : "en", new Date());
  if (!ready) return null;
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
      <span>
        {ready.day
          ? isAr
            ? `جاهزة حوالي ${ready.day} إن دخلت الورشة اليوم (${ready.text}).`
            : `Ready around ${ready.day} if it goes to the workshop today (${ready.text}).`
          : isAr
            ? `مدة التفصيل: ${ready.text}`
            : `Made to order: ${ready.text}`}
      </span>
    </p>
  );
}
