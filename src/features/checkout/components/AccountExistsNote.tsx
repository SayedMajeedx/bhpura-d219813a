import type { useRegisteredAccountCheck } from "@/features/checkout/hooks/use-registered-account-check";
import type { Storefront } from "@/features/checkout/types";
import { CheckoutSignInLink } from "@/features/checkout/components/CheckoutSignInLink";

/** Under the phone or the email: it has an account here, and signing in is offered, not asked. */
export function AccountExistsNote({
  account,
  field,
  value,
  t,
}: {
  account?: ReturnType<typeof useRegisteredAccountCheck>["account"];
  field: "phone" | "email";
  /** What the field holds now: the note is about what was checked, not what is being typed. */
  value: string;
  t: Storefront["t"];
}) {
  if (!account || account.field !== field || account.value !== value) return null;
  return (
    <p role="status" className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
      {field === "phone"
        ? t("لهذا الرقم حساب في المتجر.", "This number has an account here.")
        : t("لهذا البريد حساب في المتجر.", "This email has an account here.")}{" "}
      <CheckoutSignInLink>
        {t("تسجيل الدخول لملء البيانات", "Sign in to fill in your details")}
      </CheckoutSignInLink>
      {t("، أو المتابعة كزائر.", ", or carry on as a guest.")}
    </p>
  );
}
