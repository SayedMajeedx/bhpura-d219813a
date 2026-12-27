import { browserOnline } from "@/lib/browser-connectivity";

/** Coalesce simultaneous browser wake events, and never start work in a hidden/offline tab. */
export function watchDeviceHealth(check: () => Promise<void>, interval = 5 * 60_000) {
  let disposed = false;
  let running = false;
  let repeat = false;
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
  window.addEventListener("online", wake);
  window.addEventListener("focus", wake);
  document.addEventListener("visibilitychange", wake);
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
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
      permission?.removeEventListener("change", wake);
      window.clearInterval(timer);
    },
  };
}
