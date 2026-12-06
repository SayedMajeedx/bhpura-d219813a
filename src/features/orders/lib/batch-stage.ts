import { arNounOblique, countOf } from "@/lib/arabic-count";
import { friendlyError } from "@/lib/friendly-error";

/**
 * What the orders list says after moving several orders at once. Each order goes through the
 * database's `set_order_stage` on its own, so some may move and others be refused (one not paid
 * up front, one closed): the list says how many moved and why the first refused one did not.
 * It once sent them all with an override and announced every one updated, whatever the answers.
 */
export type BatchOutcome = { moved: number; refused: unknown[] };

export function batchOutcome(results: PromiseSettledResult<unknown>[]): BatchOutcome {
  return {
    moved: results.filter((result) => result.status === "fulfilled").length,
    refused: results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => result.reason),
  };
}

export function batchStageMessage(
  outcome: BatchOutcome,
  lang: "ar" | "en",
  done: { ar: (orders: string) => string; en: (orders: string) => string },
): { kind: "success" | "warning" | "error"; text: string } {
  const ar = lang === "ar";
  const movedText =
    outcome.moved > 0
      ? ar
        ? done.ar(arNounOblique(outcome.moved, "order"))
        : done.en(countOf(outcome.moved, "order", "en"))
      : "";
  if (outcome.refused.length === 0) return { kind: "success", text: movedText };
  const reason = friendlyError(outcome.refused[0], { lang });
  const refusedText = ar
    ? `تعذّر تغيير ${arNounOblique(outcome.refused.length, "order")}: ${reason}`
    : `${countOf(outcome.refused.length, "order", "en")} not changed: ${reason}`;
  if (outcome.moved === 0) return { kind: "error", text: refusedText };
  return { kind: "warning", text: `${movedText}. ${refusedText}` };
}
