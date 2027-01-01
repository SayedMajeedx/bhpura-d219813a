import { browserOnline } from "@/lib/browser-connectivity";

/**
 * Coalesce simultaneous browser wake events, and never start work in a hidden/offline tab.
 * `restMs` is how long a finished check stays good for a mere return to the page: coming back to
 * the app reads nothing again until then. A reconnect, a changed permission and the worker's own
 * message always check.
 */
export function watchDeviceHealth(check: () => Promise<void>, interval = 5 * 60_000, restMs = 0) {
  let disposed = false;
  let running = false;
  let repeat = false;
  let checkedAt = -Infinity;
  let permission: PermissionStatus | undefined;
  const run = async () => {
    if (disposed || !browserOnline() || document.visibilityState === "hidden") return;
    if (running) {
      repeat = true;
      return;
    }
    running = true;
    try {
      await check();
      checkedAt = Date.now();
    } catch {
      // A later wake or reconnect can retry. No unhandled background promise.
    } finally {
      running = false;
      if (repeat) {
        repeat = false;
        void run();
      }
    }
  };
  const wake = () => void run();
  const returned = () => {
    if (!running && Date.now() - checkedAt < restMs) return;
    void run();
  };
  window.addEventListener("online", wake);
  window.addEventListener("focus", returned);
  document.addEventListener("visibilitychange", returned);
  const timer = window.setInterval(wake, interval);
  // Not available on all installed browsers; foreground checks remain the fallback.
  void navigator.permissions
    ?.query({ name: "notifications" })
    .then((status) => {
      if (disposed) return;
      permission = status;
      permission.addEventListener("change", wake);
    })
    .catch(() => undefined);
  wake();
  return {
    wake,
    stop() {
      disposed = true;
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", returned);
      document.removeEventListener("visibilitychange", returned);
      permission?.removeEventListener("change", wake);
      window.clearInterval(timer);
    },
  };
}
