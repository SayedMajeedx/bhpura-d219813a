import { useState } from "react";
import { countOf } from "@/lib/arabic-count";
import { Button } from "@/components/ui/button";
import type { CustomerCrmStats } from "@/lib/commerce-metrics";
import { isMarketingEligible } from "@/lib/marketing-eligibility";
import type { customerIntelligence, CustomerOpportunity } from "../lib/customer-intelligence";

type Contact = {
  id: string;
  name: string;
  phone?: string | null;
  marketing_consent?: boolean | null;
  opted_out_at?: string | null;
};
const PAGE_SIZE = 10;

export function CustomerIntelligence({
  insight,
  customers,
  stats,
  isAr,
  onOpen,
  initialSegment,
}: {
  insight: ReturnType<typeof customerIntelligence>;
  customers: readonly Contact[];
  stats: ReadonlyMap<string, CustomerCrmStats>;
  isAr: boolean;
  onOpen: (id: string) => void;
  initialSegment?: CustomerOpportunity;
}) {
  const t = (en: string, ar: string) => (isAr ? ar : en);
  const [segment, setSegment] = useState<CustomerOpportunity>(initialSegment ?? "inactiveVip");
  const [page, setPage] = useState(0);
  const ids = insight.opportunities[segment];
  const pages = Math.max(1, Math.ceil(ids.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const contacts = new Map(customers.map((c) => [c.id, c]));
  const eligible = ids.filter((id) => {
    const contact = contacts.get(id);
    return contact && isMarketingEligible(contact, stats.get(id)?.totalOrders ?? 0).eligible;
  }).length;
  return (
    <details
      open={initialSegment ? true : undefined}
      className="rounded-xl border border-border-subtle bg-card px-3 py-2"
    >
      <summary className="cursor-pointer text-sm font-semibold">
        {t("Customers to follow up", "عملاء للمتابعة")}
        <span className="ms-2 text-xs font-normal text-muted-foreground">
          {insight.opportunities.inactiveVip.length}{" "}
          {t("inactive VIPs", "من كبار العملاء غير النشطين")}
        </span>
      </summary>
      <div className="mt-3 space-y-3">
        <div className="rounded-lg border border-border-subtle p-3">
          <p className="text-xs font-medium text-muted-foreground">
            {t("60-day second-purchase rate", "نسبة الشراء الثاني خلال 60 يومًا")}
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {insight.secondPurchaseRate === null ? "—" : `${insight.secondPurchaseRate}%`}
          </p>
          <p className="text-xs text-muted-foreground">
            {insight.cohortBuyers > 0
              ? t(
                  `${insight.cohortRepeatBuyers} of ${insight.cohortBuyers} buyers returned within 60 days of their first confirmed order.`,
                  `عادوا للشراء خلال 60 يومًا من أول طلب مؤكد: ${insight.cohortRepeatBuyers} من ${insight.cohortBuyers}.`,
                )
              : t(
                  "Not enough mature first-purchase history.",
                  "لم يمضِ وقت كافٍ على أول طلبات العملاء لحساب النسبة.",
                )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              "First recorded confirmed order 60–180 days ago; buyers have a full 60-day observation window.",
              "أول طلب مؤكد مسجل قبل 60–180 يومًا؛ لكل مشترٍ فترة متابعة كاملة قدرها 60 يومًا.",
            )}
          </p>
        </div>
        <div
          role="group"
          aria-label={t("Customer opportunities", "فرص العملاء")}
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["inactiveVip", t("Inactive VIPs", "كبار العملاء غير النشطين")],
              ["inactiveRepeat", t("Inactive repeat buyers", "العملاء المتكررون غير النشطين")],
              ["firstTime", t("Recent first-time buyers", "العملاء الجدد")],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={segment === key ? "default" : "outline"}
              aria-pressed={segment === key}
              onClick={() => {
                setSegment(key);
                setPage(0);
              }}
            >
              {label} ({insight.opportunities[key].length})
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {segment === "firstTime"
            ? t(
                "One confirmed order in the last 60 days. Review the experience before suggesting another purchase.",
                "طلب مؤكد واحد خلال آخر 60 يومًا. راجع تجربة العميل قبل اقتراح شراء آخر.",
              )
            : t(
                "No confirmed order for more than 60 days. Review customer history before reaching out.",
                "لم يسجل طلب مؤكد منذ أكثر من 60 يومًا. راجع سجل العميل قبل التواصل.",
              )}
        </p>
        <p className="text-xs text-muted-foreground">
          {eligible} / {ids.length}{" "}
          {t(
            "meet existing marketing eligibility rules. No messages are sent.",
            "يستوفون شروط التسويق الحالية. لا يتم إرسال أي رسائل.",
          )}
        </p>
        {ids.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("No customers in this group.", "لا يوجد عملاء في هذه المجموعة.")}
          </p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {ids.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE).map((id) => {
              const customer = contacts.get(id);
              const history = stats.get(id);
              if (!customer || !history) return null;
              const allowed = isMarketingEligible(customer, history.totalOrders).eligible;
              return (
                <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Button
                    variant="link"
                    size="touch"
                    type="button"
                    onClick={() => onOpen(id)}
                    className="block h-auto min-w-0 whitespace-normal px-0 text-start text-foreground underline-offset-2"
                  >
                    {customer.name}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {countOf(history.totalOrders, "order", isAr ? "ar" : "en")} ·{" "}
                    {allowed
                      ? t("Marketing eligible", "مؤهل للتسويق")
                      : t("Not marketing eligible", "غير مؤهل للتسويق")}
                  </span>
                </li>
              );
            })}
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
      </div>
    </details>
  );
}
