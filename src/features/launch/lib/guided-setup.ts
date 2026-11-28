/**
 * The guided first hour (the ease-of-use review of 2026-11-28, the six screens the owner agreed):
 * after sign-up a new store goes through its look, a first product, how it is paid, how it
 * delivers, its WhatsApp, and seeing the store, one screen each, instead of finding 199 settings
 * alone. Each screen saves what it asks and can be skipped; the store's launch checklist is the
 * record, so the setup opens on the first screen still to do and is resumed from the dashboard.
 */

export type SetupStepId = "look" | "product" | "payment" | "delivery" | "whatsapp" | "preview";

/**
 * The screens a store goes through. A catalog store takes no payment and delivers nothing through
 * the site (a shopper asks on WhatsApp), and a services store books rather than ships.
 */
export function guidedSteps({
  services,
  catalog,
}: {
  services: boolean;
  catalog: boolean;
}): SetupStepId[] {
  return (["look", "product", "payment", "delivery", "whatsapp", "preview"] as const).filter(
    (step) => {
      if (step === "payment") return !catalog;
      if (step === "delivery") return !catalog && !services;
      return true;
    },
  );
}

/** What the store has done, as its launch checklist and settings say. */
export type SetupFacts = {
  logo: boolean;
  colour: boolean;
  products: boolean;
  payments: boolean;
  delivery: boolean;
  whatsapp: boolean;
  previewed: boolean;
};

export function setupStepDone(step: SetupStepId, facts: SetupFacts): boolean {
  switch (step) {
    case "look":
      return facts.logo && facts.colour;
    case "product":
      return facts.products;
    case "payment":
      return facts.payments;
    case "delivery":
      return facts.delivery;
    case "whatsapp":
      return facts.whatsapp;
    case "preview":
      return facts.previewed;
  }
}

/** Where the setup opens: the first screen still to do, else the first. */
export function firstOpenStep(steps: readonly SetupStepId[], facts: SetupFacts): number {
  const index = steps.findIndex((step) => !setupStepDone(step, facts));
  return index === -1 ? 0 : index;
}

/**
 * Whether the dashboard opens the setup by itself: once on this device, for a store that has done
 * at most one of its screens (a store just signed up has done none), and only for a person who
 * may change the store's settings. Never again once shown; the launch checklist offers it after.
 */
export function opensBySelf({
  shownBefore,
  done,
  mayChangeSettings,
}: {
  shownBefore: boolean;
  /** How many of the setup's screens are done. */
  done: number;
  mayChangeSettings: boolean;
}): boolean {
  if (!mayChangeSettings || shownBefore) return false;
  return done <= 1;
}

/** Where this device remembers that the setup was shown once for a store. */
export const setupShownKey = (brandId: string) => `boutq_guided_setup_shown_${brandId}`;
