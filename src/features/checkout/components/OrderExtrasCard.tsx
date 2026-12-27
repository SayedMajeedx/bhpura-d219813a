import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useIsServicesStore } from "@/lib/storefront-context";
import { AccountExistsNote } from "@/features/checkout/components/AccountExistsNote";
import { FieldLink } from "@/features/checkout/components/FieldLink";
import { FieldMark, markProps } from "@/features/checkout/components/FieldMark";
import type { useRegisteredAccountCheck } from "@/features/checkout/hooks/use-registered-account-check";
import type { FieldMarks } from "@/features/checkout/lib/field-problems";
import type { CheckoutForm, SetCheckoutForm, Storefront } from "@/features/checkout/types";

/**
 * What an order can do without, after what it needs: an email, a gift, a note, and keeping the
 * details for next time (on the profile of a signed-in shopper, on a guest's own device).
 */
export function OrderExtrasCard({
  account,
  checkRegisteredAccount,
  form,
  setForm,
  giftFields,
  marks = {},
  signedIn,
  save,
  onSave,
  t,
}: {
  account?: ReturnType<typeof useRegisteredAccountCheck>["account"];
  checkRegisteredAccount: ReturnType<typeof useRegisteredAccountCheck>["checkRegisteredAccount"];
  form: CheckoutForm;
  setForm: SetCheckoutForm;
  /** The gift order's fields (`GiftOrderFields`), by the store's settings. */
  giftFields?: ReactNode;
  /** What "Place order" found wrong. */
  marks?: FieldMarks;
  signedIn: boolean;
  /** Keep the details: on the profile when signed in, on this device for a guest. */
  save: boolean;
  onSave: (save: boolean) => void;
  t: Storefront["t"];
}) {
  const servicesStore = useIsServicesStore();
  return (
    <Card className="space-y-4 p-5">
      <h2 className="font-display text-xl">{t("إضافات اختيارية", "Optional extras")}</h2>
      {/* Not for a services store, where an order is a booking. */}
      {!servicesStore && giftFields}
      <FieldLink
        label={t("إضافة بريد إلكتروني لتأكيد الطلب", "Add an email for the confirmation")}
        startOpen={Boolean(form.email)}
        focusId="checkout-email"
      >
        <div>
          <Label htmlFor="checkout-email">
            {t("البريد الإلكتروني (اختياري)", "Email (optional)")}
          </Label>
          <Input
            id="checkout-email"
            name="email"
            type="email"
            autoComplete="email"
            className="h-11"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            onBlur={(e) => checkRegisteredAccount("email", e.target.value)}
            {...markProps("checkout-email", marks.email)}
          />
          <FieldMark id="checkout-email" message={marks.email} />
          <AccountExistsNote account={account} field="email" value={form.email} t={t} />
        </div>
      </FieldLink>
      <FieldLink
        label={t("إضافة ملاحظة", "Add a note")}
        startOpen={Boolean(form.notes)}
        focusId="checkout-notes"
      >
        <div>
          <Label htmlFor="checkout-notes">{t("ملاحظات", "Notes")}</Label>
          <Textarea
            id="checkout-notes"
            name="notes"
            className="min-h-[90px] rounded-xl shadow-2xs resize-y"
            placeholder={t(
              "أي ملاحظات خاصة بالطلب أو التوصيل...",
              "Any special instructions for order or delivery...",
            )}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
          />
        </div>
      </FieldLink>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-border-strong bg-muted/20 p-3">
        <Checkbox
          className="mt-0.5"
          checked={save}
          onCheckedChange={(checked) => onSave(checked === true)}
        />
        <span className="min-w-0">
          <span className="block text-sm font-medium">
            {signedIn
              ? t("حفظ الاسم ورقم الهاتف في ملفي", "Save name and phone to my profile")
              : t(
                  "حفظ بياناتي على هذا الجهاز للطلب القادم",
                  "Save my details on this device for next time",
                )}
          </span>
          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
            {signedIn
              ? t(
                  "لن تتغير بيانات ملفك ما لم تحدد هذا الخيار. تغيير البريد الإلكتروني يتطلب التحقق من الحساب.",
                  "Your profile stays unchanged unless selected. Email changes require account verification.",
                )
              : t(
                  "يبقى الاسم والهاتف والعنوان على هذا الجهاز فقط، ويمكن مسحها في أي وقت.",
                  "Name, phone and address stay on this device only, and can be cleared any time.",
                )}
          </span>
        </span>
      </label>
    </Card>
  );
}
