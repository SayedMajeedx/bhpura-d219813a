import { useEffect, useRef, useState } from "react";
import { getCurrentSession } from "@/lib/auth/session";
import {
  detailsToRemember,
  forgetRemembered,
  isBlankForm,
  readRemembered,
  withRemembered,
  writeRemembered,
} from "@/features/checkout/lib/remembered-details";
import type { CheckoutForm, SetCheckoutForm } from "@/features/checkout/types";

const CLEARED = {
  name: "",
  phone: "",
  email: "",
  region: "",
  block: "",
  road: "",
  house: "",
  flat: "",
};

/**
 * "Save my details on this device": while it is ticked a guest's details are kept here and fill
 * the form next time; unticked, they are gone at once. A signed-in shopper has their account.
 */
export function useRememberedDetails({
  slug,
  form,
  setForm,
  country,
  signedIn,
  enabled,
}: {
  slug: string;
  form: CheckoutForm;
  setForm: SetCheckoutForm;
  /** The country the order goes to. */
  country: string;
  signedIn: boolean;
  /** Off for a booking (its details come with it) and until the page is ready. */
  enabled: boolean;
}) {
  const [remember, setRemember] = useState(false);
  const [filled, setFilled] = useState(false);
  const read = useRef(false);
  const latest = useRef(form);
  latest.current = form;
  const latestCountry = useRef(country);
  latestCountry.current = country;
  const allowed = useRef(false);

  useEffect(() => {
    if (!enabled || signedIn || read.current) return;
    read.current = true;
    const details = readRemembered(slug, Date.now());
    if (!details) return;
    allowed.current = true;
    setRemember(true);
    // The session is read a moment after the page: never fill a member's form from the device.
    void getCurrentSession()
      .then((session) => {
        if (!allowed.current || session || !isBlankForm(latest.current)) return;
        setForm((current) => withRemembered(current, details, latestCountry.current));
        setFilled(true);
      })
      .catch(() => {
        /* Never prefill when authentication could not be checked. */
      });
  }, [enabled, slug, signedIn, setForm]);

  useEffect(() => {
    if (!enabled || !remember || signedIn || isBlankForm(form)) return;
    const now = Date.now();
    writeRemembered(slug, detailsToRemember(form, country, readRemembered(slug, now)), now);
  }, [enabled, remember, signedIn, form, country, slug]);

  const chooseRemember = (next: boolean) => {
    allowed.current = next;
    setRemember(next);
    if (!next) {
      forgetRemembered(slug);
      setFilled(false);
    }
  };

  /** Off this device and out of the form (someone else's order on the same phone). */
  const forget = () => {
    chooseRemember(false);
    setForm((current) => ({ ...current, ...CLEARED }));
  };

  return { remember, chooseRemember, filled: filled && !signedIn, forget };
}
