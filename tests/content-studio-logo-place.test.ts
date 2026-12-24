import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { brandMarkBox, drawBrandMark } from "../src/features/content-studio/engine/brand-mark";
import type { BrandKit, FormatKey, SceneData } from "../src/features/content-studio/engine/scene";
import { ENGINE_TEMPLATES } from "../src/features/content-studio/templates";

// A larger logo on a post (the owner's report of 2026-12-24): grown from its middle, it rose to the
// top edge of the post while its side stayed 80 in, and could reach what is set under it.

const SIZES: Record<FormatKey, [number, number]> = {
  story: [1080, 1920],
  portrait: [1080, 1350],
  square: [1080, 1080],
};
const SCALES = [0.6, 1, 1.6, 2.2];
const picture = (width: number, height: number) =>
  ({ width, height }) as unknown as HTMLCanvasElement;

const kit = (logo: HTMLCanvasElement | null, logoScale: number): BrandKit => ({
  name: "Pura",
  logo,
  logoScale,
  logoTint: "original",
  handle: "@pura.bh",
  contact: "+973 3300 0000",
  palette: { ground: "#f3ede7", ink: "#330a0a", accent: "#9c6f4c", muted: "#b9a7a2" },
});

/** What the page can read of a picture: jsdom draws nothing, so nothing unless a test says. */
const readable = vi.fn<() => unknown>(() => null);
beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(readable as never);
});
afterEach(() => {
  readable.mockReset().mockReturnValue(null);
  vi.restoreAllMocks();
});

type Rect = { left: number; top: number; right: number; bottom: number };

/** Draws one frame and gives back where the logo and each line of text landed. */
function drawn(templateIndex: number, format: FormatKey, logo: HTMLCanvasElement, scale: number) {
  const template = ENGINE_TEMPLATES[templateIndex];
  const logos: Rect[] = [];
  const texts: Array<Rect & { text: string }> = [];
  const state: Record<string, unknown> = { font: "400 40px x", textAlign: "left", globalAlpha: 1 };
  const stack: Array<Record<string, unknown>> = [];
  const widthOf = (text: string) =>
    text.length * parseFloat(/([\d.]+)px/.exec(String(state.font))?.[1] ?? "40") * 0.45;
  const ctx = new Proxy(
    {},
    {
      get(_target, key) {
        if (key === "drawImage")
          return (image: unknown, ...a: number[]) => {
            if (image !== logo) return;
            logos.push({ left: a[0], top: a[1], right: a[0] + a[2], bottom: a[1] + a[3] });
          };
        if (key === "fillText")
          return (text: string, x: number, y: number) => {
            if (Number(state.globalAlpha) < 0.05) return;
            const w = widthOf(text);
            const align = state.textAlign;
            const left = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
            texts.push({ text, left, right: left + w, top: y, bottom: y });
          };
        if (key === "measureText") return (text: string) => ({ width: widthOf(String(text)) });
        if (key === "save") return () => stack.push({ ...state });
        if (key === "restore") return () => Object.assign(state, stack.pop() ?? {});
        if (key === "getTransform") return () => ({ a: 1, b: 0 });
        if (key === "createLinearGradient" || key === "createRadialGradient")
          return () => ({ addColorStop: () => undefined });
        if (typeof key === "string" && key in state) return state[key];
        return () => undefined;
      },
      set(_target, key, value) {
        state[String(key)] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  const [width, height] = SIZES[format];
  const scene: SceneData = {
    width,
    height,
    format,
    lang: "ar",
    brand: kit(logo, scale),
    productName: "سَبيكة",
    headline: "سَبيكة",
    body: "أناقة هادئة بتفاصيلها",
    price: "21.000 د.ب.",
    originalPrice: "30.000 د.ب.",
    priceAmount: "21.000",
    originalAmount: "30.000",
    currencyLabel: "د.ب.",
    issueLabel: "ديسمبر 2026",
    discountPercent: 30,
    media: null,
    options: null,
    collection: [
      { name: "عباية وتر", price: "30.000 د.ب.", media: null },
      { name: "عباية غصن", price: "25.000 د.ب.", media: null },
    ],
    detail: { x: 0.5, y: 0.42, label: "ألماس كريب", note: "مناسبات" },
    occasion: {
      id: "eid-al-fitr",
      eyebrow: "1448 هـ",
      greeting: "عيد فطر مبارك",
      message: "عساكم من عوّاده",
      offer: "",
    },
  };
  for (const t of [template.duration * 0.55, template.duration - 1]) template.render(ctx, t, scene);
  return { logos, texts, width, height };
}

describe("a mark at the head of a post", () => {
  const place = { x: 1000, y: 67, u: 1, align: "right" as const };

  it("keeps its top as it grows, clear of the edge, and says how far it pushes what is under it", () => {
    const logo = picture(200, 100);
    const small = brandMarkBox(kit(logo, 1), place);
    const large = brandMarkBox(kit(logo, 2.2), place);
    expect(large.top).toBe(small.top);
    expect(small.top).toBeGreaterThanOrEqual(60);
    expect(large.bottom - large.top).toBeCloseTo(56 * 2.2);
    expect(large.middle).toBeCloseTo(large.top + (56 * 2.2) / 2);
    expect(large.push - small.push).toBeCloseTo(56 * 1.2);
  });

  it("stands the mark itself on the margin, not its file's see-through edge", () => {
    // A 200 x 100 file whose mark fills the middle half of each side.
    const data = new Uint8ClampedArray(200 * 100 * 4);
    for (let y = 25; y < 75; y++) for (let x = 50; x < 150; x++) data[(y * 200 + x) * 4 + 3] = 255;
    readable.mockReturnValue({ drawImage: () => undefined, getImageData: () => ({ data }) });
    const logo = picture(200, 100);
    const drawImage = vi.fn();
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      drawImage,
    } as unknown as CanvasRenderingContext2D;
    const box = drawBrandMark(ctx, kit(logo, 2), { ...place, onPhoto: true, ink: "#330a0a" });
    // The file is drawn 224 x 112; its mark is 112 x 56 inside it.
    const [, left, top, w, h] = drawImage.mock.calls[0];
    expect([w, h]).toEqual([224, 112]);
    expect(left + w * 0.75).toBeCloseTo(place.x);
    expect(top + h * 0.25).toBeCloseTo(box.top);
    expect(box.bottom - box.top).toBeCloseTo(56);
  });

  it("stops a very wide logo before it runs across the post", () => {
    const wide = brandMarkBox(kit(picture(1000, 100), 2.2), place);
    // 10:1 and never wider than 560: 56 tall.
    expect(wide.bottom - wide.top).toBeCloseTo(56);
  });
});

describe("the logo on every template", () => {
  for (const [index, template] of ENGINE_TEMPLATES.entries()) {
    it(`stands clear of the edges and of the words at every size: ${template.id}`, () => {
      for (const format of Object.keys(SIZES) as FormatKey[]) {
        for (const logo of [picture(200, 100), picture(600, 100), picture(100, 100)]) {
          for (const scale of SCALES) {
            const { logos, texts, width, height } = drawn(index, format, logo, scale);
            const at = `${format} at ${scale}, ${logo.width}:${logo.height}`;
            expect(logos.length, at).toBeGreaterThan(0);
            for (const mark of logos) {
              expect(mark.top, at).toBeGreaterThanOrEqual(49);
              expect(mark.left, at).toBeGreaterThanOrEqual(39);
              expect(mark.right, at).toBeLessThanOrEqual(width - 39);
              expect(mark.bottom, at).toBeLessThanOrEqual(height);
              const under = texts.filter(
                (line) =>
                  line.top > mark.top &&
                  line.top < mark.bottom &&
                  line.left < mark.right &&
                  line.right > mark.left,
              );
              expect(
                under.map((line) => line.text),
                at,
              ).toEqual([]);
            }
          }
        }
      }
    });
  }
});
