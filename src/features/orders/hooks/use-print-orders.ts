import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useOrderNumberFormat } from "@/hooks/use-order-number";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { logActivity } from "@/lib/activity-log";
import { useBrand } from "@/lib/brand-context";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { catalogQueries } from "@/lib/data/catalog";
import { fetchOrderDetail, type OrderDetail } from "@/lib/data/orders";
import { profilesQueries } from "@/lib/data/profiles";
import { deliveryNotesHtml } from "@/lib/thermal-print";
import {
  deliveryNoteArgs,
  hasDeliveryNote,
  type NoteOrder,
} from "@/features/orders/lib/delivery-note";
import { jobSheetsHtml, type JobSheetProduct } from "@/features/orders/lib/job-sheet";
import { orderJobSheet } from "@/features/orders/lib/order-job-sheet";

/** At most this many orders in one print: each is read whole, with its lines. */
export const PRINT_TOGETHER_MAX = 50;
/** Read a few at a time, so a long selection does not ask for everything at once. */
const AT_ONCE = 5;

async function readOrders(brandId: string, ids: readonly string[]): Promise<OrderDetail[]> {
  const out: OrderDetail[] = [];
  for (let i = 0; i < ids.length; i += AT_ONCE)
    out.push(
      ...(await Promise.all(
        ids.slice(i, i + AT_ONCE).map((id) => fetchOrderDetail(brandId, id, "office")),
      )),
    );
  return out;
}

/** The lines as the note reads them (the options are stored as JSON). */
const orderedLines = (order: OrderDetail) =>
  order.order_items as unknown as Parameters<typeof deliveryNoteArgs>[1];

/**
 * Prints the chosen orders' delivery notes or job sheets in one window, a page or more each, in
 * the order they are listed. The window opens at the press, before anything is read, so a browser
 * does not block it.
 */
export function usePrintOrders(lang: "ar" | "en") {
  const isAr = lang === "ar";
  const brand = useBrand();
  const qc = useQueryClient();
  const { profile } = useAdminStoreProfile(brand.id);
  const { vocabulary } = useVocabulary();
  const numberFormat = useOrderNumberFormat();
  const store = {
    name: (isAr ? brand.name_ar : brand.name_en) || brand.name_ar || brand.name_en || "",
    logoUrl: brand.logo_url,
    numberFormat,
    brandAddons: profile.addons as any[],
    storeVertical: profile.vertical,
  };

  return async (kind: "delivery_notes" | "job_sheets", ids: readonly string[]) => {
    if (ids.length > PRINT_TOGETHER_MAX) {
      toast.error(
        isAr
          ? `الحد الأقصى للطباعة معاً: ${PRINT_TOGETHER_MAX}.`
          : `At most ${PRINT_TOGETHER_MAX} can be printed together.`,
      );
      return;
    }
    const w = window.open("", "_blank", "width=800,height=900");
    if (!w) {
      toast.error(isAr ? "المتصفح منع فتح نافذة الطباعة" : "The browser blocked the print window");
      return;
    }
    try {
      const orders = await readOrders(brand.id, ids);
      let html: string;
      let printed: string[];
      if (kind === "delivery_notes") {
        const couriers = await qc.fetchQuery(profilesQueries.couriers(brand.id));
        const noted = orders.filter(hasDeliveryNote);
        printed = noted.map((o) => o.id);
        html = deliveryNotesHtml(
          noted.map((o) =>
            deliveryNoteArgs(
              o as unknown as NoteOrder,
              orderedLines(o),
              { ...store, couriers },
              lang,
            ),
          ),
        );
      } else {
        const products = (await qc.fetchQuery(
          catalogQueries.productsWithArchived(brand.id),
        )) as unknown as JobSheetProduct[];
        const sheets = orders.flatMap((order) => {
          const sheet = orderJobSheet({
            order,
            products,
            lang,
            brand: store.name,
            workshop: vocabulary.workshop?.[lang] || (isAr ? "الورشة" : "Workshop"),
            numberFormat,
            brandAddons: store.brandAddons,
            storeVertical: store.storeVertical,
          });
          return sheet ? [{ id: order.id, sheet }] : [];
        });
        printed = sheets.map((s) => s.id);
        html = jobSheetsHtml(sheets.map((s) => s.sheet));
      }
      if (printed.length === 0) {
        w.close();
        toast.error(
          kind === "job_sheets"
            ? isAr
              ? "لا قطع للورشة في الطلبات المحددة"
              : "The chosen orders have no pieces for the workshop"
            : isAr
              ? "لا إذن تسليم للطلبات المحددة"
              : "The chosen orders have no delivery note",
        );
        return;
      }
      w.document.open();
      w.document.write(html);
      w.document.close();
      if (kind === "job_sheets")
        for (const order_id of printed)
          void logActivity({
            action: "job_sheet_printed",
            order_id,
            en: "Printed the job sheet with other orders",
            ar: "طبع أمر التشغيل مع طلبات أخرى",
          });
    } catch (error) {
      w.close();
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr ? "تعذّرت قراءة الطلبات، حاول مرة أخرى." : "Could not read the orders. Try again.",
        ),
      );
    }
  };
}
