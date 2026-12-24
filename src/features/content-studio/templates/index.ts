import type { BrandKit, StudioTemplate } from "@/features/content-studio/engine/scene";
import type { StudioStyle } from "@/features/content-studio/lib/studio-styles";
import { classic } from "@/features/content-studio/templates/classic";
import { atelierReveal } from "@/features/content-studio/templates/atelier-reveal";
import { priceDrop } from "@/features/content-studio/templates/price-drop";
import { swatchRun } from "@/features/content-studio/templates/swatch-run";
import { editorialCover } from "@/features/content-studio/templates/editorial-cover";
import { detailZoom } from "@/features/content-studio/templates/detail-zoom";
import { occasionPack } from "@/features/content-studio/templates/occasion-pack";
import { lookbookCarousel } from "@/features/content-studio/templates/lookbook-carousel";
import { reelCut } from "@/features/content-studio/templates/reel-cut";
import { boldPoster } from "@/features/content-studio/templates/bold-poster";
import { menuBoard } from "@/features/content-studio/templates/menu-board";
import { bundleSet } from "@/features/content-studio/templates/bundle-set";
import { lastChance } from "@/features/content-studio/templates/last-chance";
import { comingSoon } from "@/features/content-studio/templates/coming-soon";
import { howToOrder } from "@/features/content-studio/templates/how-to-order";
import { madeForYou } from "@/features/content-studio/templates/made-for-you";
import { backInStock } from "@/features/content-studio/templates/back-in-stock";
import { customerFavourite } from "@/features/content-studio/templates/customer-favourite";
import { offerCarousel } from "@/features/content-studio/templates/offer-carousel";

/** Every template, Classic first (the picker keeps it first and orders the rest per store). */
export const ENGINE_TEMPLATES: readonly StudioTemplate[] = [
  classic,
  atelierReveal,
  reelCut,
  boldPoster,
  editorialCover,
  offerCarousel,
  priceDrop,
  comingSoon,
  lastChance,
  backInStock,
  customerFavourite,
  howToOrder,
  swatchRun,
  detailZoom,
  madeForYou,
  lookbookCarousel,
  menuBoard,
  bundleSet,
  occasionPack,
];

/** Every template runs on the engine; Classic was an HTML stage until 2026-11-14. */
export type TemplateId = (typeof ENGINE_TEMPLATES)[number]["id"];

export function templateById(id: TemplateId): StudioTemplate | null {
  return ENGINE_TEMPLATES.find((template) => template.id === id) ?? null;
}

/** A template id kept somewhere (a draft, this device), or Classic when it names none of them. */
export function knownTemplateId(id: unknown): TemplateId {
  return typeof id === "string" && ENGINE_TEMPLATES.some((template) => template.id === id)
    ? id
    : "classic";
}

/** A template's palette for one of the studio's colour styles. */
export function paletteFor(style: StudioStyle): BrandKit["palette"] {
  return { ground: style.bg, ink: style.ink, accent: style.accent, muted: style.muted };
}
