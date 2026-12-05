import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Clock, MessageCircle, Ruler } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { logActivity } from "@/lib/activity-log";
import { activityLogsQueries, invalidateActivityLogs } from "@/lib/data/activity-logs";
import { formatDate } from "@/lib/format";
import { getOrderCustomerName, getOrderCustomerPhone } from "@/lib/order-customer-snapshot";
import { orderLineName } from "@/lib/order-line-name";
import { orderReleased } from "@/lib/order-released";
import { useOrderNumberFormat } from "@/hooks/use-order-number";
import { useProfileOptional } from "@/lib/profile-context";
import { whatsappChatUrl } from "@/lib/whatsapp-phone";
import type { JobSheetLine, JobSheetProduct } from "../lib/job-sheet";
import {
  MEASUREMENTS_CONFIRMED,
  MEASUREMENTS_SENT,
  beforeWorkshop,
  confirmationState,
  measurementConfirmMessage,
  piecePrints,
  piecesToConfirm,
  type ConfirmState,
} from "../lib/measurement-confirm";

type Lang = "ar" | "en";
type Item = JobSheetLine & { id?: string | null };
export type ConfirmOrder = {
  id: string;
  invoice_number?: number | null;
  status?: string | null;
  payment_status?: string | null;
  fulfillment_status?: string | null;
  language?: string | null;
  customer_name_snapshot?: string | null;
  customer_phone_snapshot?: string | null;
  customers?: { name?: string | null; phone?: string | null } | null;
};

const STATE_WORDS: Record<ConfirmState, { ar: string; en: string }> = {
  not_asked: {
    ar: "لم يؤكد العميل المقاسات بعد. أرسلها له ليراجعها قبل الورشة.",
    en: "The customer has not confirmed the measurements. Send them to check before the workshop.",
  },
  waiting: {
    ar: "أُرسلت للعميل في {at}: بانتظار رده.",
    en: "Sent to the customer on {at}: waiting for their reply.",
  },
  confirmed: {
    ar: "أكّد العميل المقاسات في {at}.",
    en: "The customer confirmed the measurements on {at}.",
  },
  changed: {
    ar: "تغيّرت المقاسات بعد أن رآها العميل: أرسلها له من جديد.",
    en: "The measurements changed after the customer saw them: send them again.",
  },
};

/**
 * The customer's confirmation of a made-to-measure piece's measurements, before the workshop
 * (`measurement-confirm.ts`): where it stands, the WhatsApp message a person sends, and the yes
 * recorded. Shown to order staff while a piece made to measure has not gone to the workshop.
 */
export function MeasurementConfirmCard({
  brandId,
  order,
  items,
  products,
  unsaved = false,
  storeName,
  lang,
}: {
  brandId: string;
  order: ConfirmOrder;
  items: readonly Item[];
  products: readonly JobSheetProduct[];
  unsaved?: boolean;
  storeName: string;
  lang: Lang;
}) {
  const isAr = lang === "ar";
  const qc = useQueryClient();
  const profile = useProfileOptional();
  const numberFormat = useOrderNumberFormat(brandId);
  const canAct = Boolean(profile?.isAdmin || profile?.hasPermission("manage_orders"));
  const pieces = piecesToConfirm(items);
  const shown =
    canAct &&
    pieces.length > 0 &&
    beforeWorkshop(order.fulfillment_status) &&
    !orderReleased(order.status, order.payment_status);
  const logsQ = useQuery({
    ...activityLogsQueries.forOrder(brandId, order.id),
    enabled: shown,
  });
  if (!shown) return null;

  const { state, at } = confirmationState(logsQ.data ?? [], items);
  const when = at ? formatDate(at, isAr ? "ar-BH-u-nu-latn" : "en-GB") : "";
  const customerLang: Lang =
    order.language === "ar" || order.language === "en" ? order.language : lang;
  const productOf = (it: Item) => products.find((p) => p.id === it.product_id) ?? null;

  const record = async (action: string, en: string, ar: string) => {
    await logActivity({
      brand_id: brandId,
      order_id: order.id,
      action,
      en,
      ar,
      metadata: { pieces: piecePrints(items) },
    });
    await invalidateActivityLogs(qc);
  };

  const send = async () => {
    const text = measurementConfirmMessage({
      lang: customerLang,
      storeName,
      customerName: getOrderCustomerName(order) || null,
      invoiceNumber: order.invoice_number ?? order.id.slice(0, 8),
      numberFormat,
      pieces: pieces.map((line) => ({
        name: orderLineName({ ...line, product: productOf(line) }, customerLang) || "—",
        line,
      })),
    });
    const chat = whatsappChatUrl(getOrderCustomerPhone(order));
    if (chat) {
      window.open(`${chat}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    } else {
      try {
        await navigator.clipboard?.writeText(text);
        toast.success(
          isAr
            ? "نُسخت الرسالة: ليس للعميل رقم واتساب."
            : "Message copied: the customer has no WhatsApp number.",
        );
      } catch {
        toast.error(isAr ? "تعذّر نسخ الرسالة." : "Could not copy the message.");
        return;
      }
    }
    await record(
      MEASUREMENTS_SENT,
      "Sent the measurements to the customer to confirm",
      "أرسل المقاسات للعميل ليؤكدها",
    );
  };

  const recordYes = async () => {
    await record(
      MEASUREMENTS_CONFIRMED,
      "The customer confirmed the measurements",
      "أكّد العميل المقاسات",
    );
    toast.success(isAr ? "سُجّل تأكيد العميل" : "Customer's confirmation recorded");
  };

  const Icon = state === "confirmed" ? CheckCircle2 : state === "waiting" ? Clock : AlertTriangle;
  const tone =
    state === "confirmed"
      ? "bg-success/10 text-success"
      : state === "waiting"
        ? "bg-muted text-foreground"
        : "bg-warning/10 text-foreground";

  return (
    <Card className="no-print p-3 sm:p-4">
      <h3 className="mb-2 flex items-center gap-2 font-bold">
        <Ruler className="h-4 w-4 text-primary" aria-hidden="true" />
        {isAr ? "تأكيد العميل للمقاسات" : "Customer's confirmation"}
      </h3>
      <p className={`flex items-start gap-1.5 rounded-lg px-2.5 py-2 text-xs ${tone}`}>
        <Icon
          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${state === "confirmed" ? "" : state === "waiting" ? "text-muted-foreground" : "text-warning"}`}
          aria-hidden="true"
        />
        <span>{STATE_WORDS[state][lang].replace("{at}", when)}</span>
      </p>
      {unsaved ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {isAr ? "احفظ تعديلات الطلب أولاً." : "Save the order's changes first."}
        </p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={state === "confirmed" ? "outline" : "default"}
            disabled={logsQ.isLoading}
            onClick={() => void send()}
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            {state === "not_asked"
              ? isAr
                ? "أرسل المقاسات للعميل"
                : "Send to the customer"
              : isAr
                ? "أرسلها من جديد"
                : "Send again"}
          </Button>
          {state !== "confirmed" && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={logsQ.isLoading}
              onClick={() => void recordYes()}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {isAr ? "أكّد العميل" : "Customer confirmed"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
