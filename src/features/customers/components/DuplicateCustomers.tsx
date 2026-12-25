import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogBody, AppDialogHeader } from "@/components/ui/app-dialog";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { countOf } from "@/lib/arabic-count";
import { displayPhone } from "@/lib/invoice-display";
import { invalidateCustomers, mergeCustomers, type CustomerRow } from "@/lib/data/customers";
import { ordersKeys } from "@/lib/data/orders";
import { getFriendlyErrorMessage } from "@/lib/utils";
import {
  duplicatePairs,
  mergeRefusal,
  type DuplicatePair,
} from "@/features/customers/lib/duplicate-customers";

/**
 * The customers held twice under one phone number: a line above the list, and a dialog that makes
 * each pair one. Nothing is merged without the merchant's word, as it cannot be undone.
 */
export function DuplicateCustomers({
  brandId,
  customers,
  ordersOf,
  isAr,
}: {
  brandId: string;
  customers: CustomerRow[];
  ordersOf: (id: string) => number;
  isAr: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [merging, setMerging] = useState<string | null>(null);
  const pairs = useMemo(() => duplicatePairs(customers, ordersOf), [customers, ordersOf]);
  if (pairs.length === 0 && !open) return null;

  const merge = async ({ keep, remove }: DuplicatePair<CustomerRow>) => {
    const agreed = await confirmDialog({
      title: isAr ? "دمج السجلين؟" : "Merge the two records?",
      description: isAr
        ? "تنتقل الطلبات والعناوين والنقاط والمقاسات إلى سجل واحد، ويُحذف الآخر. لا يمكن التراجع عن الدمج."
        : "Orders, addresses, points and measurements move to one record and the other is deleted. This cannot be undone.",
      facts: [
        { label: isAr ? "يبقى" : "Kept", value: <bdi>{keep.name}</bdi> },
        { label: isAr ? "يُدمج فيه" : "Merged into it", value: <bdi>{remove.name}</bdi> },
      ],
      confirmLabel: isAr ? "دمج" : "Merge",
      destructive: true,
    });
    if (!agreed) return;
    setMerging(remove.id);
    try {
      await mergeCustomers(keep.id, remove.id);
      toast.success(isAr ? "صار السجلان سجلًا واحدًا" : "The two records are one now");
      void invalidateCustomers(qc, brandId);
      void qc.invalidateQueries({ queryKey: ordersKeys.all(brandId) });
    } catch (error) {
      const message = getFriendlyErrorMessage(error);
      toast.error(mergeRefusal(message, isAr) ?? message);
    } finally {
      setMerging(null);
    }
  };

  const orders = (id: string) =>
    ordersOf(id) === 0
      ? isAr
        ? "بلا طلبات"
        : "no orders"
      : countOf(ordersOf(id), "order", isAr ? "ar" : "en");

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs">
        <span>
          {isAr
            ? `عملاء مسجلون مرتين بنفس رقم الهاتف: ${pairs.length}`
            : `Customers recorded twice with the same phone: ${pairs.length}`}
        </span>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>
          {isAr ? "عرض ودمج" : "Review and merge"}
        </Button>
      </div>
      <AppDialog kind="details" open={open} onOpenChange={setOpen} busy={merging !== null}>
        <AppDialogHeader
          title={isAr ? "عملاء مسجلون مرتين" : "Customers recorded twice"}
          description={
            isAr
              ? "نفس رقم الهاتف في سجلين، فتتوزع الطلبات والنقاط بينهما."
              : "One phone number on two records, so the orders and points are split between them."
          }
        />
        <AppDialogBody>
          {pairs.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              {isAr ? "لا يوجد سجلات مكررة." : "No customer is recorded twice."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {pairs.map((pair) => (
                <li
                  key={pair.remove.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <p className="font-medium" dir="ltr">
                      <span className={isAr ? "block text-right" : "block"}>
                        {displayPhone(pair.keep.phone)}
                      </span>
                    </p>
                    {[pair.keep, pair.remove].map((record, index) => (
                      <p key={record.id} className="break-words">
                        <bdi>{record.name}</bdi>{" "}
                        <span className="text-muted-foreground">
                          {orders(record.id)}
                          {index === 0 ? (isAr ? " · يبقى" : " · kept") : ""}
                        </span>
                      </p>
                    ))}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={merging !== null}
                    aria-label={
                      isAr
                        ? `دمج السجلين باسم ${pair.keep.name}`
                        : `Merge the two records of ${pair.keep.name}`
                    }
                    onClick={() => void merge(pair)}
                  >
                    {merging === pair.remove.id
                      ? isAr
                        ? "جاري الدمج..."
                        : "Merging..."
                      : isAr
                        ? "دمج"
                        : "Merge"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </AppDialogBody>
      </AppDialog>
    </>
  );
}
