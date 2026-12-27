import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useStorefront } from "@/lib/storefront-context";

/** To the store's sign-in page and back here; what is typed is still in the form on return. */
export function CheckoutSignInLink({ children }: { children: ReactNode }) {
  const { brand } = useStorefront();
  const [back, setBack] = useState("");
  useEffect(() => setBack(window.location.pathname), []);
  return (
    <Link
      to="/$slug/auth"
      params={{ slug: brand.slug }}
      search={{ redirect: back }}
      className="font-semibold text-foreground underline underline-offset-4"
    >
      {children}
    </Link>
  );
}
