import { useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Switch } from "@/components/ui/switch";
import { useOpenSession } from "@/hooks/use-open-session";
import { advanceOrderAfterParcels, recordOrderParcel } from "@/lib/data/orders";
import { orderLineName, type NamedOrderLine } from "@/lib/order-line-name";
import { getFriendlyErrorMessage } from "@/lib/utils";
import { ParcelTrackingFields } from "@/features/orders/components/ParcelTrackingFields";
import type { Order } from "@/features/orders/types";
import {
  parcelFormProblem,
  beforeParcelDispatch,
  takesTheRest,
  type ParcelForm,
} from "@/features/orders/lib/parcels";

export type ParcelOrderLine = NamedOrderLine & {
  id: string;
  quantity: number;
  gift_line?: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  order: Order;
  /** What has not left yet. */
  left: ReadonlyArray<{ line: ParcelOrderLine; left: number }>;
  lang: "ar" | "en";
  onRecorded: () => void | Promise<unknown>;
};

/** A parcel that left the store: its carrier, its tracking number and what is in it. */
export function ParcelDialog(props: Props) {
  const session = useOpenSession(props.open);
  return <ParcelDialogForm key={session} {...props} />;
}

function ParcelDialogForm({ open, onOpenChange, order, left, lang, onRecorded }: Props) {
  const isAr = lang === "ar";
  const id = useId();
  const start = Object.fromEntries(left.map((l) => [l.line.id, l.left]));
  const [form, setForm] = useState<ParcelForm>({
    carrier: "",
    trackingNumber: "",
    trackingUrl: "",
    picks: start,
  });
  // One request per opening: a second press on a slow line records nothing twice.
  const [requestId] = useState(() => crypto.randomUUID());
  const [moveOn, setMoveOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const problem = parcelFormProblem(form, lang, left);
  const offersMove = beforeParcelDispatch(order) && takesTheRest(form.picks, left);
  const dirty =
    Boolean(form.carrier || form.trackingNumber || form.trackingUrl) ||
    left.some((l) => form.picks[l.line.id] !== l.left);

  const submit = async () => {
    setTried(true);
    if (problem || busy) return;
    setBusy(true);
    try {
      await recordOrderParcel({
        orderId: order.id,
        carrier: form.carrier,
        trackingNumber: form.trackingNumber,
        trackingUrl: form.trackingUrl,
        requestId,
        lines: Object.entries(form.picks)
          .filter(([, quantity]) => quantity > 0)
          .map(([orderItemId, quantity]) => ({ orderItemId, quantity })),
      });
      toast.success(isAr ? "سُجّل الطرد" : "Parcel recorded");
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(error, isAr ? "تعذّر تسجيل الطرد" : "Could not record it"),
      );
      setBusy(false);
      return;
    }
    // The parcel is recorded whatever the stage answers (an unpaid transfer keeps its stage).
    if (offersMove && moveOn) {
      try {
        await advanceOrderAfterParcels(order.id, order.fulfillment_status);
      } catch (error) {
        toast.error(
          getFriendlyErrorMessage(
            error,
            isAr
              ? "سُجّل الطرد ولم تتغير المرحلة"
              : "The parcel is recorded; the stage did not move",
          ),
        );
      }
    }
    // A refresh failure must not invite a second dispatch of a parcel that was saved.
    try {
      await onRecorded();
    } catch (error) {
      toast.error(
        getFriendlyErrorMessage(
          error,
          isAr
            ? "تم تسجيل الشحنة؛ تعذر تحديث البيانات."
            : "Parcel recorded; refresh the order to see it.",
        ),
      );
    } finally {
      setBusy(false);
      onOpenChange(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      kind="form"
      size="md"
      busy={busy}
      dirty={dirty}
      onSubmit={submit}
    >
      <AppDialogHeader
        title={isAr ? "طرد خرج من المتجر" : "A parcel that left the store"}
        description={
          isAr
            ? "يرى العميل رقم التتبّع في صفحة طلبه."
            : "The customer sees the tracking number on their order's page."
        }
      />
      <AppDialogBody>
        <div className="space-y-5">
          <ParcelTrackingFields
            id={id}
            value={form}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            isAr={isAr}
          />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">
              {isAr ? "ما في الطرد" : "What is in it"}
            </legend>
            <ul className="divide-y divide-border rounded-xl border border-border">
              {left.map(({ line, left: max }) => {
                const name = orderLineName(line, lang);
                return (
                  <li key={line.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="min-w-0 break-words text-sm" dir="auto">
                      {name}
                    </span>
                    <QuantityStepper
                      value={form.picks[line.id] ?? 0}
                      max={max}
                      onChange={(value) =>
                        setForm((f) => ({ ...f, picks: { ...f.picks, [line.id]: value } }))
                      }
                      label={isAr ? `كمية ${name}` : `Quantity of ${name}`}
                      lessLabel={isAr ? `أقل من ${name}` : `Fewer ${name}`}
                      moreLabel={isAr ? `أكثر من ${name}` : `More ${name}`}
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>
          {offersMove && (
            <div className="flex items-center justify-between gap-3 text-sm">
              <Label htmlFor={`${id}-move`}>
                {isAr ? "الطلب أصبح في الطريق" : "Mark the order as on its way"}
              </Label>
              <Switch id={`${id}-move`} checked={moveOn} onCheckedChange={setMoveOn} />
            </div>
          )}
        </div>
      </AppDialogBody>
      <AppDialogFooter error={tried && problem ? problem : undefined}>
        <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
          {isAr ? "رجوع" : "Back"}
        </Button>
        <Button type="submit" className="gap-2" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {isAr ? "تسجيل الطرد" : "Record the parcel"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
