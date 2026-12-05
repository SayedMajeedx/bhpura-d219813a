import { depositSentence, type DepositTerms } from "@/lib/bookings/deposit";
import { arNounOblique, countOf } from "@/lib/arabic-count";

/**
 * The booking terms a service's page shows (in place of a product's shipping
 * and returns), from the store's public booking rules. The deposit is the one
 * the booking really takes (`depositTerms`): none when the store takes no card.
 */
export function bookingTermsText(
  rules: { lead_days?: number; hold_minutes?: number } | null | undefined,
  isAr: boolean,
  deposit?: DepositTerms,
): string {
  const lines: string[] = [];
  const lead = Number(rules?.lead_days ?? 0);
  if (lead === 1) lines.push(isAr ? "احجز قبل يوم على الأقل." : "Book at least a day ahead.");
  else if (lead > 1)
    lines.push(
      isAr
        ? `احجز قبل ${arNounOblique(lead, "day")} على الأقل.`
        : `Book at least ${countOf(lead, "day", "en")} ahead.`,
    );
  else lines.push(isAr ? "يمكن الحجز لنفس اليوم إن توفّر." : "Same-day bookings when available.");

  const depositLine = deposit ? depositSentence(deposit, isAr) : null;
  if (depositLine) lines.push(depositLine);
  const hold = Number(rules?.hold_minutes ?? 0);
  if (hold > 0) {
    lines.push(
      isAr
        ? `نحجز لك الموعد ${arNounOblique(hold, "minute")} وأنت تكمل الدفع.`
        : `Your date is held for ${countOf(hold, "minute", "en")} while you check out.`,
    );
  }
  lines.push(
    isAr
      ? "لتغيير الموعد أو إلغائه تواصل معنا، ونرتّب معك الأنسب."
      : "To change or cancel your booking, contact us and we will sort it out with you.",
  );
  return lines.join("\n");
}
