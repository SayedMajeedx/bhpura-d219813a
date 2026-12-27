import type { Product } from "@/features/content-studio/lib/studio-content";
import type { DeckPieceInfo } from "@/features/content-studio/lib/offer-carousel";
import { isCollectionTemplate } from "@/features/content-studio/lib/lookbook";

export type StudioCampaignTarget = {
  kind: "product" | "sale" | "catalog" | "home";
  path: string;
  name?: string;
};

/** Only link to real public store pages represented by the creative. A teaser never links to a
 * hidden product, and a multi-product deal is not assumed to be a single-item discount. */
export function studioCampaignTarget({
  templateId,
  selected,
  deckPieces,
  lang,
}: {
  templateId: string;
  selected?: Pick<Product, "id" | "name" | "name_ar" | "name_en" | "is_active">;
  deckPieces: readonly Pick<DeckPieceInfo, "id" | "label" | "available" | "percent">[];
  lang: "ar" | "en";
}): StudioCampaignTarget {
  const product = (id: string, name: string): StudioCampaignTarget => ({
    kind: "product",
    path: `product/${encodeURIComponent(id)}`,
    name,
  });
  if (templateId === "offer-carousel") {
    if (deckPieces.length === 1) return product(deckPieces[0].id, deckPieces[0].label);
    if (
      deckPieces.length > 1 &&
      deckPieces.every((piece) => piece.available && (piece.percent ?? 0) > 0)
    ) {
      return { kind: "sale", path: "sale" };
    }
    return deckPieces.length ? { kind: "catalog", path: "all" } : { kind: "home", path: "" };
  }
  if (isCollectionTemplate(templateId)) return { kind: "catalog", path: "all" };
  if (["coming-soon", "occasion-pack", "how-to-order"].includes(templateId))
    return { kind: "home", path: "" };
  if (!selected || selected.is_active === false) return { kind: "home", path: "" };
  return product(
    selected.id,
    (lang === "ar" ? selected.name_ar : selected.name_en) || selected.name,
  );
}
