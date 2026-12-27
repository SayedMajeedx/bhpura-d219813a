/** Browser image slot hints that follow the actual storefront layouts, not generic viewport guesses. */
const WIDE_GRID = "(min-width: 1280px) 290px, (min-width: 1024px) 25vw";
const TABLET_GRID = "(min-width: 768px) 33vw";

export function gridPhotoSizes(mobileColumns: "1" | "2", withSidebar = false): string {
  const desktop = withSidebar ? "(min-width: 1280px) 320px, (min-width: 1024px) 25vw" : WIDE_GRID;
  return `${desktop}, ${TABLET_GRID}, ${mobileColumns === "1" ? "calc(100vw - 32px)" : "calc(50vw - 24px)"}`;
}

export const RAIL_PHOTO_SIZES = `${WIDE_GRID}, ${TABLET_GRID}, (min-width: 640px) 45vw, max(240px, 72vw)`;
export const RECENT_PHOTO_SIZES = "(min-width: 768px) 240px, (min-width: 640px) 220px, 180px";
export const PRODUCT_PHOTO_SIZES =
  "(min-width: 1024px) 410px, (min-width: 768px) 40vw, (min-width: 452px) 420px, calc(100vw - 32px)";
