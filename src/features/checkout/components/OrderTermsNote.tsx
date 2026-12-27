import { Link } from "@tanstack/react-router";
import type { Storefront } from "@/features/checkout/types";

/** Placing the order agrees to the terms: stated beside the action, not a pre-ticked box. */
export function OrderTermsNote({
  slug,
  termsPage,
  t,
}: {
  slug: string;
  termsPage: string | null;
  t: Storefront["t"];
}) {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      {t("بتأكيد طلبك فإنك توافق على", "By placing your order you agree to the")}{" "}
      {termsPage ? (
        <Link
          to="/$slug/$category"
          params={{ slug, category: termsPage }}
          className="font-semibold text-foreground underline underline-offset-2"
        >
          {t("الشروط والأحكام", "terms and conditions")}
        </Link>
      ) : (
        t("شروط المتجر وأحكامه", "store's terms and conditions")
      )}{" "}
      {t(
        "وسياسة الخصوصية المعروضة ضمن خيارات الخصوصية.",
        "and the privacy policy in Privacy Preferences.",
      )}
    </p>
  );
}
