import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { addonDataKeys, saveCustomerFitPassport } from "@/lib/data/addons";
import { getFriendlyErrorMessage } from "@/lib/utils";
import type { FitProfileDefinition, FitUnit } from "@/addons/fit-passport/lib/fit-passport";
import {
  lineMeasurements,
  passportAfterSave,
  type LineField,
} from "@/addons/made-to-order/lib/tailored-piece";

/**
 * Keeps the measurements typed on this piece on the customer's saved record, for their next
 * order, once they agreed (the record says so, `consent_to_store`). A line's measurements were
 * never kept: the next abaya started from nothing, or from what was saved months before.
 */
export function PassportSaveBack({
  brandId,
  customerId,
  fields,
  profileKey,
  profiles,
  saved,
  isAr,
}: {
  brandId: string;
  customerId: string | null | undefined;
  fields: readonly LineField[];
  profileKey: string;
  profiles: FitProfileDefinition[];
  saved: { measurements: unknown; preferred_length_unit: FitUnit } | null | undefined;
  isAr: boolean;
}) {
  const qc = useQueryClient();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const line = lineMeasurements(fields, profileKey);
  if (Object.keys(line.values).length === 0) return null;

  if (!customerId) {
    return (
      <p className="text-xs text-muted-foreground">
        {isAr
          ? "اختر العميل لتُحفظ هذه المقاسات لطلبه القادم."
          : "Choose the customer to keep these measurements for their next order."}
      </p>
    );
  }

  const next = passportAfterSave(saved ?? null, profiles, profileKey, line);
  const before = (saved?.measurements as Record<string, Record<string, unknown>> | undefined)?.[
    profileKey
  ];
  const alreadyKept =
    Boolean(saved) &&
    Object.entries(next.measurements[profileKey] ?? {}).every(
      ([key, value]) => Number(before?.[key]) === Number(value),
    );
  if (alreadyKept) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Check className="h-3.5 w-3.5 text-primary" aria-hidden />
        {isAr ? "مطابقة لمقاسات العميل المحفوظة." : "Matches the customer's saved measurements."}
      </p>
    );
  }

  const save = async () => {
    setSaving(true);
    try {
      await saveCustomerFitPassport({
        brandId,
        customerId,
        measurements: next.measurements,
        unit: next.unit,
      });
      await qc.invalidateQueries({ queryKey: addonDataKeys.fitPassports(brandId) });
      // The customer page's own passport card and its history.
      void qc.invalidateQueries({ queryKey: ["fit-passport", brandId, customerId] });
      void qc.invalidateQueries({ queryKey: ["fit-passport-history", brandId, customerId] });
      toast.success(isAr ? "حُفظت المقاسات للعميل" : "Measurements kept for the customer");
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(error, isAr ? "تعذر حفظ المقاسات" : "Could not keep them"),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-muted/30 p-2.5">
      <label className="flex min-w-0 items-center gap-2 text-xs">
        <Checkbox checked={agreed} onCheckedChange={(v) => setAgreed(v === true)} />
        {isAr
          ? "وافق العميل على حفظ مقاساته لطلباته القادمة"
          : "The customer agreed to keep their measurements"}
      </label>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-8 gap-1.5"
        disabled={!agreed || saving}
        onClick={() => void save()}
      >
        <Save className="h-3.5 w-3.5" aria-hidden />
        {saved
          ? isAr
            ? "حدّث مقاسات العميل"
            : "Update the customer's measurements"
          : isAr
            ? "احفظ للعميل"
            : "Keep for the customer"}
      </Button>
    </div>
  );
}
