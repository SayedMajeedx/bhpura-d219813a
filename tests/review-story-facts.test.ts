import { describe, expect, it } from "vitest";
import {
  afterReceiptText,
  contactLine,
  onlyPiece,
  onlyShortens,
  orderStoryMedia,
  reviewDateText,
  storeReviewsLine,
  storyComment,
} from "../src/features/review-story/lib/story-facts";
import {
  factLines,
  layoutStory,
  quoted,
} from "../src/features/review-story/templates/story-layout";

// The facts a review story states: read from the order and the review, never typed, and never a
// word the customer did not write.

const at = (day: number) => `2026-11-${String(day).padStart(2, "0")}T12:00:00`;

describe("how long after the order arrived", () => {
  it("is said as Arabic counts it", () => {
    expect(afterReceiptText(at(10), at(10), true)).toBe("في يوم الاستلام");
    expect(afterReceiptText(at(10), at(11), true)).toBe("بعد الاستلام بيوم");
    expect(afterReceiptText(at(10), at(12), true)).toBe("بعد الاستلام بيومين");
    expect(afterReceiptText(at(10), at(13), true)).toBe("بعد الاستلام بـ3 أيام");
    expect(afterReceiptText(at(1), at(12), true)).toBe("بعد الاستلام بـ11 يومًا");
    expect(afterReceiptText(at(10), at(13), false)).toBe("3 days after it arrived");
    expect(afterReceiptText(at(10), at(11), false)).toBe("1 day after it arrived");
  });

  it("says nothing without a hand-over, or when the dates do not make sense", () => {
    expect(afterReceiptText(null, at(10), true)).toBeNull();
    expect(afterReceiptText(at(12), at(10), true)).toBeNull();
    expect(afterReceiptText("not a date", at(10), true)).toBeNull();
  });

  it("writes the review's day as people write a date, in Western digits", () => {
    expect(reviewDateText(at(30), true)).toBe("30 نوفمبر 2026");
    expect(reviewDateText(at(30), false)).toBe("30 November 2026");
    expect(reviewDateText(null, true)).toBe("");
  });
});

describe("the store's own count", () => {
  it("is the real number and average, and nothing for a store's only review", () => {
    expect(storeReviewsLine({ total: 11, average: 5 }, "بيورا", true)).toBe(
      "واحد من 11 تقييمًا في \u2068بيورا\u2069 · المعدل 5.0 من 5",
    );
    expect(storeReviewsLine({ total: 2, average: 4.5 }, "بيورا", true)).toBe(
      "واحد من تقييمين في \u2068بيورا\u2069 · المعدل 4.5 من 5",
    );
    expect(storeReviewsLine({ total: 1, average: 5 }, "بيورا", true)).toBeNull();
    expect(storeReviewsLine(null, "بيورا", true)).toBeNull();
  });

  it("writes the contacts in the story's language, each kept in its own direction", () => {
    expect(contactLine("@pura.bh", "", true)).toBe("إنستقرام \u2068@pura.bh\u2069");
    expect(contactLine("", "97339950016", false)).toBe("Phone \u2068+973 3995 0016\u2069");
    expect(contactLine(" ", null, true)).toBeNull();
  });
});

describe("the customer's words", () => {
  const hers = "ماشاءالله العباية جداً جميلة، صراحة حدها مريحة وباردة 😍";

  it("may be shortened, never changed", () => {
    expect(onlyShortens(hers, "ماشاءالله العباية جداً جميلة… مريحة وباردة")).toBe(true);
    expect(onlyShortens(hers, "العباية جميلة")).toBe(true);
    expect(onlyShortens(hers, "")).toBe(true);
    // Diacritics and punctuation do not count as a change.
    expect(onlyShortens(hers, "العبايةُ جميلةٌ!")).toBe(true);
    expect(onlyShortens(hers, "العباية جميلة جداً")).toBe(false);
    expect(onlyShortens(hers, "أفضل متجر في البحرين")).toBe(false);
  });

  it("keeps her words as written when the box holds anything else", () => {
    expect(storyComment(hers, "أفضل متجر")).toBe(hers);
    expect(storyComment(hers, "  العباية جميلة  ")).toBe("العباية جميلة");
    expect(storyComment(null, "")).toBe("");
  });

  it("is quoted with the marks of its own language", () => {
    expect(quoted("العباية جميلة")).toBe("«العباية جميلة»");
    expect(quoted("Beautiful abaya")).toBe("“Beautiful abaya”");
    expect(quoted("  ")).toBe("");
  });
});

describe("the order's pieces and photos", () => {
  const lines = [
    {
      description: "عباية | غُصن",
      products: {
        name: "عباية | غُصن",
        image_url: "https://media/a.jpg",
        media: ["https://media/a.jpg", { url: "https://media/a.mp4" }],
      },
    },
    { description: "شيلة", products: { name: "شيلة", name_en: "Shayla", image_url: null } },
  ];

  it("lists each photo and video once, with the piece it shows", () => {
    expect(orderStoryMedia(lines, "ar")).toEqual([
      { url: "https://media/a.jpg", type: "image", piece: "عباية غُصن" },
      { url: "https://media/a.mp4", type: "video", piece: "عباية غُصن" },
    ]);
  });

  it("names the order's piece only when it has one", () => {
    expect(onlyPiece(lines, "ar")).toBeNull();
    expect(onlyPiece(lines.slice(0, 1), "ar")).toBe("عباية غُصن");
    expect(onlyPiece(lines.slice(1), "en")).toBe("Shayla");
  });
});

describe("the layout", () => {
  const measureIn = () => (text: string) => text.length * 18;
  const base = {
    media: null,
    rating: 5,
    comment: "",
    details: ["عباية غُصن", "بعد الاستلام بيوم", "30 نوفمبر 2026"],
    highlights: ["جودة المنتج"],
    storeLine: "واحد من 11 تقييمًا",
    contact: "إنستقرام @pura.bh",
  };

  it("puts the facts on as few lines as fit, never a fact cut in two", () => {
    expect(factLines(["a", "b", "c"], 100, (t) => t.length * 10)).toEqual(["a · b · c"]);
    expect(factLines(["aaaa", "bbbb", "cc"], 110, (t) => t.length * 10)).toEqual([
      "aaaa · bbbb",
      "cc",
    ]);
  });

  it("gives the photo the room the words leave, and keeps everything above the foot", () => {
    const short = layoutStory({ ...base, media: {} as never, comment: "جميلة" }, measureIn, 0.75);
    const long = layoutStory(
      { ...base, media: {} as never, comment: "كلمة ".repeat(60) },
      measureIn,
      0.75,
    );
    expect(short.photo!.h).toBeGreaterThan(long.photo!.h);
    for (const layout of [short, long]) {
      expect(layout.photo!.y).toBeGreaterThanOrEqual(300);
      expect(layout.chipsY!).toBeLessThan(layout.ruleY!);
      expect(layout.contactY!).toBeLessThanOrEqual(1700);
    }
    expect(long.quote!.size).toBeLessThan(short.quote!.size);
  });
});
