import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CARRIERS, type ParcelForm } from "@/features/orders/lib/parcels";

export type ParcelTracking = Pick<ParcelForm, "carrier" | "trackingNumber" | "trackingUrl">;

/** Who carries a parcel and how it is followed: recording one, or putting its tracking right. */
export function ParcelTrackingFields({
  id,
  value,
  onChange,
  isAr,
}: {
  id: string;
  value: ParcelTracking;
  onChange: (patch: Partial<ParcelTracking>) => void;
  isAr: boolean;
}) {
  const known = CARRIERS.some((c) => c.name === value.carrier);
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${id}-carrier`}>{isAr ? "شركة الشحن" : "Carrier"}</Label>
        <div className="flex flex-wrap gap-2">
          {CARRIERS.map((c) => (
            <Button
              key={c.name}
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={value.carrier === c.name}
              className={cn(value.carrier === c.name && "border-primary bg-primary/10")}
              onClick={() => onChange({ carrier: value.carrier === c.name ? "" : c.name })}
            >
              {c.name}
            </Button>
          ))}
        </div>
        <Input
          id={`${id}-carrier`}
          dir="auto"
          maxLength={60}
          value={value.carrier}
          onChange={(e) => onChange({ carrier: e.target.value })}
          placeholder={isAr ? "أو اكتب اسم الشركة" : "Or type its name"}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${id}-number`}>{isAr ? "رقم التتبّع" : "Tracking number"}</Label>
        <Input
          id={`${id}-number`}
          dir="ltr"
          maxLength={80}
          autoComplete="off"
          value={value.trackingNumber}
          onChange={(e) => onChange({ trackingNumber: e.target.value })}
        />
      </div>
      {(!known || value.trackingUrl) && (
        <div className="space-y-2">
          <Label htmlFor={`${id}-url`}>
            {isAr ? "رابط التتبّع (اختياري)" : "Tracking link (optional)"}
          </Label>
          <Input
            id={`${id}-url`}
            dir="ltr"
            inputMode="url"
            maxLength={500}
            autoComplete="off"
            placeholder="https://"
            value={value.trackingUrl}
            onChange={(e) => onChange({ trackingUrl: e.target.value })}
          />
        </div>
      )}
    </>
  );
}
