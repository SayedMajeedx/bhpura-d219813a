import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useMatches,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { ADMIN_THEME_COLOR } from "@/lib/theme-color";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { browserOnline } from "@/lib/browser-connectivity";

import appCss from "../styles.css?url";
import { reportAppError } from "../lib/error-reporting";
import { installBrowserErrorReporting } from "@/lib/browser-error-client";
import { Toaster } from "@/components/ui/sonner";
import { TruncationReveal } from "@/components/ui/truncation-reveal";
import { ConfirmDialogHost } from "@/components/ui/confirm-dialog";
import { I18nProvider } from "@/lib/i18n";
import { installNumericInputBehavior } from "@/lib/numeric-input-behavior";
import { ProfileProvider } from "@/lib/profile-context";
import { getEnvVariable } from "@/integrations/supabase/auth-middleware";
import { Button } from "@/components/ui/button";
import { jsonForScript } from "@/lib/seo/json-for-script";
import { rememberNativePushDevice } from "@/lib/native-push";
import { documentLanguage } from "@/lib/seo/canonical";
import { installStaleBuildReload, isStaleBuildError, reloadForNewBuild } from "@/lib/stale-chunk";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-display text-foreground">404</h1>
        <p className="mt-2 text-sm text-muted-foreground">This page couldn't be found.</p>
        <a
          href="/"
          className="mt-6 inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Go home
        </a>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    // A page left open across a release asks for the old build's files: load the new one instead.
    if (isStaleBuildError(error) && reloadForNewBuild()) return;
    reportAppError(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-display text-foreground">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Try again or head back to the dashboard.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="default"
            onClick={() => {
              router.invalidate();
              reset();
            }}
          >
            Try again
          </Button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      // The phone's status bar takes the admin bar's colour; a store's pages set their own.
      { name: "theme-color", content: ADMIN_THEME_COLOR.light },
      { title: "Boutq — Boutique Management" },
      {
        name: "description",
        content:
          "A private portal to manage your boutique inventory, customers, orders, and custom invoices.",
      },
      { property: "og:title", content: "Boutq — Boutique Management" },
      {
        property: "og:description",
        content:
          "A private portal to manage your boutique inventory, customers, orders, and custom invoices.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Boutq — Boutique Management" },
      {
        name: "twitter:description",
        content:
          "A private portal to manage your boutique inventory, customers, orders, and custom invoices.",
      },
      { property: "og:image", content: "https://boutq.store/og-placeholder.png" },
      { name: "twitter:image", content: "https://boutq.store/og-placeholder.png" },
    ],
    links: [
      { rel: "preconnect", href: "https://media.boutq.store", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://media.boutq.store" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const imageKitEndpoint = getEnvVariable("VITE_IMAGEKIT_URL_ENDPOINT") || "";
  // The first HTML says the language and direction the page is really in (a page asked for in
  // English used to arrive marked Arabic and right-to-left until the browser corrected it).
  const { lang, dir } = documentLanguage(useMatches());

  return (
    <html
      lang={lang}
      dir={dir}
      className={lang === "ar" ? "lang-ar" : undefined}
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
        {imageKitEndpoint && (
          <script
            dangerouslySetInnerHTML={{
              __html: `window.__PUBLIC_ENV__ = { VITE_IMAGEKIT_URL_ENDPOINT: ${jsonForScript(imageKitEndpoint)} };`,
            }}
          />
        )}
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // The page's language, as <html lang> says it: the toasts' region is named in it.
  const pageLang = documentLanguage(useMatches()).lang;
  useEffect(() => {
    installNumericInputBehavior();
  }, []);
  useEffect(() => installStaleBuildReload(), []);
  useEffect(() => installBrowserErrorReporting(), []);
  useEffect(() => {
    const id = "browser-offline";
    const update = () => {
      if (browserOnline()) {
        toast.dismiss(id);
        return;
      }
      toast.warning(pageLang === "ar" ? "لا يوجد اتصال بالإنترنت" : "You are offline", {
        id,
        duration: Infinity,
        description:
          pageLang === "ar"
            ? "أعد الاتصال قبل حفظ التغييرات أو إكمال الطلب."
            : "Reconnect before saving changes or placing an order.",
      });
    };
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      toast.dismiss(id);
    };
  }, [pageLang]);
  useEffect(() => {
    const handleNativePush = async (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!detail?.token) return;
      rememberNativePushDevice(detail);
      const { registerMobilePushDevice } = await import("@/lib/data/push");
      await registerMobilePushDevice({
        token: detail.token,
        enabled: detail.enabled !== false,
        platform: detail.platform === "ios" ? "ios" : "android",
        deviceName: navigator.userAgent.slice(0, 180),
        preferences: detail.preferences ?? {},
      });
    };
    window.addEventListener("boutq:native-push", handleNativePush);
    return () => window.removeEventListener("boutq:native-push", handleNativePush);
  }, []);
  useEffect(() => {
    const handleCustomerNativePush = async (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (!detail?.token) return;
      const { registerCustomerPushDevice } = await import("@/lib/data/push");
      // This intentionally succeeds only after the storefront customer has
      // authenticated and has a Pura customer membership. The native shell
      // repeats the event after each navigation, including immediately after login.
      await registerCustomerPushDevice({
        brandSlug: detail.brandSlug || "pura",
        token: detail.token,
        enabled: detail.enabled !== false,
        orderUpdates: detail.orders !== false,
        marketing: detail.marketing === true,
        platform: detail.platform === "ios" ? "ios" : "android",
        deviceName: navigator.userAgent.slice(0, 180),
        tokenProvider: detail.tokenProvider || "fcm",
      });
    };
    window.addEventListener("pura:native-push", handleCustomerNativePush);
    window.addEventListener("boutq-store:native-push", handleCustomerNativePush);
    return () => {
      window.removeEventListener("pura:native-push", handleCustomerNativePush);
      window.removeEventListener("boutq-store:native-push", handleCustomerNativePush);
    };
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <ProfileProvider>
          <Outlet />
          <Toaster containerAriaLabel={pageLang === "ar" ? "الإشعارات" : "Notifications"} />
          <TruncationReveal />
          <ConfirmDialogHost />
        </ProfileProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
