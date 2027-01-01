import { Check, Package, Scissors, PackageCheck, Truck, Store } from "lucide-react";
import { atelierJourney } from "../lib/order-track";

type Props = Parameters<typeof atelierJourney>[0];

/** A store-branded journey for made-to-order purchases. The stage comes from the order, not a timer. */
export function AtelierJourney(props: Props) {
  const journey = atelierJourney(props);
  if (!journey) return null;
  const ar = props.lang === "ar";
  const icons = [
    Package,
    Scissors,
    PackageCheck,
    props.fulfillmentMethod === "pickup" ? Store : Truck,
    Check,
  ];
  const CurrentIcon = journey.current === null ? Truck : (icons[journey.current] ?? Package);
  return (
    <section
      dir={ar ? "rtl" : "ltr"}
      aria-label={ar ? "رحلة الطلب المصنوع حسب الطلب" : "Made-to-order journey"}
      className="mt-4 rounded-xl border border-border bg-card p-4 text-start sm:p-5"
    >
      <div className="flex items-start gap-3">
        <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
          <CurrentIcon className="size-6" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs text-muted-foreground">{ar ? "الحالة الحالية" : "Current stage"}</p>
          <h3 className="font-display text-lg leading-snug" aria-live="polite">
            {journey.title}
          </h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{journey.description}</p>
        </div>
      </div>
      <ol
        className="mt-5 grid grid-cols-5 gap-1 sm:gap-2"
        aria-label={ar ? "مراحل الطلب" : "Order stages"}
      >
        {journey.steps.map((label, index) => {
          const current = index === journey.current;
          const Icon = icons[index]!;
          return (
            <li
              key={index}
              aria-current={current ? "step" : undefined}
              className="min-w-0 text-center"
            >
              <div
                aria-hidden
                className={`h-1 rounded-full ${journey.current !== null && index <= journey.current ? "bg-primary" : "bg-muted"}`}
              />
              <div
                className={`mx-auto mt-2 grid size-8 place-items-center rounded-full ${current ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
              >
                <Icon className="size-4" aria-hidden />
              </div>
              <p
                className={`mt-2 break-words text-xs leading-snug ${current ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                {label}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
