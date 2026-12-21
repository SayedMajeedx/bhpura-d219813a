import React from "react";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CARD_PHOTO_LIMIT,
  PEEK_KEY,
  cardPhotos,
  claimCardPeek,
  noteCardSwiped,
  photosToDraw,
  resetCardPeek,
  slideAt,
} from "../src/lib/card-photos";
import { hoverPhoto } from "../src/lib/card-hover";
import {
  PRODUCT_PHOTO_TRANSITION,
  nameTappedPhoto,
  productPhotoStyle,
  tappedPhotoFor,
} from "../src/lib/motion/view-transition";
import { ProductGallery } from "../src/features/product-page/components/ProductGallery";
import type { PdpMediaItem } from "../src/features/product-page/types";

// A phone swipes a product card's photos (the owner's request of 2026-12-12): which photos, which
// one a swipe shows, what is fetched when, the one-time hint, and the product page opening on the
// photo that was shown. The card itself is rendered in tests/card-swipe.test.tsx.

const url = (name: string) => `https://media.boutq.store/${name}.jpg`;

describe("a card's photos", () => {
  it("are its cover, its gallery's pictures, then its sizes' own pictures, each once", () => {
    const media = [
      { type: "image", url: url("front") },
      { type: "video", url: "https://media.boutq.store/clip.mp4" },
      { url: url("side") },
      { type: "image", url: url("back") },
    ];
    const sizes = [{ image_url: url("side") }, { image_url: url("black") }, { image_url: null }];
    expect(cardPhotos(media, sizes, url("front"))).toEqual([
      url("front"),
      url("side"),
      url("back"),
      url("black"),
    ]);
  });

  it("start with the cover wherever it sits in the gallery, and stop at the limit", () => {
    const media = ["a", "b", "c", "d", "e", "f", "g"].map((name) => ({ url: url(name) }));
    const photos = cardPhotos(media, [], url("c"));
    expect(photos[0]).toBe(url("c"));
    expect(photos).toHaveLength(CARD_PHOTO_LIMIT);
    expect(new Set(photos).size).toBe(photos.length);
  });

  it("are none without a cover, and the laptop's second photo is the same second photo", () => {
    expect(cardPhotos([{ url: url("front") }], [], null)).toEqual([]);
    const media = [{ url: url("front") }, { url: url("back") }];
    expect(hoverPhoto(media, [], url("front"))).toBe(cardPhotos(media, [], url("front"))[1]);
    expect(hoverPhoto([{ url: url("front") }], [], url("front"))).toBeNull();
  });
});

describe("which photo a swipe shows", () => {
  it("is the nearest whole photo, from either reading direction", () => {
    expect(slideAt(0, 180, 3)).toBe(0);
    expect(slideAt(100, 180, 3)).toBe(1);
    expect(slideAt(360, 180, 3)).toBe(2);
    // A right-to-left track scrolls below zero.
    expect(slideAt(-180, 180, 3)).toBe(1);
    expect(slideAt(-170, 180, 3)).toBe(1);
  });

  it("never points past the photos, and is the first while the track has no width", () => {
    expect(slideAt(900, 180, 3)).toBe(2);
    expect(slideAt(200, 0, 3)).toBe(0);
    expect(slideAt(200, 180, 1)).toBe(0);
  });
});

describe("what a card fetches", () => {
  it("draws its first photo with the page, the second once seen and idle, then one ahead", () => {
    expect(photosToDraw(1, true, null)).toBe(1);
    expect(photosToDraw(4, false, null)).toBe(1);
    expect(photosToDraw(4, true, null)).toBe(2);
    // A swipe began before the browser was idle: the next photo comes at once.
    expect(photosToDraw(4, false, 0)).toBe(2);
    expect(photosToDraw(4, true, 1)).toBe(3);
    expect(photosToDraw(4, true, 3)).toBe(4);
    expect(photosToDraw(0, true, null)).toBe(0);
  });
});

describe("the hint that a card's photos swipe", () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
  };
  beforeEach(() => resetCardPeek());
  afterEach(() => resetCardPeek());

  it("is given to one card, once a visit", () => {
    const visit = storage();
    expect(claimCardPeek(visit, false)).toBe(true);
    expect(visit.getItem(PEEK_KEY)).toBe("1");
    expect(claimCardPeek(visit, false)).toBe(false);
    // The next page of the same visit.
    resetCardPeek();
    expect(claimCardPeek(visit, false)).toBe(false);
  });

  it("is never given once the shopper swiped, or asked for less motion", () => {
    noteCardSwiped();
    expect(claimCardPeek(storage(), false)).toBe(false);
    resetCardPeek();
    expect(claimCardPeek(storage(), true)).toBe(false);
  });

  it("still works in a browser that keeps nothing", () => {
    const refusing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => undefined,
    };
    expect(claimCardPeek(refusing, false)).toBe(true);
    expect(claimCardPeek(null, false)).toBe(false);
  });
});

describe("the product page opens on the photo the card showed", () => {
  const card = () => {
    const link = document.createElement("a");
    link.innerHTML = `
      <img data-photo-url="${url("front")}" data-current-photo="false" />
      <img data-photo-url="${url("back")}" data-current-photo="true" />`;
    return link;
  };

  it("names and keeps the photo shown, for that product, for a few seconds", () => {
    vi.useFakeTimers();
    const tapped = card();
    nameTappedPhoto(tapped, "p1", 1000);
    expect(tapped.querySelectorAll("img")[1].style.viewTransitionName).toBe("product-img-p1");
    expect(tapped.querySelectorAll("img")[0].style.viewTransitionName).toBe("");
    expect(tappedPhotoFor("p1", 1500)).toBe(url("back"));
    // Read again by a second drawing of the page as it opens.
    expect(tappedPhotoFor("p1", 1600)).toBe(url("back"));
    expect(tappedPhotoFor("p2", 1500)).toBeNull();
    // A tap that went nowhere is forgotten.
    expect(tappedPhotoFor("p1", 9000)).toBeNull();
    vi.useRealTimers();
  });

  it("turns the gallery to that photo as it opens, and leaves it alone with none", () => {
    const media = [
      { type: "image", url: url("front") },
      { type: "image", url: url("back") },
    ] as PdpMediaItem[];
    const gallery = (setMediaIdx: (index: number) => void) =>
      render(
        <ProductGallery
          displayName="Linen Abaya"
          galleryRatioClass="aspect-[3/4]"
          galleryTouchStartX={{ current: null }}
          media={media}
          mediaIdx={0}
          primary="rgb(51, 10, 10)"
          product={{ id: "p1" } as never}
          setMediaIdx={setMediaIdx as never}
          settings={{} as never}
          t={((_ar: string, en: string) => en) as never}
        />,
      );
    vi.useFakeTimers();
    nameTappedPhoto(card(), "p1");
    vi.useRealTimers();
    const turned = vi.fn();
    const { rerender } = gallery(turned);
    expect(turned).toHaveBeenCalledWith(1);
    // Drawn again with the same product: it does not move the gallery a second time.
    turned.mockClear();
    rerender(
      <ProductGallery
        displayName="Linen Abaya"
        galleryRatioClass="aspect-[3/4]"
        galleryTouchStartX={{ current: null }}
        media={[...media]}
        mediaIdx={0}
        primary="rgb(51, 10, 10)"
        product={{ id: "p1" } as never}
        setMediaIdx={turned as never}
        settings={{} as never}
        t={((_ar: string, en: string) => en) as never}
      />,
    );
    expect(turned).not.toHaveBeenCalled();
    // Another product's page is not turned by this tap.
    const untouched = vi.fn();
    render(
      <ProductGallery
        displayName="Silk Abaya"
        galleryRatioClass="aspect-[3/4]"
        galleryTouchStartX={{ current: null }}
        media={media}
        mediaIdx={0}
        primary="rgb(51, 10, 10)"
        product={{ id: "p2" } as never}
        setMediaIdx={untouched as never}
        settings={{} as never}
        t={((_ar: string, en: string) => en) as never}
      />,
    );
    expect(untouched).not.toHaveBeenCalled();
  });
});

describe("the photo's move from its card to its page", () => {
  it("names and classes the page's photo, so its crop is kept as its frame changes shape", () => {
    expect(productPhotoStyle("p 1")).toEqual({
      viewTransitionName: "product-img-p_1",
      viewTransitionClass: PRODUCT_PHOTO_TRANSITION,
    });
  });
});
