/** Keep pasted text and deep-link queries bounded before indexing, regex filters or caching. */
export const MAX_STOREFRONT_SEARCH_LENGTH = 120;

export function normalizeStorefrontQuery(value: unknown): string {
  return typeof value === "string"
    ? [...value.trim()].slice(0, MAX_STOREFRONT_SEARCH_LENGTH).join("").trim()
    : "";
}

/** Single-letter sizes and numeric sizes are meaningful even in instant search. */
export function canInstantSearch(value: string): boolean {
  const term = normalizeStorefrontQuery(value);
  return term.length >= 2 || /^(s|m|l|[0-9\u0660-\u0669\u06f0-\u06f9])$/i.test(term);
}
