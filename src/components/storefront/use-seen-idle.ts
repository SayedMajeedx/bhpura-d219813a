import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { HOVER_SCREEN_QUERY, screenCanHover } from "@/lib/card-hover";

/** Optional gallery previews must not spend data on a constrained connection. User gestures still fetch. */
export function allowSpeculativePhoto(connection?: {
  saveData?: boolean;
  effectiveType?: string;
}): boolean {
  return (
    !connection?.saveData && !["slow-2g", "2g", "3g"].includes(connection?.effectiveType ?? "")
  );
}

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Turns on once the element has come near the screen and the browser is idle, and stays on: when
 * a card's next photo is worth fetching, quietly, before anyone asks for it. Off while `enabled`
 * is false, and where the browser cannot say what is on screen.
 */
export function useSeenAndIdle(ref: RefObject<HTMLElement | null>, enabled: boolean): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled || ready || typeof window === "undefined") return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const connection = (
      navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
    ).connection;
    if (!allowSpeculativePhoto(connection)) return;
    const idleWindow = window as IdleWindow;
    let idleId: number | null = null;
    let fallback: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (idleWindow.requestIdleCallback) {
        idleId = idleWindow.requestIdleCallback(() => setReady(true), { timeout: 2000 });
      } else {
        fallback = setTimeout(() => setReady(true), 600);
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        // First let the hero, CSS, fonts and visible covers finish their initial requests.
        if (document.readyState === "complete") schedule();
        else window.addEventListener("load", schedule, { once: true });
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      window.removeEventListener("load", schedule);
      if (idleId !== null) idleWindow.cancelIdleCallback?.(idleId);
      if (fallback) clearTimeout(fallback);
    };
  }, [ref, enabled, ready]);

  return ready;
}

const subscribeToHover = (onChange: () => void) => {
  const query = typeof window === "undefined" ? undefined : window.matchMedia?.(HOVER_SCREEN_QUERY);
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
};

/**
 * Whether this screen's pointer can rest on a card (a laptop) or not (a phone, a tablet), and
 * null until the page is in the browser: the server cannot know, so a card is first drawn as
 * both would draw it (its first photo) and then becomes one or the other, with nothing drawn
 * twice. It follows a tablet that gains or loses its trackpad.
 */
export function useScreenCanHover(): boolean | null {
  return useSyncExternalStore(
    subscribeToHover,
    () => screenCanHover(window.matchMedia?.bind(window)),
    () => null,
  );
}
