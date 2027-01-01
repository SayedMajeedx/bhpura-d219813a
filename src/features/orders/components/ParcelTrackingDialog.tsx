import { useId, useState } from "react";
import { toast } from "sonner";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { correctParcelTracking } from "@/lib/data/orders";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { parcelLinkProblem, parcelTitle, type Parcel } from "@/features/orders/lib/parcels";
import {
  ParcelTrackingFields,
  type ParcelTracking,
} from "@/features/orders/components/ParcelTrackingFields";

/**
 * Puts a recorded parcel's carrier, tracking number or link right, also once it has left: what was
 * in it and the order's stage stay as they were. Mounted for one parcel at a time.
 */
export function ParcelTrackingDialog({
  parcel,
  lang,
  onClose,
  onSaved,
}: {
  parcel: Parcel;
  lang: "ar" | "en";
  onClose: () => void;
  onSaved: () => void | Promise<unknown>;
}) {
  const isAr = lang === "ar";
  const id = useId();
  const start: ParcelTracking = {
    carrier: parcel.carrier ?? "",
    trackingNumber: parcel.trackingNumber ?? "",
    trackingUrl: parcel.trackingUrl ?? "",
  };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const dirty =
    form.carrier !== start.carrier ||
    form.trackingNumber !== start.trackingNumber ||
    form.trackingUrl !== start.trackingUrl;
  const problem = parcelLinkProblem(form.trackingUrl, lang);
  const save = async () => {
    if (busy || problem || !dirty) return;
    setBusy(true);
    try {
      await correctParcelTracking({ parcelId: parcel.id, ...form });
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(error, isAr ? "تعذّر تصحيح التتبّع" : "Could not correct it"),
      );
      setBusy(false);
      return;
    }
    toast.success(isAr ? "صُحّح التتبّع" : "Tracking corrected");
    onClose();
    await onSaved();
  };
  return (
    <AppDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      kind="form"
      size="sm"
      busy={busy}
      dirty={dirty}
      onSubmit={save}
    >
      <AppDialogHeader
        title={isAr ? "تصحيح التتبّع" : "Correct the tracking"}
        description={parcelTitle(parcel, lang)}
      />
      <AppDialogBody>
        <div className="space-y-5">
          <ParcelTrackingFields
            id={id}
            value={form}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            isAr={isAr}
          />
        </div>
      </AppDialogBody>
      <AppDialogFooter error={problem ?? undefined}>
        <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
          {isAr ? "رجوع" : "Back"}
        </Button>
        <Button type="submit" disabled={busy || !dirty || Boolean(problem)}>
          {isAr ? "حفظ" : "Save"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
