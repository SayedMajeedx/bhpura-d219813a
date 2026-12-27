import { useState } from "react";
import type { Storefront } from "@/features/checkout/types";
import { isRegisteredCustomer } from "@/lib/data/checkout";

/**
 * Whether the phone or email a guest typed already has an account here: said in a line under the
 * field (`AccountExistsNote`), with a way to sign in. It was a dialog over the page, right after
 * the first field, that had to be answered before the name could be typed.
 */
export function useRegisteredAccountCheck({
  brand,
  session,
}: {
  brand: Pick<Storefront["brand"], "id">;
  session: Storefront["session"];
}) {
  const [account, setAccount] = useState<{ field: "email" | "phone"; value: string } | null>(null);

  const checkRegisteredAccount = async (field: "email" | "phone", value: string) => {
    if (!value.trim() || session) return;
    try {
      const exists = await isRegisteredCustomer(brand.id, { [field]: value.trim() });
      setAccount((current) =>
        exists ? { field, value } : current?.field === field ? null : current,
      );
    } catch (e) {
      console.error("Failed to check registered account via RPC", e);
    }
  };

  return { account: session ? null : account, checkRegisteredAccount };
}
