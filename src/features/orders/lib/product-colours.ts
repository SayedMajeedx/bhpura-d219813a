/**
 * The colours a product is made in: every colour its sizes carry, sold out or not, in its own
 * order, each once however it is spelt. A piece made to order is cut in any of them; order
 * PL1114 wrote "Dark Purple" in the workshop notes, and its line carried no colour.
 */
export function productColours(variants: ReadonlyArray<{ color?: string | null }>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of variants) {
    const colour = (v.color ?? "").trim();
    const key = colour.toLowerCase();
    if (!colour || seen.has(key)) continue;
    seen.add(key);
    out.push(colour);
  }
  return out;
}
