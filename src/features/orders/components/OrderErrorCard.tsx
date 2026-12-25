import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";

/** An order page that could not be drawn, with the way back to the list. */
export function OrderErrorCard({ error, slug }: { error?: unknown; slug: string }) {
  const isAr = useI18n().lang === "ar";
  const message = error instanceof Error ? error.message : "";
  return (
    <div className="mx-auto max-w-lg p-8">
      <Card className="space-y-3 overflow-hidden rounded-2xl border border-border-subtle bg-card p-8 text-center shadow-lg">
        <h2 className="font-display text-xl">{isAr ? "الطلب" : "Order"}</h2>
        <p className="text-muted-foreground">
          {message ||
            (isAr
              ? "تعذّر فتح هذا الطلب، وقد يكون محذوفاً."
              : "This order could not be loaded. It may have been deleted.")}
        </p>
        <Link to="/admin/b/$slug/orders" params={{ slug }} className="text-primary underline">
          {isAr ? "العودة إلى الطلبات" : "Back to orders"}
        </Link>
      </Card>
    </div>
  );
}
