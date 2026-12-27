import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import {
  gridPhotoSizes,
  RAIL_PHOTO_SIZES,
  RECENT_PHOTO_SIZES,
  PRODUCT_PHOTO_SIZES,
} from "../src/lib/storefront-image-sizes";
import { allowSpeculativePhoto } from "../src/components/storefront/use-seen-idle";
import { ResponsiveImage } from "../src/components/responsive-media";
import { staticImports, closure } from "../scripts/storefront-bundle-budget.mjs";

describe("storefront image delivery", () => {
  it("uses the actual mobile column count and bounds desktop slots", () => {
    expect(gridPhotoSizes("1")).toContain("calc(100vw - 32px)");
    expect(gridPhotoSizes("2")).toContain("calc(50vw - 24px)");
    expect(gridPhotoSizes("2", true)).toContain("320px");
    expect(RAIL_PHOTO_SIZES).toContain("72vw");
    expect(RECENT_PHOTO_SIZES).toContain("180px");
    expect(PRODUCT_PHOTO_SIZES).toContain("420px");
  });

  it("keeps original images intact while providing responsive candidates", () => {
    const src = "https://media.boutq.store/brand/photo.jpg";
    const { container } = render(
      <ResponsiveImage
        src={src}
        alt="Product"
        sizes={RAIL_PHOTO_SIZES}
        preset="card"
        quality={78}
      />,
    );
    const image = container.querySelector("img")!;
    expect(image.getAttribute("sizes")).toBe(RAIL_PHOTO_SIZES);
    expect(image.getAttribute("srcset")).toContain("quality=78");
    expect(image.getAttribute("srcset")).toContain(src);
    expect(image.getAttribute("loading")).toBe("lazy");
  });

  it("does not speculate on slow or data-saving connections", () => {
    expect(allowSpeculativePhoto()).toBe(true);
    expect(allowSpeculativePhoto({ effectiveType: "4g" })).toBe(true);
    expect(allowSpeculativePhoto({ effectiveType: "4g", saveData: true })).toBe(false);
    for (const effectiveType of ["slow-2g", "2g", "3g"]) {
      expect(allowSpeculativePhoto({ effectiveType })).toBe(false);
    }
  });
});

describe("static bundle measurement", () => {
  it("counts static imports and reexports but not dynamically loaded tools", () => {
    expect(
      staticImports('import "./a.js"; export { x } from "./b.js"; import("./late.js");'),
    ).toEqual(["a.js", "b.js"]);
    const files = new Map([
      ["a.js", { imports: ["b.js"] }],
      ["b.js", { imports: ["a.js"] }],
      ["late.js", { imports: [] }],
    ]);
    expect(closure(["a.js", "b.js"], files)).toEqual(["a.js", "b.js"]);
    expect(() => closure(["missing.js"], files)).toThrow("Missing static client chunk");
  });
});
