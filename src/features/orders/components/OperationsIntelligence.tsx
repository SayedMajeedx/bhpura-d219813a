import { useMemo, useState } from "react";
import { countOf } from "@/lib/arabic-count";
import { Button } from "@/components/ui/button";
import { orderNumberLabel, type OrderNumberFormat } from "@/lib/order-number";
import { getFulfillmentBadgeDetails } from "@/lib/status-labels";
import {
  operationalIntelligence,
  type OperationsGroup,
  type OperationsOrder,
} from "../lib/operational-intelligence";

const PAGE_SIZE = 10;

export function OperationsIntelligence({
  orders,
  state,
  productionStages,
  timezone,
  numberFormat,
  lang,
  onOpen,
  onRetry,
  initialGroup,
}: {
  orders: readonly OperationsOrder[];
  state: "ready" | "failed";
  productionStages: boolean;
  timezone: string | null;
  numberFormat?: OrderNumberFormat | null;
  lang: "ar" | "en";
  onOpen: (id: string) => void;
  onRetry: () => void;
  initialGroup?: OperationsGroup;
}) {
  const ar = lang === "ar";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const [group, setGroup] = useState<OperationsGroup>(initialGroup ?? "waiting");
  const [page, setPage] = useState(0);
  const data = useMemo(
    () =>
      state === "ready" ? operationalIntelligence(orders, { productionStages, timezone }) : null,
    [orders, state, productionStages, timezone],
  );
  const rows = data?.groups[group] ?? [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const number = (n: number) =>
    n.toLocaleString(ar ? "ar-u-nu-latn" : "en", { maximumFractionDigits: 1 });
  // A whole number of days is counted as Arabic counts them; a part of one takes the bare noun.
  const daysOf = (days: number) => {
    const shown = Math.round(days * 10) / 10;
    return Number.isInteger(shown)
      ? countOf(shown, "day", lang)
      : `${number(shown)} ${t("days", "يوم")}`;
  };
  const labels: Record<OperationsGroup, string> = {
    waiting: t("Aging work", "مهام متأخرة"),
    missed: t("Missed requested windows", "مواعيد مطلوبة فائتة"),
    workshop: t("Workshop", "الورشة"),
    preparation: t("Preparation", "التجهيز"),
    handover: t("Handover", "التسليم"),
    deliveryIssues: t("Delivery exceptions", "مشكلات التوصيل"),
  };
  return (
    <details
      open={initialGroup ? true : undefined}
      className="rounded-xl border border-border-subtle bg-card px-3 py-2"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        {t("Orders to follow up", "متابعة الطلبات")}
        <span className="ms-2 text-xs font-normal text-muted-foreground">
          {data
            ? `${t("Waiting", "متأخرة")}: ${number(data.groups.waiting.length)} · ${t("Missed times", "مواعيد فائتة")}: ${timezone ? number(data.groups.missed.length) : "—"}`
            : t("Order data unavailable", "بيانات الطلبات غير متاحة")}
        </span>
      </summary>
      <div className="mt-3 space-y-3">
        {!data ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
            {t(
              "Cannot calculate insights until orders load.",
              "لا يمكن حساب المؤشرات حتى تحميل الطلبات.",
            )}
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t("Retry", "إعادة المحاولة")}
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-lg border border-border-subtle p-2">
                <p className="text-xs text-muted-foreground">
                  {t("Recorded deliveries · last 30 days", "التوصيلات المسجلة خلال 30 يومًا")}
                </p>
                <p className="text-lg font-semibold tabular-nums">{number(data.deliveries)}</p>
                {data.completedWithoutDeliveryTime > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {number(data.completedWithoutDeliveryTime)}{" "}
                    {t(
                      "recent completions missing a valid delivery time",
                      "طلبات مكتملة حديثًا دون وقت توصيل صالح",
                    )}
                  </p>
                )}
              </div>
              <div className="rounded-lg border border-border-subtle p-2">
                <p className="text-xs text-muted-foreground">
                  {t("Order-to-delivery time", "مدة الطلب حتى التوصيل")}
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {data.averageLeadDays === null ? "—" : daysOf(data.averageLeadDays)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {number(data.measuredLeadTime)} {t("measured deliveries", "توصيلات قابلة للقياس")}
                </p>
              </div>
              <div className="rounded-lg border border-border-subtle p-2">
                <p className="text-xs text-muted-foreground">
                  {t("Delivered by requested deadline", "التوصيل قبل انتهاء الموعد المطلوب")}
                </p>
                <p className="text-lg font-semibold tabular-nums">
                  {data.onTimeRate === null ? "—" : `${number(data.onTimeRate)}%`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {number(data.onTimeDeliveries)} / {number(data.scheduledDeliveries)}{" "}
                  {t("with recorded windows", "بمواعيد مسجلة")}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t(
                "Recorded delivery timestamps only. Order-to-delivery time is not courier transit time. Aging is an internal work signal, not a promised delivery deadline.",
                "تُحتسب أوقات التوصيل المسجلة فقط. مدة الطلب حتى التوصيل ليست مدة النقل. تأخر المهام مؤشر داخلي وليس وعدًا بموعد توصيل.",
              )}
            </p>
            {!timezone && (
              <p role="status" className="text-xs text-muted-foreground">
                {t(
                  "Requested-window metrics unavailable until store schedule settings load.",
                  "مؤشرات المواعيد غير متاحة حتى تحميل إعدادات الجدول.",
                )}
              </p>
            )}
            <div
              role="group"
              aria-label={t("Operational groups", "مجموعات العمليات")}
              className="flex flex-wrap gap-2"
            >
              {(Object.keys(labels) as OperationsGroup[]).map((key) => (
                <Button
                  key={key}
                  size="sm"
                  variant={group === key ? "default" : "outline"}
                  aria-pressed={group === key}
                  onClick={() => {
                    setGroup(key);
                    setPage(0);
                  }}
                >
                  {labels[key]} (
                  {key === "missed" && !timezone ? "—" : number(data.groups[key].length)})
                </Button>
              ))}
            </div>
            {group === "workshop" && (
              <p className="text-xs text-muted-foreground">
                {number(
                  data.groups.workshop.filter(
                    (row) => row.stage === "sent_to_tailor" || row.stage === "sent_to_workshop",
                  ).length,
                )}{" "}
                {t("with workshop", "لدى الورشة")} · {number(data.workshopPieces)}{" "}
                {t("explicitly custom pieces", "قطعة مسجلة كتفصيل")}
              </p>
            )}
            {group === "waiting" && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Aging work: at least 2 days since stage change (last recorded update if unavailable); 5+ days marked for review.",
                  "مهام منذ يومين على الأقل من تغيير المرحلة (آخر تحديث عند عدم توفره)؛ 5 أيام فأكثر للمراجعة.",
                )}
              </p>
            )}
            {group === "missed" && (
              <p className="text-xs text-muted-foreground">
                {t(
                  "Actionable delivery or pickup orders past the customer’s recorded date or window.",
                  "طلبات توصيل أو استلام قابلة للتنفيذ بعد انتهاء الموعد المطلوب المسجل.",
                )}
              </p>
            )}
            {group === "missed" && !timezone ? null : rows.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("No orders in this group.", "لا توجد طلبات في هذه المجموعة.")}
              </p>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE).map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0">
                      <Button
                        variant="link"
                        size="touch"
                        type="button"
                        onClick={() => onOpen(row.id)}
                        className="block h-auto min-w-0 whitespace-normal px-0 text-start text-foreground underline-offset-2"
                      >
                        {orderNumberLabel(row.invoiceNumber, numberFormat, row.id)}
                      </Button>
                      <p className="text-xs text-muted-foreground">
                        {row.stage === "awaiting_tailor"
                          ? t("Awaiting workshop", "بانتظار الورشة")
                          : row.stage === "failed"
                            ? t("Delivery failed", "تعذر التوصيل")
                            : getFulfillmentBadgeDetails(row.stage, lang).label}
                        {row.requestedDate && (
                          <span>
                            {" "}
                            ·{" "}
                            <span dir="ltr">
                              {row.requestedDate}
                              {row.requestedSlot ? ` ${row.requestedSlot}` : ""}
                            </span>
                          </span>
                        )}
                      </p>
                    </div>
                    {row.waitingDays !== null && (
                      <span
                        className={
                          row.late
                            ? "text-xs font-semibold text-destructive"
                            : "text-xs text-muted-foreground"
                        }
                      >
                        {t("Waiting", "في الانتظار")}{" "}
                        {countOf(Math.floor(row.waitingDays), "day", lang)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {pages > 1 && (
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage === 0}
                  onClick={() => setPage(safePage - 1)}
                >
                  {t("Previous", "السابق")}
                </Button>
                <span className="text-xs tabular-nums">
                  {safePage + 1} / {pages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage + 1 >= pages}
                  onClick={() => setPage(safePage + 1)}
                >
                  {t("Next", "التالي")}
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </details>
  );
}
