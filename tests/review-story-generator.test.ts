import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STORY_HEIGHT,
  STORY_WIDTH,
  publicFirstName,
  reviewStoryFields,
  safeColor,
  storyColor,
  storyPalette,
  STORY_LOOKS,
  type ReviewScene,
} from "../src/features/review-story/lib/review-story";
import { reviewStory } from "../src/features/review-story/templates/review-story";
import { type OrderReviewAdminRow } from "../src/lib/order-reviews";
import { contrastRatio } from "../src/features/content-studio/lib/studio-styles";

// The customer review story, drawn by the content studio's engine. jsdom has
// no canvas: record what the story would draw instead.
let drawnText: string[] = [];
let scales: Array<[number, number]> = [];

function fakeContext() {
  const noop = () => undefined;
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "fillText") return (text: string) => drawnText.push(String(text));
        if (prop === "scale") return (x: number, y: number) => scales.push([x, y]);
        if (prop === "measureText") return (text: string) => ({ width: String(text).length * 20 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") {
          return () => ({ addColorStop: noop });
        }
        return noop;
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
}

beforeEach(() => {
  drawnText = [];
  scales = [];
  // The story's cached background is painted on its own canvas.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => fakeContext());
});
afterEach(() => vi.restoreAllMocks());

const review: OrderReviewAdminRow = {
  review_id: "r1",
  request_id: "q1",
  order_id: "o1",
  invoice_number: 1042,
  customer_name: "Fatima Al-Mansoor",
  customer_phone: "97339001122",
  rating: 5,
  highlights: ["quality", "delivery"],
  comment: "Beautiful abaya, fast delivery",
  reward_code: "THANKU10",
  reviewed_at: "2026-09-20T10:00:00Z",
  request_sent_at: null,
};

type Choices = Parameters<typeof reviewStoryFields>[0];

const ALL = { name: true, piece: true, when: true, highlights: true, store: true, contact: false };

const scene = (choices: Partial<Choices> = {}, extra: Partial<ReviewScene> = {}): ReviewScene => ({
  width: STORY_WIDTH,
  height: STORY_HEIGHT,
  media: null,
  look: "paper",
  lang: "en",
  primary: "#330a0a",
  brandName: "Pura",
  logo: null,
  ...reviewStoryFields({
    review,
    comment: review.comment ?? "",
    isAr: false,
    brandName: "Pura",
    show: ALL,
    piece: "Abaya Ghusn",
    receivedAt: "2026-09-17T09:00:00Z",
    storeReviews: { total: 11, average: 5 },
    brandPhone: "",
    brandInstagram: "",
    ...choices,
  }),
  ...extra,
});

/** Draws the finished story (every layer in) and returns the text drawn. */
const draw = (story: ReviewScene, t = reviewStory.duration - 1) => {
  drawnText = [];
  reviewStory.render(fakeContext(), t, story);
  return drawnText.join("\n");
};

describe("customer review story", () => {
  it("lays out a full-resolution Instagram story, scaled to any preview size", () => {
    expect([STORY_WIDTH, STORY_HEIGHT]).toEqual([1080, 1920]);
    draw(scene());
    expect(scales[0]).toEqual([1, 1]);
    scales = [];
    draw(scene({}, { width: 540, height: 960 }));
    expect(scales[0]).toEqual([0.5, 0.5]);
  });

  it("quotes the customer's own words, signed with the first name only", () => {
    const text = draw(scene());
    expect(text).toMatch(/“Beautiful abaya, fast delivery”/);
    expect(text).toContain("Fatima");
    expect(text).not.toContain("Al-Mansoor");
    expect(text).toMatch(/Product quality/);
    expect(publicFirstName("  Fatima Al-Mansoor ")).toBe("Fatima");
  });

  it("states what makes it believable: the piece, when it was written and the store's real count", () => {
    const text = draw(scene());
    // On as few lines as fit: the test's measure is wide, so they take two.
    expect(text).toMatch(/Abaya Ghusn · 3 days after it arrived\n20 September 2026/);
    expect(text).toContain("One of 11 reviews at \u2068Pura\u2069 · 5.0 out of 5 on average");
  });

  it("never writes words the customer did not write", () => {
    const silent = { ...review, comment: null };
    const fields = reviewStoryFields({
      review: silent,
      comment: "",
      isAr: true,
      brandName: "بيورا",
      show: ALL,
      piece: null,
      receivedAt: null,
      storeReviews: null,
      brandPhone: "",
      brandInstagram: "",
    });
    expect(fields.comment).toBe("");
    // A merchant's rewrite is not used; only a shortening is.
    expect(scene({ comment: "Best shop in Bahrain" }).comment).toBe(review.comment);
    expect(scene({ comment: "Beautiful abaya…" }).comment).toBe("Beautiful abaya…");
  });

  it("draws no stars for a rating that is not one, and outlines the stars not given", () => {
    expect(scene({ review: { ...review, rating: Number.NaN } }).rating).toBe(0);
    expect(scene({ review: { ...review, rating: 4 } }).rating).toBe(4);
  });

  it("never draws private order and reward details, in any look", () => {
    for (const look of STORY_LOOKS) {
      const text = draw(
        scene({ show: { ...ALL, contact: true }, brandInstagram: "@pura.bh" }, { look }),
      );
      expect(text).not.toContain("1042");
      expect(text).not.toContain("97339001122");
      expect(text).not.toContain("THANKU10");
    }
  });

  it("signs as one of the store's customers when the merchant hides the name", () => {
    const text = draw(
      scene({ show: { ...ALL, name: false, highlights: false, piece: false, when: false } }),
    );
    expect(text).not.toContain("Fatima");
    expect(text).toContain("A Pura customer");
    expect(text).not.toMatch(/Product quality|Abaya Ghusn|September/);
    expect(text).not.toMatch(/verified/i);
  });

  it("shows the store's own contacts only when asked, in the story's language", () => {
    expect(draw(scene())).not.toContain("Instagram");
    const fields = scene({
      show: { ...ALL, contact: true },
      brandInstagram: " @pura.bh ",
      brandPhone: "+973 39950016",
      isAr: true,
    });
    expect(fields.contact).toBe(
      "إنستقرام \u2068@pura.bh\u2069   ·   هاتف \u2068+973 3995 0016\u2069",
    );
  });

  it("keeps the night look's words readable on the store's own colour", () => {
    for (const colour of ["#330a0a", "#f5d0e0", "#1d4ed8", "#ffd400"]) {
      const night = storyPalette("night", colour);
      expect(contrastRatio(night.ink, night.ground[0])).toBeGreaterThanOrEqual(9);
      expect(contrastRatio(night.muted, night.ground[1])).toBeGreaterThanOrEqual(4.5);
    }
    for (const look of ["paper", "white"] as const) {
      const light = storyPalette(look, "#330a0a");
      expect(contrastRatio(light.muted, light.ground[1])).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(light.metal, light.ground[1])).toBeGreaterThanOrEqual(3);
    }
  });

  it("takes every store's colour from its own settings, never from its name", () => {
    // Pura's storefront wears #330a0a, so its story keeps the maroon it always had.
    expect(storyColor({ accent: "#330a0a", background: null, text: "#0a0a0a" })).toBe("#330a0a");
    expect(storyColor({ accent: "#112233", background: null, text: null })).toBe("#112233");
    expect(storyColor({ accent: null, background: null, text: null })).toBe("#330a0a");
  });

  it("keeps the name, contact and badge readable on the story's light grounds", () => {
    // Too light to read: the storefront's own text colour takes over.
    expect(storyColor({ accent: "#a0738d", background: "#ffffff", text: "#1e1b4b" })).toBe(
      "#1e1b4b",
    );
    // Nothing else reads: the colour is deepened until it does.
    for (const accent of ["#ffd400", "#f5d0e0", "#a0738d"]) {
      const ink = storyColor({ accent, background: null, text: null });
      expect(contrastRatio(ink, "#cfc0b0")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(ink, "#ffffff")).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("falls back to a safe colour for anything that is not one", () => {
    expect(safeColor("#AbCdEf")).toBe("#AbCdEf");
    expect(safeColor("red")).toBe("#330a0a");
    expect(safeColor(null)).toBe("#330a0a");
  });
});
