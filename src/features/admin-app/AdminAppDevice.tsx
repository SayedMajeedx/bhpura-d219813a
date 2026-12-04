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
    captureInstallPrompt();
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const askForTap = (result: AlertSyncResult) => {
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
    void ensureAdminWorker()
      .then(() => syncAlertDevice())
      .then(askForTap);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "boutq:push-subscription-changed") {
        void syncAlertDevice().then(askForTap);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);
  return null;
}
