import { describe, expect, it } from "vitest";
import {
  buildSearchIndex,
  editDistance,
  searchProducts,
  wordForms,
  type SearchProduct,
} from "../src/lib/product-search";
import { phoneRegex, regexFilters, wordRegex } from "../src/lib/search-terms";

// The store's search reads what a piece is, as shoppers say it: the letters typed inside a name
// were all it looked for, so plurals, a colour in the feminine, the other language, a name kept
// with diacritics and one slip of a finger all found nothing.

const piece = (
  id: string,
  over: Partial<SearchProduct> & { sizes?: [string, number][]; color?: string },
) => {
  const { sizes = [["54", 1]], color = null, ...product } = over;
  return {
    id,
    name: "",
    name_ar: null,
    name_en: null,
    category: "abayas",
    fabric_type: null,
    occasion: null,
    item_kind: "product",
    is_made_to_order: false,
    product_variants: sizes.map(([size, stock]) => ({
      size,
      color,
      fabric: null,
      stock_main: stock,
      stock_incubator: 0,
    })),
    ...product,
  } as SearchProduct;
};

const index = buildSearchIndex(
  [
    piece("ghusn", {
      name: "عباية | غُصن",
      name_ar: "عباية | غُصن",
      name_en: "Abaya | Ghusn",
      color: "أسود",
      sizes: [
        ["54", 2],
        ["56", 0],
      ],
    }),
    piece("sabeeka", {
      name: "عباية | سبيكة",
      name_en: "Abaya | Sabeeka",
      color: "بني",
      fabric_type: "حرير",
      sizes: [["56", 3]],
    }),
    piece("sold", {
      name: "عباية | سُلاف",
      name_en: "Abaya | Sulaf",
      color: "أسود",
      sizes: [["54", 0]],
    }),
    piece("dress", {
      name: "فستان ليالي",
      name_en: "Layali Dress",
      category: "dresses",
      color: "أحمر",
      occasion: "سهرة",
    }),
  ],
  [
    { slug: "abayas", name_ar: "عبايات", name_en: "Abayas" },
    { slug: "dresses", name_ar: "فساتين", name_en: "Dresses" },
  ],
);
const find = (query: string) => searchProducts(index, query);

describe("the store's search", () => {
  it("finds a name through its diacritics, in either language", () => {
    for (const query of ["غصن", "غُصن", "الغصن", "ghusn", "GHUSN", "ghus"]) {
      expect(find(query), query).toEqual({ ids: ["ghusn"], match: "all" });
    }
  });

  it("reads plurals, the feminine and the other language", () => {
    for (const query of [
      "عبايات سوداء",
      "عبايه سوده",
      "العباية السوداء",
      "black abayas",
      "abaya black",
      "عباية لون اسود",
    ]) {
      expect(find(query), query).toEqual({ ids: ["ghusn", "sold"], match: "all" });
    }
    expect(find("فساتين حمراء").ids).toEqual(["dress"]);
    expect(find("dresses").ids).toEqual(["dress"]);
    expect(find("silk").ids).toEqual(["sabeeka"]);
    expect(find("evening dress").ids).toEqual(["dress"]);
  });

  it("matches a size whole, a piece on the shelf first", () => {
    expect(find("56").ids).toEqual(["sabeeka", "ghusn"]);
    expect(find("مقاس ٥٦").ids).toEqual(["sabeeka", "ghusn"]);
    expect(find("5").ids).toEqual([]);
    expect(find("عباية سوداء 56")).toEqual({ ids: ["ghusn"], match: "all" });
  });

  it("forgives a slip of the finger only for a word found nowhere", () => {
    expect(find("سبيكه").ids).toEqual(["sabeeka"]);
    expect(find("سبييكة").ids).toEqual(["sabeeka"]);
    expect(find("sabeka").ids).toEqual(["sabeeka"]);
    expect(find("abyaa").ids).toHaveLength(3);
    // A real word is taken as it is: "layali" does not bring what is only spelt near it.
    expect(find("layali").ids).toEqual(["dress"]);
    expect(find("sofa")).toEqual({ ids: [], match: "closest" });
  });

  it("gives the closest pieces when none has every word, and says so", () => {
    const found = find("عباية خضراء حرير");
    expect(found.match).toBe("closest");
    expect(found.ids[0]).toBe("sabeeka");
    expect(find("   ")).toEqual({ ids: [], match: "all" });
    expect(find("the").match).toBe("closest");
  });

  it("puts a piece that can be bought before one that cannot", () => {
    expect(find("اسود").ids).toEqual(["ghusn", "sold"]);
  });
});

describe("same-variant search", () => {
  it("does not call separate colour and size variants an exact combination", () => {
    const mixed = piece("mixed", {
      name: "Abaya",
      product_variants: [
        { size: "54", color: "Black", fabric: "Silk", stock_main: 2, stock_incubator: 0 },
        { size: "56", color: "Red", fabric: "Cotton", stock_main: 2, stock_incubator: 0 },
      ],
    });
    const exact = piece("exact", { name: "Abaya", color: "Black", sizes: [["56", 1]] });
    expect(searchProducts(buildSearchIndex([mixed, exact]), "black 56")).toEqual({
      ids: ["exact"],
      match: "all",
    });
    expect(searchProducts(buildSearchIndex([mixed]), "black 56")).toEqual({
      ids: ["mixed"],
      match: "closest",
      conflictedIds: ["mixed"],
    });
    expect(searchProducts(buildSearchIndex([mixed]), "black cotton").match).toBe("closest");
  });

  it("ranks the matching ready piece above a sold-out match even if a different size is in stock", () => {
    const wrongStock = piece("other-size", {
      color: "Black",
      sizes: [
        ["54", 9],
        ["56", 0],
      ],
    });
    const ready = piece("ready", { color: "Black", sizes: [["56", 1]] });
    expect(searchProducts(buildSearchIndex([wrongStock, ready]), "black 56").ids).toEqual([
      "ready",
      "other-size",
    ]);
  });
});

describe("the forms of a word", () => {
  it("are its own first, then without the article, and in the singular", () => {
    expect(wordForms("العبايات")).toEqual([
      "العبايات",
      "عبايات",
      "العبايه",
      "العباي",
      "عبايه",
      "عباي",
    ]);
    expect(wordForms("dresses")).toContain("dress");
    expect(wordForms("dress")).toEqual(["dress"]);
    expect(wordForms("accessories")).toContain("accessory");
  });
  it("are counted apart by letters added, dropped, changed or swapped", () => {
    expect(editDistance("abaya", "abyaa", 2)).toBe(1);
    expect(editDistance("غصن", "غصون", 1)).toBe(1);
    expect(editDistance("black", "white", 2)).toBe(3);
  });
});

describe("a search asked of the database", () => {
  it("finds a word whatever diacritics the text carries, and nothing typed changes its meaning", () => {
    const regex = new RegExp(wordRegex("غصن"));
    expect(regex.test("عباية | غُصن")).toBe(true);
    expect(new RegExp(wordRegex("عبايه")).test("عَبَايَة")).toBe(true);
    expect(wordRegex("a.*(b")).toBe(["a", ".", ".", ".", "b"].join("[ً-ٰٟـ]*"));
    expect(phoneRegex("+973 3995 5508")).toBe([..."39955508"].join("[^0-9]*"));
    expect(phoneRegex("sara")).toBeNull();
    expect(phoneRegex("39")).toBeNull();
    expect(regexFilters("(, ", ["name"])).toEqual([]);
    expect(regexFilters("x y", ["name", "phone"])).toEqual([
      'name.imatch."x",phone.imatch."x"',
      'name.imatch."y",phone.imatch."y"',
    ]);
  });
});
