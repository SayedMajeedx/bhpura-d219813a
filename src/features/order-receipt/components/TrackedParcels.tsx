import { ExternalLink, Package } from "lucide-react";
import { parcelTitle, parcelTrackingUrl, type Parcel } from "@/features/orders/lib/parcels";
import { cn } from "@/lib/utils";

/** An order's parcels as its shopper follows them: the carrier, the number, a way to track it. */
export function TrackedParcels({
  parcels,
  lang,
  className,
}: {
  parcels: ReadonlyArray<Pick<Parcel, "number" | "carrier" | "trackingNumber" | "trackingUrl">>;
  lang: "ar" | "en";
  className?: string;
}) {
  if (parcels.length === 0) return null;
  const ar = lang === "ar";
  return (
    <ul
      aria-label={ar ? "الطرود" : "Parcels"}
      className={cn("divide-y divide-border rounded-2xl border border-border bg-card", className)}
    >
      {parcels.map((parcel) => {
        const url = parcelTrackingUrl(parcel);
        return (
          <li key={parcel.number} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="flex min-w-0 items-center gap-2 text-sm">
              <Package className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="min-w-0 break-words">{parcelTitle(parcel, lang)}</span>
            </span>
            {url && (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-primary"
              >
                {ar ? "تتبّع" : "Track"}
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
