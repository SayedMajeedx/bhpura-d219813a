import { useRef, useState } from "react";
import { countOf } from "@/lib/arabic-count";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAdminStoreProfile } from "@/hooks/use-store-profile";
import { useVocabulary } from "@/hooks/use-vocabulary";
import { logActivityBatch } from "@/lib/activity-log";
import { useBrand } from "@/lib/brand-context";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { catalogQueries } from "@/lib/data/catalog";
import { fetchOrderDetail } from "@/lib/data/orders";
import { profilesQueries } from "@/lib/data/profiles";
import { businessSettingsQueries } from "@/lib/data/business-settings";
import { deliveryNotesHtml, thermalReceiptsHtml } from "@/lib/thermal-print";
import { useT } from "@/lib/i18n";
import { savedReceiptTotals, thermalReceiptArgs } from "@/features/orders/lib/thermal-receipt";
import { orderItemFromRow } from "@/features/orders/lib/order-editor";
import { deliveryNoteArgs, type NoteOrder } from "@/features/orders/lib/delivery-note";
import { jobSheetsHtml, type JobSheetProduct } from "@/features/orders/lib/job-sheet";
import { orderJobSheet } from "@/features/orders/lib/order-job-sheet";
import {
  batchPrintPlan,
  PRINT_TOGETHER_MAX,
  readPrintSelection,
  type PrintEntry,
  type PrintKind,
  type PrintSelection,
} from "@/features/orders/lib/batch-print";
import type { OrderNumberFormat } from "@/lib/order-number";

export type PreparedPrint = {
  kind: PrintKind;
  brandId: string;
  entries: PrintEntry[];
  html: string;
  numberFormat: OrderNumberFormat | null;
};

/** Review fresh eligible documents and every skipped order before opening the print window. */
export function usePrintOrders(lang: "ar" | "en") {
  const isAr = lang === "ar";
  const t = useT();
  const brand = useBrand();
  const qc = useQueryClient();
  const { profile } = useAdminStoreProfile(brand.id);
  const { vocabulary } = useVocabulary();
  const [busy, setBusy] = useState(false);
  const [prepared, setPrepared] = useState<PreparedPrint | null>(null);
  const running = useRef(false);

  const prepare = async (kind: PrintKind, selection: readonly PrintSelection[]) => {
    if (running.current || selection.length === 0) return;
    if (selection.length > PRINT_TOGETHER_MAX) {
      toast.error(
        isAr
          ? `الحد الأقصى للطباعة معًا: ${countOf(PRINT_TOGETHER_MAX, "order", lang)}.`
          : `At most ${countOf(PRINT_TOGETHER_MAX, "order", lang)} can be printed together.`,
      );
      return;
    }
    running.current = true;
    setBusy(true);
    setPrepared(null);
    try {
      const [reads, numberFormat] = await Promise.all([
        readPrintSelection(brand.id, selection, (brandId, id) =>
          fetchOrderDetail(brandId, id, "office"),
        ),
        qc.fetchQuery({ ...businessSettingsQueries.detail(brand.id), staleTime: 0 }),
      ]);
      const store = {
        name: (isAr ? brand.name_ar : brand.name_en) || brand.name_ar || brand.name_en || "",
        logoUrl: brand.logo_url,
        numberFormat,
        brandAddons: profile.addons as Parameters<typeof deliveryNoteArgs>[2]["brandAddons"],
        storeVertical: profile.vertical,
      };
      let result: Pick<PreparedPrint, "entries" | "html">;
      if (kind === "delivery_notes") {
        const couriers = await qc.fetchQuery({
          ...profilesQueries.couriers(brand.id),
          staleTime: 0,
        });
        const plan = batchPrintPlan(reads, kind, (order) =>
          deliveryNoteArgs(
            order as unknown as NoteOrder,
            order.order_items as unknown as Parameters<typeof deliveryNoteArgs>[1],
            { ...store, couriers },
            lang,
          ),
        );
        result = { entries: plan.entries, html: deliveryNotesHtml(plan.documents) };
      } else if (kind === "thermal_receipts") {
        const products = await qc.fetchQuery({
          ...catalogQueries.productsWithArchived(brand.id),
          staleTime: 0,
        });
        const plan = batchPrintPlan(reads, kind, (order) => {
          const totals = savedReceiptTotals(order);
          return totals
            ? thermalReceiptArgs({
                order,
                items: order.order_items.map(orderItemFromRow),
                t,
                lang,
                settings: numberFormat,
                products,
                brandAddons: store.brandAddons,
                storeVertical: store.storeVertical,
                totals,
                currency: order.currency,
              })
            : null;
        });
        result = { entries: plan.entries, html: thermalReceiptsHtml(plan.documents) };
      } else {
        const products = (await qc.fetchQuery({
          ...catalogQueries.productsWithArchived(brand.id),
          staleTime: 0,
        })) as unknown as JobSheetProduct[];
        const plan = batchPrintPlan(reads, kind, (order) =>
          orderJobSheet({
            order,
            products,
            lang,
            brand: store.name,
            workshop: vocabulary.workshop?.[lang] || (isAr ? "الورشة" : "Workshop"),
            numberFormat,
            brandAddons: store.brandAddons,
            storeVertical: store.storeVertical,
          }),
        );
        result = { entries: plan.entries, html: jobSheetsHtml(plan.documents) };
      }
      setPrepared({ ...result, kind, brandId: brand.id, numberFormat });
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr
            ? "تعذر تجهيز المستندات. حاول مرة أخرى."
            : "Could not prepare the documents. Try again.",
        ),
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const print = () => {
    if (!prepared || prepared.brandId !== brand.id) return;
    const included = prepared.entries.filter((entry) => !entry.skip);
    if (!included.length) return;
    const w = window.open(
      "",
      "_blank",
      prepared.kind === "thermal_receipts" ? "width=380,height=720" : "width=800,height=900",
    );
    if (!w) {
      toast.error(isAr ? "المتصفح منع نافذة الطباعة" : "The browser blocked the print window");
      return;
    }
    try {
      w.opener = null;
      w.document.open();
      w.document.write(prepared.html);
      w.document.close();
      setPrepared(null);
      if (prepared.kind === "job_sheets") {
        // Opening the print preview does not prove that the printer produced paper.
        void logActivityBatch(
          included.map(({ id }) => ({
            action: "job_sheet_printed",
            order_id: id,
            brand_id: brand.id,
            en: "Opened the batch job sheet print preview",
            ar: "تم فتح معاينة طباعة ورقة العمل ضمن مجموعة",
            metadata: { print_preview: true },
          })),
        ).catch(() => {
          toast.warning(
            isAr
              ? "تم فتح الطباعة، لكن تعذر تسجيل النشاط."
              : "Print preview opened, but the activity could not be logged.",
          );
        });
      }
    } catch (error) {
      w.close();
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr ? "تعذر فتح الطباعة." : "Could not open print preview.",
        ),
      );
    }
  };

  return {
    prepare,
    busy,
    prepared: prepared?.brandId === brand.id ? prepared : null,
    close: () => setPrepared(null),
    print,
  };
}
