import { describe, expect, it } from "vitest";
import {
  HOVER_INTENT_MS,
  HOVER_SCREEN_QUERY,
  cardHoverPointer,
  hoverPhoto,
  screenCanHover,
} from "../src/lib/card-hover";

const url = (name: string) => `https://media.boutq.store/${name}.jpg`;

describe("the photo a card shows on a rest", () => {
  it("is the first gallery picture that is not the cover", () => {
    const media = [
      { type: "image", url: url("front") },
      { type: "image", url: url("back") },
    ];
    expect(hoverPhoto(media, [], url("front"))).toBe(url("back"));
    // The cover was the gallery's second entry: the first one is the other photo.
    expect(hoverPhoto(media, [], url("back"))).toBe(url("front"));
  });

  it("skips a video's entry, and a picture with no type counts", () => {
    const media = [
      { type: "image", url: url("front") },
      { type: "video", url: "https://media.boutq.store/clip.mp4" },
      { url: url("side") },
    ];
    expect(hoverPhoto(media, [], url("front"))).toBe(url("side"));
  });

  it("falls back to a size's own picture, and is none with no other picture", () => {
    const sizes = [{ image_url: url("front") }, { image_url: url("black") }];
    expect(hoverPhoto([{ url: url("front") }], sizes, url("front"))).toBe(url("black"));
    expect(
      hoverPhoto([{ url: url("front") }], [{ image_url: url("front") }], url("front")),
    ).toBeNull();
    expect(hoverPhoto(null, null, null)).toBeNull();
  });
});

describe("who sees a card's hover", () => {
  it("is a mouse only, after a short rest", () => {
    expect(cardHoverPointer("mouse")).toBe(true);
    expect(cardHoverPointer("touch")).toBe(false);
    expect(cardHoverPointer("pen")).toBe(false);
    expect(HOVER_INTENT_MS).toBeGreaterThanOrEqual(80);
    expect(HOVER_INTENT_MS).toBeLessThanOrEqual(200);
  });

  it("fetches the second photo ahead only on a screen that can hover", () => {
    const asked: string[] = [];
    const laptop = (query: string) => (asked.push(query), { matches: true });
    expect(screenCanHover(laptop)).toBe(true);
    expect(asked).toEqual([HOVER_SCREEN_QUERY]);
    expect(screenCanHover(() => ({ matches: false }))).toBe(false);
    expect(screenCanHover(undefined)).toBe(false);
  });
});
