import { PhoneInput } from "@/components/phone-input";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AccountExistsNote } from "@/features/checkout/components/AccountExistsNote";
import { FieldMark, markProps } from "@/features/checkout/components/FieldMark";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import type { Dispatch, SetStateAction } from "react";
import type { FieldMarks } from "@/features/checkout/lib/field-problems";
import type { CheckoutForm, SetCheckoutForm, Storefront } from "@/features/checkout/types";
import type { useCheckoutFulfillment } from "@/features/checkout/hooks/use-checkout-fulfillment";
import type { useRegisteredAccountCheck } from "@/features/checkout/hooks/use-registered-account-check";

/**
 * The two fields an order needs, a phone and a name, and nothing else before how it is delivered:
 * an email, a gift, a note and a box to tick once stood between them and the address
 * (`OrderExtrasCard`).
 */
export function CustomerDetailsCard({
  checkRegisteredAccount,
  home,
  form,
  fulfillment,
  account,
  filledFromDevice = false,
  onClearDetails,
  marks = {},
  setForm,
  setWhatsappOrderUpdates,
  t,
  whatsappOrderUpdates,
  whatsappUpdatesReady,
}: {
  checkRegisteredAccount: ReturnType<typeof useRegisteredAccountCheck>["checkRegisteredAccount"];
  /** The store's own country: its code comes first in the phone field. */
  home: string;
  form: CheckoutForm;
  fulfillment: ReturnType<typeof useCheckoutFulfillment>["fulfillment"];
  /** The phone typed has an account here (`useRegisteredAccountCheck`), and the way to it. */
  account?: ReturnType<typeof useRegisteredAccountCheck>["account"];
  /** The form holds what this device remembered (`useRememberedDetails`). */
  filledFromDevice?: boolean;
  onClearDetails?: () => void;
  /** What "Place order" found missing. */
  marks?: FieldMarks;
  setForm: SetCheckoutForm;
  setWhatsappOrderUpdates: Dispatch<SetStateAction<boolean>>;
  t: Storefront["t"];
  whatsappOrderUpdates: boolean;
  /** The store can send WhatsApp order updates now: only then is the opt-in offered. */
  whatsappUpdatesReady: boolean;
}) {
  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-display text-xl">{t("بيانات العميل", "Customer details")}</h2>
      {filledFromDevice && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          {t("بياناتك المحفوظة على هذا الجهاز.", "Your details saved on this device.")}
          <Button
            type="button"
            variant="link"
            className="h-auto min-h-11 p-0 text-sm font-semibold text-foreground underline underline-offset-4"
            onClick={onClearDetails}
          >
            {t("مسح البيانات", "Clear them")}
          </Button>
        </p>
      )}
      {/* The phone takes the wider side: its country code left eight digits 66px. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        {/* The phone first: it is how the store reaches a shopper, and once typed an unfinished
            order can still be followed up (the cart keeps it as soon as it is typed). */}
        <div>
          <Label htmlFor="checkout-phone">
            {t("رقم الهاتف", "Phone")}
            {fulfillment !== "digital" && (
              <span className="text-destructive font-bold ms-1" aria-hidden="true">
                *
              </span>
            )}
          </Label>
          <PhoneInput
            id="checkout-phone"
            name="phone"
            home={home}
            required={fulfillment !== "digital"}
            check
            mark={marks.phone}
            value={form.phone}
            onChange={(phone) => setForm({ ...form, phone })}
            onBlur={(phone) => checkRegisteredAccount("phone", phone)}
          />
          <AccountExistsNote account={account} field="phone" value={form.phone} t={t} />
        </div>
        <div>
          <Label htmlFor="checkout-name">
            {t("الاسم الكامل", "Full name")}
            <span className="text-destructive font-bold ms-1" aria-hidden="true">
              *
            </span>
          </Label>
          <Input
            id="checkout-name"
            name="name"
            required
            autoComplete="name"
            className="h-11"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            {...markProps("checkout-name", marks.name)}
          />
          <FieldMark id="checkout-name" message={marks.name} />
        </div>
      </div>
      {whatsappUpdatesReady && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
          <Checkbox
            className="mt-0.5"
            checked={whatsappOrderUpdates}
            onCheckedChange={(checked) => setWhatsappOrderUpdates(checked === true)}
          />
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {t(
                "أرسل لي تحديثات هذا الطلب عبر واتساب",
                "Send me updates for this order on WhatsApp",
              )}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
              {t(
                "سنستخدم رقم الهاتف أعلاه لإرسال تحديثات الطلب فقط. يمكنك إيقاف الرسائل في أي وقت.",
                "We will use the phone number above for order updates only. You can opt out at any time.",
              )}
            </span>
          </span>
        </label>
      )}
    </Card>
  );
}
