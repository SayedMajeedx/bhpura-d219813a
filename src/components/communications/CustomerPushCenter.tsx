import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { AlertTriangle, BellRing, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import {
  campaignTargetUrl,
  campaignTitleExample,
  createPushCampaign,
  invalidatePush,
  pushQueries,
} from "@/lib/data/push";
import { useBrand } from "@/lib/brand-context";
import { customersQueries } from "@/lib/data/customers";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { arNoun, countOf } from "@/lib/arabic-count";

type PushEvent = {
  id: string;
  title: string;
  body: string;
  status: string;
  customer_id: string | null;
  recipient_count: number;
  accepted_count: number;
  failed_count: number;
  created_at: string;
};

/** The campaign list with `status` read as the page's own type. */
const asPushEvents = (rows: unknown[]) => rows as PushEvent[];

export function CustomerPushCenter({ brandId, isAr }: { brandId: string; isAr: boolean }) {
  const qc = useQueryClient();
  const brand = useBrand();
  const [target, setTarget] = useState("all");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const customers = useQuery(customersQueries.directory(brandId, 1000));
  const devices = useQuery(pushQueries.devices(brandId));
  const history = useQuery({ ...pushQueries.campaigns(brandId), select: asPushEvents });
  const installedCustomers = useMemo(
    () => new Set((devices.data ?? []).map((d) => d.customer_id)),
    [devices.data],
  );
  const hasRecipients =
    target === "all" ? installedCustomers.size > 0 : installedCustomers.has(target);

  const send = async () => {
    if (!hasRecipients) {
      return toast.error(
        isAr
          ? "لا يمكن الإرسال لعدم وجود عملاء لديهم التطبيق والإشعارات مفعلة"
          : "Cannot send notification because there are no active app subscribers",
      );
    }
    if (!title.trim() || !body.trim())
      return toast.error(isAr ? "أدخل عنوان ورسالة الإشعار" : "Enter a title and message");
    if (target !== "all" && !installedCustomers.has(target))
      return toast.error(
        isAr
          ? "هذا العميل لم يسجل جهازاً في التطبيق"
          : "This customer has no registered app device",
      );
    setSending(true);
    const error = await createPushCampaign({
      brandId,
      title: title.trim(),
      body: body.trim(),
      customerId: target === "all" ? null : target,
      targetUrl: campaignTargetUrl(brand),
    }).then(
      () => null,
      (reason: unknown) => reason,
    );
    setSending(false);
    if (error)
      return toast.error(
        isAr
          ? "تعذر جدولة الإشعار، يرجى المحاولة مرة أخرى."
          : "Failed to queue push notification. Please try again.",
      );
    setTitle("");
    setBody("");
    setTarget("all");
    toast.success(isAr ? "تمت جدولة الإشعار للإرسال" : "Push notification queued");
    void invalidatePush(qc, brandId);
  };
  return (
    <div className="grid gap-3.5 xl:grid-cols-[minmax(0,1fr)_minmax(360px,.75fr)]">
      <Card className="p-4 sm:p-6">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <h2 className="font-bold">
              {isAr ? "إرسال إشعار للعملاء" : "Send customer notification"}
            </h2>
            <p className="text-xs text-muted-foreground">
              {isAr
                ? `${arNoun(installedCustomers.size, "customer")} لديهم التطبيق والإشعارات مفعلة`
                : `${countOf(installedCustomers.size, "customer", "en")} ${installedCustomers.size === 1 ? "has" : "have"} active app notifications`}
            </p>
          </div>
        </div>
        <div className="mt-5 space-y-4">
          {installedCustomers.size === 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  {isAr
                    ? "لا يوجد عملاء مفعلون للإشعارات حتى الآن"
                    : "No active push subscribers currently registered"}
                </p>
                <p className="opacity-90 leading-relaxed">
                  {isAr
                    ? "تم تعطيل زر الإرسال تلقائياً لتفادي الحملات الوهمية حتى يقوم العملاء بتثبيت تطبيق المتجر وتفعيل الإشعارات."
                    : "Sending is temporarily disabled to prevent zero-recipient broadcasts until customers install the app and enable notifications."}
                </p>
              </div>
            </div>
          )}
          <div className="space-y-2">
            <Label>{isAr ? "المستلم" : "Recipient"}</Label>
            <Select value={target} onValueChange={setTarget}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {isAr ? "كل العملاء المشتركين في العروض" : "All marketing subscribers"}
                </SelectItem>
                {(customers.data ?? [])
                  .filter((c) => installedCustomers.has(c.id))
                  .map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name || c.phone || c.email || c.id}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>{isAr ? "عنوان الإشعار" : "Notification title"}</Label>
            <Input
              value={title}
              maxLength={100}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={campaignTitleExample(brand, isAr ? "ar" : "en")}
            />
            <p className="text-end text-xs text-muted-foreground">{title.length}/100</p>
          </div>
          <div className="space-y-2">
            <Label>{isAr ? "الرسالة" : "Message"}</Label>
            <textarea
              className="flex min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={body}
              maxLength={500}
              onChange={(e) => setBody(e.target.value)}
              placeholder={isAr ? "اكتب رسالة قصيرة وواضحة..." : "Write a short, clear message..."}
            />
            <p className="text-end text-xs text-muted-foreground">{body.length}/500</p>
          </div>
          <Button
            onClick={send}
            disabled={sending || !hasRecipients || !title.trim() || !body.trim()}
            className="w-full gap-2"
          >
            <Send className="h-4 w-4" />
            {sending
              ? isAr
                ? "جاري الجدولة..."
                : "Queueing..."
              : isAr
                ? "إرسال الإشعار"
                : "Send notification"}
          </Button>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "الإرسال الجماعي يصل فقط لمن فعّل «العروض والأخبار». تحديثات الطلبات تُرسل تلقائياً ولا تعتمد على هذا الخيار."
              : "Broadcasts reach only customers who enabled marketing. Order updates are automatic and independent."}
          </p>
        </div>
      </Card>
      <Card className="p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">{isAr ? "آخر الإرسالات" : "Recent sends"}</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => history.refetch()}
            aria-label={isAr ? "تحديث السجل" : "Refresh history"}
            title={isAr ? "تحديث السجل" : "Refresh history"}
          >
            <RefreshCw className={`h-4 w-4 ${history.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
        <div className="mt-4 space-y-2">
          {!history.data?.length ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              {isAr ? "لا توجد إشعارات مرسلة بعد" : "No notifications sent yet"}
            </p>
          ) : (
            history.data.map((row) => (
              <div key={row.id} className="rounded-xl border p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-sm">{row.title}</p>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{row.status}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{row.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {new Date(row.created_at).toLocaleString(isAr ? "ar-BH-u-nu-latn" : "en-GB")} ·{" "}
                  {isAr ? "وصل" : "accepted"} {row.accepted_count}/{row.recipient_count}
                </p>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
