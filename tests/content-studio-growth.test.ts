import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { editorialHookIdeas } from "../src/features/content-studio/lib/hook-ideas";
import { studioCampaignTarget } from "../src/features/content-studio/lib/studio-campaign";
import { campaignLink } from "../src/lib/funnel";
import { storefrontCanonical } from "../src/lib/seo/canonical";
import { useStudioCaption } from "../src/features/content-studio/hooks/use-studio-caption";

describe("brand-voice editorial hooks", () => {
  it("uses the configured suffix, without putting promotion claims on the hook", () => {
    expect(editorialHookIdeas("ar", "sh")[0]).toBe("شنو أول شي يلفت انتباهش؟");
    expect(editorialHookIdeas("ar", "j")[0]).toBe("شنو أول شي يلفت انتباهج؟");
    expect(editorialHookIdeas("ar", "plural")[0]).toBe("شنو أول شي يلفت انتباهكم؟");
    expect(editorialHookIdeas("en", "sh")).toEqual(editorialHookIdeas("en", "plural"));
    for (const lang of ["ar", "en"] as const) {
      for (const voice of ["sh", "j", "plural"] as const) {
        expect(
          editorialHookIdeas(lang, voice).every((idea) => idea.length <= 72 && !idea.includes("%")),
        ).toBe(true);
      }
    }
  });

  it("does not carry one brand's voice across a tenant switch", () => {
    const a = "studio-caption-voice:growth-test-a";
    const b = "studio-caption-voice:growth-test-b";
    localStorage.setItem(a, "sh");
    localStorage.setItem(b, "j");
    try {
      const { result, rerender } = renderHook(
        ({ brandId }) =>
          useStudioCaption({
            brandId,
            selected: undefined,
            headline: "",
            body: "",
            selectedDescription: null,
            variantsQ: { data: [] } as Parameters<typeof useStudioCaption>[0]["variantsQ"],
            currencySymbol: "BHD",
            effectivePrice: null,
            making: null,
            isAr: true,
          }),
        { initialProps: { brandId: "growth-test-a" } },
      );
      expect(result.current.captionVoice).toBe("sh");
      rerender({ brandId: "growth-test-b" });
      expect(result.current.captionVoice).toBe("j");
      act(() => result.current.setCaptionVoice("plural"));
      expect(localStorage.getItem(a)).toBe("sh");
      expect(localStorage.getItem(b)).toBe("plural");
      rerender({ brandId: "growth-test-a" });
      expect(result.current.captionVoice).toBe("sh");
    } finally {
      localStorage.removeItem(a);
      localStorage.removeItem(b);
    }
  });
});

describe("campaign landing pages", () => {
  const selected = {
    id: "piece-1",
    name: "Silk",
    name_ar: "حرير",
    name_en: "Silk",
    is_active: true,
  };
  const piece = (id: string, percent: number | null, available = true) => ({
    id,
    label: id,
    percent,
    available,
  });

  it("opens the actual advertised public product on the store's own domain and language", () => {
    const target = studioCampaignTarget({
      templateId: "classic",
      selected,
      deckPieces: [],
      lang: "en",
    });
    expect(target).toEqual({ kind: "product", path: "product/piece-1", name: "Silk" });
    const url = new URL(
      campaignLink(
        storefrontCanonical({ slug: "shop", custom_domain: "shop.example" }, target.path, "en"),
        "instagram",
        "Eid Edit",
      ),
    );
    expect(url.origin).toBe("https://shop.example");
    expect(url.pathname).toBe("/shop/product/piece-1");
    expect(url.searchParams.get("lang")).toBe("en");
    expect(url.searchParams.get("utm_source")).toBe("instagram");
    expect(url.searchParams.get("utm_campaign")).toBe("eid-edit");
  });

  it("never links a teaser, greeting or hidden product to an unpublished product", () => {
    const target = (templateId: string, is_active = true) =>
      studioCampaignTarget({
        templateId,
        selected: { ...selected, is_active },
        deckPieces: [],
        lang: "ar",
      });
    expect(target("coming-soon").kind).toBe("home");
    expect(target("occasion-pack").kind).toBe("home");
    expect(target("classic", false).kind).toBe("home");
    expect(target("lookbook-carousel").path).toBe("all");
  });

  it("uses a sale collection only when every advertised piece has a real discount and is available", () => {
    const target = (deckPieces: ReturnType<typeof piece>[]) =>
      studioCampaignTarget({ templateId: "offer-carousel", selected, deckPieces, lang: "en" });
    expect(target([piece("a", 20)]).path).toBe("product/a");
    expect(target([piece("a", 20), piece("b", 30)]).path).toBe("sale");
    expect(target([piece("a", 20), piece("b", null)]).path).toBe("all");
    expect(target([piece("a", 20), piece("b", 30, false)]).path).toBe("all");
    expect(target([]).path).toBe("");
  });
});
