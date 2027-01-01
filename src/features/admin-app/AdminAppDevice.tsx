import { useEffect, useRef } from "react";
import { useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ensureAdminWorker,
  syncAlertDevice,
  turnOnOrderAlerts,
  type AlertSyncResult,
} from "@/lib/web-push";
import { captureInstallPrompt } from "@/lib/install-prompt";
import { appBadgeFor, showAppBadge } from "@/lib/app-badge";
import { useNewArrivals } from "@/lib/new-arrivals";
import { useI18n } from "@/lib/i18n";
import { watchDeviceHealth } from "@/lib/watch-device-health";
import { watchAppRelease } from "@/lib/app-release";

/** How often this device's alerts are checked while the admin is open, returns to it included. */
const CHECK_EVERY_MS = 30 * 60_000;

/**
 * The admin as an installed app, on this device (the PWA review of 2026-11-05): its worker is
 * registered for every member (it opens the app without a connection and keeps alerts alive), and
 * the alerts this person turned on here are given again when the browser renews them, at once when
 * the worker says so, else the next time the admin opens; one the push service dropped takes a new
 * subscription. When that needs a tap (an iPhone may allow a new subscription only from one), the
 * admin says so with a button, never leaving the alerts stopped in silence. It keeps the browser's
 * offer to install the app (`InstallAppCard`) and the number on the app's icon (`appBadgeFor`).
 */
export function AdminAppDevice() {
  const arrivals = useNewArrivals();
  const { lang } = useI18n();
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  const onOrders = useRouterState({
    select: (state) => /\/orders(\/|$)/.test(state.location.pathname),
  });
  useEffect(() => showAppBadge(appBadgeFor(arrivals, onOrders)), [arrivals, onOrders]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    return watchAppRelease(() => {
      const isAr = langRef.current === "ar";
      toast.info(isAr ? "يتوفر تحديث جديد لبوتيك" : "A new Boutq update is available", {
        id: "admin-app-update",
        duration: Infinity,
        description: isAr ? "احفظ عملك ثم حدّث الصفحة." : "Save your work, then refresh.",
        action: {
          label: isAr ? "تحديث" : "Refresh",
          onClick: () => window.location.reload(),
        },
      });
    });
  }, []);

  useEffect(() => {
    captureInstallPrompt();
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    let disposed = false;
    // The checks repeat while the admin is open; what they found is said once per opening.
    let said: AlertSyncResult["kind"] | null = null;
    const askForTap = (result: AlertSyncResult) => {
      if (disposed) return;
      if (result.kind === said) return;
      said = result.kind;
      if (result.kind === "permission-blocked") {
        toast.warning(
          langRef.current === "ar"
            ? "الإشعارات غير مسموح بها على هذا الجهاز"
            : "Notifications are not allowed on this device",
          {
            id: "alerts-permission",
            description:
              langRef.current === "ar"
                ? "تحقق من إعدادات الإشعارات في جهازك."
                : "Check your device notification settings.",
          },
        );
        return;
      }
      if (result.kind !== "needs-tap") return;
      const isAr = langRef.current === "ar";
      toast.warning(isAr ? "توقفت تنبيهات الطلبات على هذا الجهاز" : "Order alerts stopped here", {
        id: "alerts-stopped",
        duration: 30_000,
        action: {
          label: isAr ? "تفعيل" : "Turn on",
          onClick: () => {
            void turnOnOrderAlerts(result.brandId)
              .then((on) =>
                on === "on"
                  ? toast.success(isAr ? "التنبيهات تعمل من جديد" : "Alerts are back on")
                  : toast.error(
                      isAr
                        ? "التنبيهات محجوبة في إعدادات الجهاز"
                        : "Notifications are blocked in this device's settings",
                    ),
              )
              .catch(() =>
                toast.error(isAr ? "تعذّر تفعيل التنبيهات" : "Could not turn alerts on"),
              );
          },
        },
      });
    };
    const health = watchDeviceHealth(
      async () => {
        await ensureAdminWorker();
        if (!disposed) askForTap(await syncAlertDevice());
      },
      CHECK_EVERY_MS,
      CHECK_EVERY_MS,
    );
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "boutq:push-subscription-changed") {
        health.wake();
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      disposed = true;
      health.stop();
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);
  return null;
}
