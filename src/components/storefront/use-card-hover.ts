import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { HOVER_INTENT_MS, cardHoverPointer } from "@/lib/card-hover";
import { useSeenAndIdle } from "@/components/storefront/use-seen-idle";

/**
 * A product card's hover, calm (rules in src/lib/card-hover.ts):
 * - `hovered` turns on once a mouse has rested on the card for `HOVER_INTENT_MS`, and off at once
 *   when it leaves; a finger or a pen never turns it on;
 * - `warm` says when to fetch the second photo: on a screen that can hover (`canHover`), once the
 *   card is on screen and the browser is idle, or at the first touch of a mouse, whichever comes
 *   first; never on a phone, which swipes the photos instead (CardPhotos).
 */
export function useCardHover(
  cardRef: RefObject<HTMLElement | null>,
  hasHoverPhoto: boolean,
  canHover: boolean | null,
) {
  const [hovered, setHovered] = useState(false);
  const [touched, setTouched] = useState(false);
  const seen = useSeenAndIdle(cardRef, hasHoverPhoto && canHover === true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => clearTimer, []);

  const onPointerEnter = useCallback((event: { pointerType: string }) => {
    if (!cardHoverPointer(event.pointerType)) return;
    setTouched(true);
    clearTimer();
    timer.current = setTimeout(() => setHovered(true), HOVER_INTENT_MS);
  }, []);

  const onPointerLeave = useCallback(() => {
    clearTimer();
    setHovered(false);
  }, []);

  return { hovered, warm: seen || touched, onPointerEnter, onPointerLeave };
}
