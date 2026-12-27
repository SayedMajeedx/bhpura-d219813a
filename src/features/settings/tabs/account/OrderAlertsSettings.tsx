import { useCallback, useEffect, useId, useRef, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { useBrand } from "@/lib/brand-context";
import { useBrowserOnline } from "@/lib/browser-connectivity";
import { watchDeviceHealth } from "@/lib/watch-device-health";
import { AlertChoices } from "./AlertChoices";
import {
  alertsAvailability,
  deviceAlertState,
  sendDeviceTest,
  thisDevice,
  turnOffOrderAlerts,
  turnOnOrderAlerts,
} from "@/lib/web-push";
import {
  alertHealth,
  alertTime,
  pushServiceName,
  type AlertDeviceState,
  type AlertHealth,
} from "@/lib/alert-device";

type State =
  "loading" | "needs-install" | "unsupported" | "blocked" | "off" | "on" | "stopped" | "unknown";

/**
 * In the account settings: this device's alerts while the app is closed (Web Push,
 * src/lib/web-push.ts), and which kinds it takes (`AlertChoices`). Per device and per person; the
 * sound is the device's own. It says what the platform knows of the device (the push service
 * dropped it, the last alert did not get through, when the last one went), and its test is a real
 * alert through Apple's or Google's service, so a device that cannot take alerts never reads "On".
 */
export function OrderAlertsSettings() {
  const { lang } = useI18n();
  const isAr = lang === "ar";
  const brand = useBrand();
  const id = useId();
  const [state, setState] = useState<State>("loading");
  const [device, setDevice] = useState<{ endpoint: string; state: AlertDeviceState | null }>();
  const [busy, setBusy] = useState(false);
  const ios = thisDevice().ios;
  const online = useBrowserOnline();
  const generation = useRef(0);
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);

  const refresh = useCallback(async () => {
    const check = ++generation.current;
    const availability = alertsAvailability(thisDevice());
    if (availability !== "supported") return setState(availability);
    if (Notification.permission === "denied") return setState("blocked");
    if (Notification.permission !== "granted") return setState("off");
    if (!navigator.onLine) return setState("unknown");
    try {
      const found = await deviceAlertState();
      if (generation.current !== check) return;
      setDevice(found ?? undefined);
      if (!found) return setState("off");
      setState(alertHealth(found.state).kind === "stopped" ? "stopped" : "on");
    } catch {
      if (generation.current !== check) return;
      setDevice(undefined);
      setState("unknown");
    }
  }, []);

  useEffect(() => {
    if (busy) return;
    const watcher = watchDeviceHealth(refresh);
    // The watcher defers network work while offline; still reflect that state immediately.
    if (!online || document.visibilityState === "hidden") void refresh();
    return () => {
      invalidate();
      watcher.stop();
    };
  }, [refresh, busy, online, invalidate]);

  const turnOn = async () => {
    generation.current++;
    setBusy(true);
    try {
      const result = await turnOnOrderAlerts(brand.id);
      if (result === "blocked") setState("blocked");
      else await refresh();
    } catch {
      toast.error(isAr ? "تعذّر تفعيل التنبيهات على هذا الجهاز" : "Could not turn alerts on here");
    } finally {
      setBusy(false);
    }
  };
  const turnOff = async () => {
    generation.current++;
    setBusy(true);
    try {
      await turnOffOrderAlerts();
      setDevice(undefined);
      setState("off");
    } catch {
      toast.error(isAr ? "تعذّر إيقاف التنبيهات" : "Could not turn alerts off");
    } finally {
      setBusy(false);
    }
  };

  const service = device ? pushServiceName(device.endpoint) : null;
  const test = async () => {
    generation.current++;
    setBusy(true);
    try {
      const answer = await sendDeviceTest(lang === "ar" ? "ar" : "en");
      if (answer.outcome === "sent") {
        toast.success(
          isAr
            ? `تم الإرسال عبر ${service ?? "خدمة الإشعارات"}. تحقق من ظهور الإشعار على هذا الجهاز.`
            : `Sent through ${service ?? "the push service"}. Check this device for the notification.`,
          { description: notShowing(isAr, ios), duration: 10_000 },
        );
      } else if (answer.outcome === "gone" || answer.outcome === "unknown_device") {
        setState("stopped");
        toast.error(
          isAr
            ? "خدمة التنبيهات لم تعد تعرف هذا الجهاز، والتفعيل من جديد يعيدها."
            : "The push service no longer has this device. Turning alerts on again brings them back.",
        );
      } else if (answer.outcome === "not_configured") {
        toast.error(
          isAr
            ? "تنبيهات الأجهزة غير مهيأة على الخادم بعد."
            : "Alerts are not set up on the server yet.",
        );
      } else {
        toast.error(
          isAr
            ? `لم يصل التنبيه: ${answer.reason ?? "لا رد"}`
            : `The alert did not go through: ${answer.reason ?? "no answer"}`,
        );
      }
      await refresh();
    } catch {
      toast.error(isAr ? "تعذّر الوصول إلى مُرسل التنبيهات" : "Could not reach the alert sender");
    } finally {
      setBusy(false);
    }
  };

  const note: Partial<Record<State, string>> = {
    "needs-install": isAr
      ? "على iPhone: من Safari اضغط «مشاركة» ثم «إضافة إلى الشاشة الرئيسية»، وافتح Boutq من الشاشة الرئيسية وفعّل التنبيهات هنا."
      : "On iPhone: in Safari tap Share, then Add to Home Screen; open Boutq from the home screen and turn alerts on here.",
    unsupported: isAr ? "هذا المتصفح لا يدعم التنبيهات." : "This browser cannot show alerts.",
    blocked: isAr
      ? "التنبيهات محجوبة لـ Boutq في إعدادات المتصفح أو الجهاز."
      : "Notifications are blocked for Boutq in this browser's or device's settings.",
    unknown: isAr
      ? "تعذر التحقق من حالة الإشعارات. حاول مرة أخرى عند توفر الاتصال."
      : "Could not verify alert status. Try again when connected.",
    stopped: isAr
      ? "توقفت التنبيهات على هذا الجهاز: خدمة التنبيهات لم تعد تعرفه. التفعيل من جديد يعيدها."
      : "Alerts stopped on this device: its push service no longer has it. Turning them on again brings them back.",
  };

  return (
    <section className="space-y-3 rounded-xl border border-border p-4" aria-labelledby={`${id}-t`}>
      <div className="flex items-start gap-2">
        <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <h3 id={`${id}-t`} className="text-sm font-semibold">
            {isAr ? "التنبيهات على هذا الجهاز" : "Alerts on this device"}
          </h3>
          <p className="text-xs text-muted-foreground">
            {isAr
              ? "إشعار بصوت الجهاز عند كل طلب جديد وما تختاره، حتى والتطبيق مغلق."
              : "A notification with your device's sound for each new order and whatever else you choose, even while the app is closed."}
          </p>
        </div>
      </div>
      {note[state] ? (
        <p
          className={state === "stopped" ? "text-xs text-warning" : "text-xs text-muted-foreground"}
        >
          {note[state]}
        </p>
      ) : null}
      {state === "unknown" ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!online || busy}
          onClick={() => void refresh()}
        >
          {isAr ? "إعادة التحقق" : "Check again"}
        </Button>
      ) : null}
      {state === "off" || state === "stopped" ? (
        <Button type="button" size="sm" disabled={busy || !online} onClick={turnOn}>
          {state === "stopped"
            ? isAr
              ? "إعادة التفعيل"
              : "Turn on again"
            : isAr
              ? "تفعيل التنبيهات"
              : "Turn on alerts"}
        </Button>
      ) : null}
      {state === "on" ? (
        <>
          <HealthLine
            health={alertHealth(device?.state ?? null)}
            service={service}
            lang={isAr ? "ar" : "en"}
          />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-success">{isAr ? "مفعّلة" : "On"}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !online}
              onClick={test}
            >
              {isAr ? "تنبيه تجريبي" : "Send a test"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy || !online}
              onClick={turnOff}
            >
              {isAr ? "إيقاف" : "Turn off"}
            </Button>
          </div>
          <AlertChoices brandId={brand.id} isAr={isAr} />
        </>
      ) : null}
    </section>
  );
}

/** Where to look when a test went out and did not show. */
function notShowing(isAr: boolean, ios: boolean): string {
  if (ios) {
    return isAr
      ? "إذا لم يظهر: الإعدادات ← الإشعارات ← Boutq، أو وضع التركيز يخفيه."
      : "If it does not show: Settings → Notifications → Boutq, or a Focus mode is hiding it.";
  }
  return isAr
    ? "إذا لم يظهر: إشعارات Boutq موقوفة في إعدادات الجهاز أو المتصفح."
    : "If it does not show: notifications for Boutq are off in the device's or the browser's settings.";
}

function HealthLine({
  health,
  service,
  lang,
}: {
  health: AlertHealth;
  service: string | null;
  lang: "ar" | "en";
}) {
  const isAr = lang === "ar";
  if (health.kind === "failing") {
    const reason = health.reason ? `: ${health.reason}` : "";
    return (
      <p className="text-xs text-warning">
        {isAr
          ? `آخر تنبيه لم يصل (${alertTime(health.at, lang)})${reason}. التنبيه التجريبي يعيد المحاولة.`
          : `The last alert did not go through (${alertTime(health.at, lang)})${reason}. A test tries again.`}
      </p>
    );
  }
  if (health.kind === "working") {
    const via = service ? (isAr ? ` عبر ${service}` : ` through ${service}`) : "";
    return (
      <p className="text-xs text-muted-foreground">
        {isAr
          ? `آخر تنبيه أُرسل${via}: ${alertTime(health.at, lang)}`
          : `Last alert sent${via}: ${alertTime(health.at, lang)}`}
      </p>
    );
  }
  if (health.kind === "waiting") {
    return (
      <p className="text-xs text-muted-foreground">
        {isAr ? "لم يُرسل إليه تنبيه بعد." : "No alert sent to it yet."}
      </p>
    );
  }
  return null;
}
