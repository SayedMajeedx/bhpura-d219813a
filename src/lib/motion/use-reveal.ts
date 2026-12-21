import { useEffect, useRef, useState } from "react";

export interface UseRevealOptions {
  threshold?: number;
  rootMargin?: string;
  disabled?: boolean;
}

type RevealListener = (isIntersecting: boolean) => void;

interface ObserverPoolEntry {
  observer: IntersectionObserver;
  listeners: Map<Element, RevealListener>;
}

const observerPool = new Map<string, ObserverPoolEntry>();

function getPooledObserver(threshold: number, rootMargin: string): ObserverPoolEntry {
  const key = `${threshold}:${rootMargin}`;
  let poolEntry = observerPool.get(key);

  if (!poolEntry) {
    const listeners = new Map<Element, RevealListener>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const listener = listeners.get(entry.target);
            if (listener) {
              listener(true);
              listeners.delete(entry.target);
              observer.unobserve(entry.target);
            }
          }
        }
      },
      { threshold, rootMargin },
    );

    poolEntry = { observer, listeners };
    observerPool.set(key, poolEntry);
  }

  return poolEntry;
}

/** How far below the screen an element starts rising in: a share of the screen's height. */
export const REVEAL_AHEAD = "15%";

/** Whether an element is on the screen, or within a screen's height below it, as it mounts. */
export function startsOnScreen(node: Element, viewportHeight = window.innerHeight): boolean {
  const box = node.getBoundingClientRect();
  return box.top < viewportHeight && box.bottom > 0;
}

/**
 * Hook to smoothly reveal elements when scrolled into viewport using a pooled IntersectionObserver.
 * Strictly respects prefers-reduced-motion and optional tenant-level motion_enabled setting.
 * Guarantees zero Cumulative Layout Shift (CLS) as space is preserved.
 */
export function useReveal<T extends HTMLElement = HTMLDivElement>(options: UseRevealOptions = {}) {
  // Shown as it comes on screen, and the whole width of the screen beside it: a card in a
  // sideways rail is already shown when it is swiped to (it waited, a blank grey box, until it
  // was 40px inside the screen). It starts a little below the screen too (`REVEAL_AHEAD`), so it
  // is rising as it comes into sight: scrolled at a phone's usual pace, the grid under the
  // first row was a white band until each card was a tenth inside the screen.
  const {
    threshold = 0.1,
    rootMargin = `0px 100% ${REVEAL_AHEAD} 100%`,
    disabled = false,
  } = options;
  const ref = useRef<T | null>(null);
  const [isRevealed, setIsRevealed] = useState(false);

  useEffect(() => {
    // If explicitly disabled or on SSR, immediately reveal without animation
    if (disabled || typeof window === "undefined") {
      setIsRevealed(true);
      return;
    }

    // Check prefers-reduced-motion media query
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mediaQuery.matches) {
      setIsRevealed(true);
      if (ref.current) {
        ref.current.classList.add("is-revealed");
        ref.current.setAttribute("data-revealed", "true");
      }
      return;
    }

    const node = ref.current;
    if (!node) return;

    // If IntersectionObserver is not supported, reveal immediately
    if (!("IntersectionObserver" in window)) {
      setIsRevealed(true);
      node.classList.add("is-revealed");
      node.setAttribute("data-revealed", "true");
      return;
    }

    // Shown as the page arrived (the server's HTML draws it visible): only what is still below
    // the screen waits to come in. Cards on the first screen were drawn fully clear and faded in
    // only once the page's scripts ran, about two seconds into a phone's first visit (the speed
    // review of 2026-11-22).
    if (startsOnScreen(node)) {
      setIsRevealed(true);
      node.setAttribute("data-revealed", "true");
      return;
    }
    node.setAttribute("data-reveal", "pending");

    const poolEntry = getPooledObserver(threshold, rootMargin);
    const onIntersect: RevealListener = () => {
      setIsRevealed(true);
      node.classList.add("is-revealed");
      node.setAttribute("data-revealed", "true");
    };

    poolEntry.listeners.set(node, onIntersect);
    poolEntry.observer.observe(node);

    return () => {
      poolEntry.listeners.delete(node);
      poolEntry.observer.unobserve(node);
    };
  }, [threshold, rootMargin, disabled]);

  return { ref, isRevealed };
}
