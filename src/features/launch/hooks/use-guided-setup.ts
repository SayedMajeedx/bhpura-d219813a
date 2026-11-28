import { useEffect, useState } from "react";
import { opensBySelf, setupShownKey } from "@/features/launch/lib/guided-setup";
import type { LaunchChecklist } from "@/features/launch/hooks/use-launch-checklist";

/** The launch steps the guided setup's screens fill in. */
const SETUP_STEP_IDS = new Set(["logo", "palette", "products", "payments", "fulfillment"]);

const read = (key: string) => {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the setup opens from the launch checklist instead.
  }
};

/**
 * Whether the guided setup is open on the dashboard, and opening it by itself once on this device
 * for a store that has done at most one of its screens (`opensBySelf`), for a person who may
 * change the store's settings.
 */
export function useGuidedSetup({
  brandId,
  launch,
  mayChangeSettings,
}: {
  brandId: string;
  launch: LaunchChecklist;
  mayChangeSettings: boolean;
}) {
  const [open, setOpen] = useState(false);
  const done = launch.steps.filter((step) => SETUP_STEP_IDS.has(step.id) && step.isComplete).length;

  useEffect(() => {
    if (!brandId || !launch.ready || launch.resting) return;
    const shouldOpen = opensBySelf({
      shownBefore: read(setupShownKey(brandId)),
      done,
      mayChangeSettings,
    });
    if (!shouldOpen) return;
    write(setupShownKey(brandId), "true");
    setOpen(true);
  }, [brandId, launch.ready, launch.resting, done, mayChangeSettings]);

  return { open, setOpen };
}
