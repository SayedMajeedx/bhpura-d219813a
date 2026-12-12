import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { HOVER_INTENT_MS, cardHoverPointer, screenCanHover } from "@/lib/card-hover";

type IdleWindow = Window & {
  requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * A product card's hover, calm (rules in src/lib/card-hover.ts):
 * - `hovered` turns on once a mouse has rested on the card for `HOVER_INTENT_MS`, and off at once
 *   when it leaves; a finger or a pen never turns it on;
 * - `warm` says when to fetch the second photo: on a screen that can hover, once the card is on
 *   screen and the browser is idle, or at the first touch of a mouse, whichever comes first;
 *   never on a phone.
 */
export function useCardHover(cardRef: RefObject<HTMLElement | null>, hasHoverPhoto: boolean) {
  const [hovered, setHovered] = useState(false);
  const [warm, setWarm] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => clearTimer, []);

  // Fetch the second photo ahead, quietly, while the card is on screen of a screen that hovers.
  useEffect(() => {
    if (!hasHoverPhoto || warm || typeof window === "undefined") return;
    if (!screenCanHover(window.matchMedia?.bind(window))) return;
    const node = cardRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const idleWindow = window as IdleWindow;
    let idleId: number | null = null;
    let fallback: ReturnType<typeof setTimeout> | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        if (idleWindow.requestIdleCallback) {
          idleId = idleWindow.requestIdleCallback(() => setWarm(true), { timeout: 2000 });
        } else {
          fallback = setTimeout(() => setWarm(true), 600);
        }
      },
      { rootMargin: "200px 0px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      if (idleId !== null) idleWindow.cancelIdleCallback?.(idleId);
      if (fallback) clearTimeout(fallback);
    };
  }, [cardRef, hasHoverPhoto, warm]);

  const onPointerEnter = useCallback((event: { pointerType: string }) => {
    if (!cardHoverPointer(event.pointerType)) return;
    setWarm(true);
    clearTimer();
    timer.current = setTimeout(() => setHovered(true), HOVER_INTENT_MS);
  }, []);

  const onPointerLeave = useCallback(() => {
    clearTimer();
    setHovered(false);
  }, []);

  return { hovered, warm, onPointerEnter, onPointerLeave };
}
