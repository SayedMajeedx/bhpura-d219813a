/** A part of a picture, as fractions of it. */
export type InkBounds = { x: number; y: number; w: number; h: number };

/** The rows and columns a picture's mark fills (alpha above a whisper), as fractions of it. */
export function inkBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): InkBounds | null {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0 || y1 < y0) return null;
  return {
    x: x0 / width,
    y: y0 / height,
    w: (x1 - x0 + 1) / width,
    h: (y1 - y0 + 1) / height,
  };
}
