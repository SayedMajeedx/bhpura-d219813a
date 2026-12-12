import { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { StorefrontVariant } from "../src/lib/data/storefront";

// A colour's own photo shows when the shopper chooses that colour. Pura's بنين is sold in brown,
// size 56 on the shelf with no photo of its own, and in black, made to measure only, so with no
// size and with its own photo. The page chooses a product's only size for the shopper (56), and
// "black, 56" fitted no variant, so choosing black never turned the gallery to black's photo
// (the owner's report, 2026-12-12).

const client = { supabase: { rpc: vi.fn(), from: vi.fn() } };
vi.mock("../src/integrations/supabase/client", () => client);
vi.mock("@/integrations/supabase/client", () => client);

const { previewVariant, shownVariantImage, offeredSizes, uniqueOptionValues } =
  await import("../src/features/product-page/lib/variant-options");
const { useVariantSelectionSync } =
  await import("../src/features/product-page/hooks/use-variant-selection-sync");
const { buyBarVariant, cartTargetVariant } =
  await import("../src/features/product-page/lib/cart-line");

const v = (id: string, size: string | null, color: string, stock: number, extra = {}) =>
  ({
    id,
    size,
    size_unit: null,
    color,
    fabric: null,
    option_four: null,
    option_five: null,
    selling_price: 28,
    original_price: null,
    stock_main: stock,
    stock_incubator: 0,
    image_url: null,
    ...extra,
  }) as StorefrontVariant;

const banin = [
  v("brown-56", "56", "بني", 1),
  v("black", null, "اسود", 0, { image_url: "black.jpg" }),
];
const none = { size: null, color: null, fabric: null, four: null, five: null };

describe("the photo a choice shows", () => {
  it("is the chosen colour's, whatever size is chosen", () => {
    const choice = { ...none, size: "56", color: "اسود" };
    expect(previewVariant(banin, choice)?.id).toBe("black");
    expect(shownVariantImage(null, banin, choice)).toBe("black.jpg");
  });

  it("is a chosen size's colour's when that size has no photo of its own", () => {
    const dress = [
      v("black-52", "52", "Black", 2),
      v("black-54", "54", "Black", 0, { image_url: "black-54.jpg" }),
      v("navy-52", "52", "Navy", 1, { image_url: "navy.jpg" }),
    ];
    const choice = { ...none, size: "52", color: "Black" };
    expect(shownVariantImage(dress[0], dress, choice)).toBe("black-54.jpg");
    expect(shownVariantImage(dress[2], dress, { ...none, size: "52", color: "Navy" })).toBe(
      "navy.jpg",
    );
  });

  it("still prefers what fits the whole choice, and shows nothing for a colour with no photo", () => {
    const dress = [
      v("black-52", "52", "Black", 1, { image_url: "black-52.jpg" }),
      v("black-54", "54", "Black", 1, { image_url: "black-54.jpg" }),
      v("navy-52", "52", "Navy", 1),
    ];
    expect(shownVariantImage(null, dress, { ...none, size: "54", color: "Black" })).toBe(
      "black-54.jpg",
    );
    expect(shownVariantImage(null, dress, { ...none, size: "52", color: "Navy" })).toBeNull();
    expect(shownVariantImage(null, dress, none)).toBeNull();
  });
});

describe("the piece the phone's buy bar names", () => {
  it("is the tailored piece of the chosen colour once nothing is left to choose", () => {
    const target = cartTargetVariant({
      isTailoringActive: true,
      variant: null,
      matchingVariants: [],
      variants: banin,
      selectedColor: "اسود",
    });
    expect(target?.id).toBe("black");
    expect(buyBarVariant(target, null, [])?.id).toBe("black");
  });

  it("is none while an option is still to choose, and the chosen piece when ready", () => {
    expect(buyBarVariant(banin[1], null, ["اللون"])).toBeNull();
    expect(buyBarVariant(banin[0], banin[0], [])?.id).toBe("brown-56");
  });
});

describe("choosing a colour on the product page", () => {
  function usePage(variants: StorefrontVariant[]) {
    const [variantId, setVariantId] = useState<string | null>(null);
    const [size, setSize] = useState<string | null>(null);
    const [color, setColor] = useState<string | null>(null);
    const [fabric, setFabric] = useState<string | null>(null);
    const [four, setFour] = useState<string | null>(null);
    const [five, setFive] = useState<string | null>(null);
    useVariantSelectionSync({
      variants,
      variantId,
      setVariantId,
      uniqueSizes: offeredSizes(variants),
      uniqueColors: uniqueOptionValues(variants, (x) => x.color),
      uniqueFabrics: [],
      uniqueFour: [],
      uniqueFive: [],
      selectedSize: size,
      setSelectedSize: setSize,
      selectedColor: color,
      setSelectedColor: setColor,
      selectedFabric: fabric,
      setSelectedFabric: setFabric,
      selectedOptionFour: four,
      setSelectedOptionFour: setFour,
      selectedOptionFive: five,
      setSelectedOptionFive: setFive,
    });
    const variant = variants.find((x) => x.id === variantId) ?? null;
    const choice = { size, color, fabric, four, five };
    return { size, setColor, photo: shownVariantImage(variant, variants, choice) };
  }

  it("turns the gallery to black's photo though the only size, 56, is chosen for the shopper", () => {
    const { result } = renderHook(() => usePage(banin));
    expect(result.current.size).toBe("56");
    expect(result.current.photo).toBeNull();
    act(() => result.current.setColor("اسود"));
    expect(result.current.photo).toBe("black.jpg");
    act(() => result.current.setColor("بني"));
    expect(result.current.photo).toBeNull();
  });
});
