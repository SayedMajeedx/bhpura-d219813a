import { useEffect } from "react";
import { useMatches } from "@tanstack/react-router";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { documentLanguage } from "@/lib/seo/canonical";

/**
 * Shown in place of a whole store, in the page's language: the store does not exist, or (`error`)
 * one of its pages failed to load. A failure is the browser console's to describe, never the
 * shopper's to read, and never says that the store does not exist.
 */
export function StorefrontError({ error }: { error?: unknown }) {
  const isAr = documentLanguage(useMatches()).lang === "ar";
  useEffect(() => {
    if (error) console.error("STOREFRONT_ERROR:", error);
  }, [error]);

  return (
    <div className="min-h-screen grid place-items-center p-8">
      <Card className="p-8 text-center max-w-md">
        <div className="mx-auto mb-4 h-10 w-10 rounded-full bg-muted grid place-items-center">
          <X className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-display mb-2">
          {error
            ? isAr
              ? "تعذّر فتح الصفحة"
              : "This page could not be opened"
            : isAr
              ? "المتجر غير متاح"
              : "Store not available"}
        </h1>
        <p className="text-muted-foreground">
          {error
            ? isAr
              ? "تحقق من الاتصال وحاول مرة أخرى بعد قليل."
              : "Check your connection and try again in a moment."
            : isAr
              ? "لا يوجد متجر على هذا العنوان. تحقق من الرابط."
              : "There is no store at this address. Check the link."}
        </p>
        {Boolean(error) && (
          <Button type="button" className="mt-5 min-h-11" onClick={() => window.location.reload()}>
            {isAr ? "حاول مرة أخرى" : "Try again"}
          </Button>
        )}
      </Card>
    </div>
  );
}
