import type { CheckoutForm } from "@/features/checkout/types";

/**
 * A guest's details, kept on their own device for their next order at this store, only while they
 * asked for it. Nothing is sent anywhere: a guest once typed eight fields again for every order.
 */
export type RememberedDetails = Pick<CheckoutForm, "name" | "phone" | "email"> & {
  /** The address, with the country it is in: one abroad is not offered as one at home. */
  address:
    | (Pick<CheckoutForm, "region" | "block" | "road" | "house" | "flat"> & {
        country: string;
      })
    | null;
};

/** The longest a store keeps them on a device that does not come back. */
export const REMEMBER_DAYS = 365;

const keyOf = (slug: string) => `checkout-details:${slug}`;
const text = (value: unknown) => (typeof value === "string" ? value.slice(0, 200) : "");

/** Nothing typed yet: only then are the remembered details filled in. */
export function isBlankForm(form: CheckoutForm): boolean {
  return Object.values(form).every((value) => !String(value ?? "").trim());
}

export function detailsToRemember(
  form: CheckoutForm,
  country: string,
  before: RememberedDetails | null,
): RememberedDetails {
  const typed = [form.region, form.block, form.road, form.house].some((value) => value.trim());
  return {
    name: form.name.trim(),
    phone: form.phone.trim(),
    email: form.email.trim(),
    // An order collected from the shop asks no address: the one kept before stays.
    address: typed
      ? {
          country,
          region: form.region,
          block: form.block.trim(),
          road: form.road.trim(),
          house: form.house.trim(),
          flat: form.flat.trim(),
        }
      : (before?.address ?? null),
  };
}

export function readRemembered(slug: string, now: number): RememberedDetails | null {
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(slug)) ?? "null");
    if (!saved || typeof saved !== "object") return null;
    if (!(now - Number(saved.savedAt) < REMEMBER_DAYS * 86_400_000)) {
      forgetRemembered(slug);
      return null;
    }
    const { address } = saved;
    return {
      name: text(saved.name),
      phone: text(saved.phone),
      email: text(saved.email),
      address:
        address && typeof address === "object"
          ? {
              country: text(address.country),
              region: text(address.region),
              block: text(address.block),
              road: text(address.road),
              house: text(address.house),
              flat: text(address.flat),
            }
          : null,
    };
  } catch {
    return null;
  }
}

export function writeRemembered(slug: string, details: RememberedDetails, now: number): void {
  try {
    localStorage.setItem(keyOf(slug), JSON.stringify({ ...details, savedAt: now }));
  } catch {
    // Storage can be off or full: the next order is typed again, as before.
  }
}

export function forgetRemembered(slug: string): void {
  try {
    localStorage.removeItem(keyOf(slug));
  } catch {
    // Nothing was kept where nothing can be written.
  }
}

/** The form with what was remembered; an address only for the country the order goes to. */
export function withRemembered(
  form: CheckoutForm,
  details: RememberedDetails,
  country: string,
): CheckoutForm {
  const { name, phone, email, address } = details;
  if (!address || address.country !== country) return { ...form, name, phone, email };
  const { region, block, road, house, flat } = address;
  return { ...form, name, phone, email, region, block, road, house, flat };
}
