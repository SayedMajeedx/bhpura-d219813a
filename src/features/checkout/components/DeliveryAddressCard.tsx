import { addressShape, hasAreaList } from "@/lib/home-country";
import type { ComponentProps, ReactNode } from "react";
import { RegionPicker } from "@/components/region-picker";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DestinationChoice } from "@/features/checkout/components/DestinationChoice";
import { FieldMark, markProps } from "@/features/checkout/components/FieldMark";
import type { FieldMarks } from "@/features/checkout/lib/field-problems";
import { getCountryByCode } from "@/lib/shipping";
import { CountryFlag } from "@/components/ui/country-flag";
import type { CheckoutForm, SetCheckoutForm, Storefront } from "@/features/checkout/types";
import type { useCheckoutFulfillment } from "@/features/checkout/hooks/use-checkout-fulfillment";
import type { useCustomerPrefill } from "@/features/checkout/hooks/use-customer-prefill";

/** Number keys for what is a code, not an amount (`holdsAnAmount`), left to the shopper to type. */
const CODE_FIELD = {
  inputMode: "numeric",
  autoComplete: "off",
  "data-no-auto-zero": true,
} as const;

type FieldOptions = {
  required?: boolean;
  /** Across both columns. */
  whole?: boolean;
  /** Drawn in place of a text field (the list of areas). */
  control?: ReactNode;
};

/** Saved addresses, the destination (the store's own country or a shipping zone and country) and the address fields for it. */
export function DeliveryAddressCard({
  currency,
  form,
  handleAddressChange,
  home,
  homeEstimateLines,
  lang,
  savedAddresses,
  selectedAddressId,
  selectedCountryCode,
  selectedDestination,
  selectedZone,
  setForm,
  setSelectedAddressId,
  setSelectedCountryCode,
  setSelectedDestination,
  settings,
  t,
  totalCartQuantity,
  zones,
  appointment = false,
  signedIn = false,
  marks = {},
}: {
  currency: Storefront["currency"];
  form: CheckoutForm;
  handleAddressChange: ReturnType<typeof useCustomerPrefill>["handleAddressChange"];
  /** The store's own country (`homeCountryOf`). */
  home: string;
  homeEstimateLines: ReturnType<typeof useCheckoutFulfillment>["homeEstimateLines"];
  lang: Storefront["lang"];
  savedAddresses: ReturnType<typeof useCustomerPrefill>["savedAddresses"];
  selectedAddressId: ReturnType<typeof useCustomerPrefill>["selectedAddressId"];
  selectedCountryCode: ReturnType<typeof useCheckoutFulfillment>["selectedCountryCode"];
  selectedDestination: ReturnType<typeof useCheckoutFulfillment>["selectedDestination"];
  selectedZone: ReturnType<typeof useCheckoutFulfillment>["selectedZone"];
  setForm: SetCheckoutForm;
  setSelectedAddressId: ReturnType<typeof useCustomerPrefill>["setSelectedAddressId"];
  setSelectedCountryCode: ReturnType<typeof useCheckoutFulfillment>["setSelectedCountryCode"];
  setSelectedDestination: ReturnType<typeof useCheckoutFulfillment>["setSelectedDestination"];
  settings: Storefront["settings"];
  t: Storefront["t"];
  totalCartQuantity: number;
  zones: ReturnType<typeof useCheckoutFulfillment>["zones"];
  /** The order is a booked service: the address is where it happens. */
  appointment?: boolean;
  /** A signed-in shopper names the address to keep it (a guest's is not kept by name). */
  signedIn?: boolean;
  /** What "Place order" found missing. */
  marks?: FieldMarks;
}) {
  const blocks = addressShape(selectedCountryCode) === "block";
  type AddressField = "label" | "region" | "block" | "road" | "house" | "flat";
  const write = (key: AddressField, value: string) => {
    setSelectedAddressId("manual");
    setForm({ ...form, [key]: value });
  };
  const markOf = (key: AddressField) =>
    key === "label" || key === "flat" ? undefined : marks[key];
  const field = (
    id: string,
    key: AddressField,
    label: string,
    input: Omit<ComponentProps<typeof Input>, "id" | "value" | "onChange">,
    { required = false, whole = false, control }: FieldOptions = {},
  ) => (
    <div className={whole ? "col-span-2" : undefined}>
      <Label htmlFor={id}>
        {label}
        {required && " *"}
      </Label>
      {control ?? (
        <Input
          id={id}
          className="h-11"
          value={form[key]}
          onChange={(e) => write(key, e.target.value)}
          {...input}
          {...markProps(id, markOf(key))}
        />
      )}
      <FieldMark id={id} message={markOf(key)} />
    </div>
  );
  return (
    <Card className="p-5 space-y-4">
      <h2 className="font-display text-xl">
        {appointment
          ? t("مكان الموعد", "Where it happens")
          : t("عنوان التوصيل", "Delivery address")}
      </h2>

      {savedAddresses.length > 0 && (
        <div className="mb-4">
          <Label htmlFor="saved-address">
            {t("اختر من العناوين المحفوظة", "Choose from saved addresses")}
          </Label>
          <Select
            name="saved-address"
            value={selectedAddressId}
            onValueChange={(v) => handleAddressChange(v)}
          >
            <SelectTrigger id="saved-address" className="mt-1.5 h-11 w-full">
              <SelectValue placeholder={t("اختر عنواناً", "Select an address")} />
            </SelectTrigger>
            <SelectContent>
              {savedAddresses.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.label || t("عنوان", "Address")} - {a.region}, {t("مجمع", "Block")} {a.block},{" "}
                  {t("طريق", "Road")} {a.road}, {t("منزل", "House")} {a.house}
                </SelectItem>
              ))}
              <SelectItem value="manual">
                {t("إدخال يدوي / عنوان جديد", "Enter manually / New address")}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      {/* An appointment is in the store's own country, and a store with no shipping zones delivers
          there only: no destination to choose (one card that could not be changed, labelled
          with the store's word "Default", once stood here). */}
      {!appointment && zones.length > 0 && (
        <DestinationChoice
          currency={currency}
          home={home}
          homeEstimateLines={homeEstimateLines}
          lang={lang}
          pieces={totalCartQuantity}
          selected={selectedDestination}
          onSelect={setSelectedDestination}
          settings={settings}
          t={t}
          zones={zones}
        />
      )}

      {/* If an international zone is selected and has countries, show country picker */}
      {selectedZone && selectedZone.countries && selectedZone.countries.length > 0 && (
        <div className="p-3 bg-secondary/30 rounded-xl border border-border-subtle mb-2">
          <Label htmlFor="checkout-country" className="font-semibold text-sm mb-1.5 block">
            {t("دولة الشحن والتوصيل", "Destination Country")} *
          </Label>
          <Select
            name="destination-country"
            value={selectedCountryCode}
            onValueChange={(v) => setSelectedCountryCode(v)}
          >
            <SelectTrigger id="checkout-country" className="h-11 bg-background">
              <SelectValue placeholder={t("اختر الدولة", "Select country")} />
            </SelectTrigger>
            <SelectContent>
              {selectedZone.countries.map((cCode) => {
                const cData = getCountryByCode(cCode);
                return (
                  <SelectItem key={cCode} value={cCode}>
                    <div className="flex items-center gap-2">
                      <CountryFlag
                        code={cCode}
                        className="w-4 h-3 rounded-2xs object-cover border border-border-subtle shrink-0"
                      />
                      <span>
                        {lang === "ar" ? cData?.name_ar || cCode : cData?.name_en || cCode}
                      </span>
                    </div>
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
        </div>
      )}

      {/* Two short fields share a row, on a phone too: six in one column were a screen by themselves. */}
      {blocks ? (
        // Area, block, road and house: Bahrain and Kuwait. A block is Bahrain's postal code; the
        // browser once filled its city there, and the whole address in the road.
        <div className="grid grid-cols-2 gap-3">
          {field(
            "checkout-region",
            "region",
            t("المنطقة", "Area"),
            { name: "region", autoComplete: "address-level2" },
            {
              required: true,
              whole: true,
              control: hasAreaList(selectedCountryCode) ? (
                <RegionPicker
                  id="checkout-region"
                  value={form.region}
                  onChange={(value) => write("region", value)}
                  lang={lang === "ar" ? "ar" : "en"}
                  placeholder={t("اختر المنطقة", "Choose the area")}
                  className="h-11"
                  {...markProps("checkout-region", marks.region)}
                />
              ) : undefined,
            },
          )}
          {field(
            "checkout-block",
            "block",
            t("المجمع", "Block"),
            {
              name: "block",
              inputMode: "numeric",
              autoComplete: "postal-code",
              placeholder: t("مثال: 428", "e.g. 428"),
            },
            { required: true },
          )}
          {field(
            "checkout-road",
            "road",
            t("الطريق / الشارع", "Road / Avenue"),
            { name: "road", ...CODE_FIELD, placeholder: t("مثال: 2825", "e.g. 2825") },
            { required: true },
          )}
          {field(
            "checkout-house",
            "house",
            t("منزل / بناية", "House / Bldg"),
            { name: "house", ...CODE_FIELD, placeholder: t("مثال: 12", "e.g. 12") },
            { required: true },
          )}
          {field("checkout-flat", "flat", t("شقة (اختياري)", "Flat (optional)"), {
            name: "flat",
            ...CODE_FIELD,
            placeholder: t("مثال: 4", "e.g. 4"),
          })}
          {signedIn &&
            field(
              "checkout-address-label",
              "label",
              t("لقب العنوان (اختياري)", "Address label (optional)"),
              {
                name: "address-label",
                autoComplete: "off",
                placeholder: t("مثل: المنزل، المكتب", "e.g. Home, Work"),
              },
              { whole: true },
            )}
        </div>
      ) : (
        // City, district and street: everywhere else
        <div className="grid grid-cols-2 gap-3">
          {field(
            "checkout-intl-city",
            "region",
            t("المدينة / الإمارة", "City / State"),
            {
              name: "intl-city",
              autoComplete: "address-level2",
              placeholder: t("مثال: الرياض", "e.g. Riyadh"),
            },
            { required: true },
          )}
          {field(
            "checkout-intl-district",
            "road",
            t("الحي / المنطقة", "District / Area"),
            {
              name: "intl-district",
              autoComplete: "address-level3",
              placeholder: t("مثال: حي النرجس", "e.g. Al Narjis"),
            },
            { required: true },
          )}
          {field(
            "checkout-intl-street",
            "house",
            t("اسم الشارع ورقم المبنى", "Street & Building"),
            {
              name: "intl-street",
              autoComplete: "street-address",
              placeholder: t("مثال: طريق الملك فهد، مبنى 12", "e.g. King Fahd Rd, Bldg 12"),
            },
            { required: true, whole: true },
          )}
          {field(
            "checkout-intl-postal",
            "block",
            t("الرمز البريدي (اختياري)", "Postcode (optional)"),
            {
              name: "intl-postal",
              autoComplete: "postal-code",
              placeholder: t("مثال: 12345", "e.g. 12345"),
            },
          )}
          {field("checkout-intl-flat", "flat", t("الشقة (اختياري)", "Apt (optional)"), {
            name: "intl-flat",
            autoComplete: "address-line2",
            placeholder: t("مثال: شقة 304", "e.g. Apt 304"),
          })}
          {signedIn &&
            field(
              "checkout-intl-label",
              "label",
              t("لقب العنوان (اختياري)", "Address label (optional)"),
              {
                name: "intl-label",
                autoComplete: "off",
                placeholder: t("مثال: المنزل، المكتب", "e.g. Home, Office"),
              },
              { whole: true },
            )}
        </div>
      )}
    </Card>
  );
}
