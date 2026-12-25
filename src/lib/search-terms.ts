/**
 * How a shopper's search becomes the database's filters. Arabic is written several ways for
 * one word: alef with or without hamza or madda (ا أ إ آ ٱ), a closing ta marbuta or ha (ة ه),
 * and a closing ya or alef maqsura (ي ى), with or without diacritics and the tatweel. A search
 * once matched the name as one exact run of letters, so "عبايه" found no "عباية", and "abaya
 * black" no "Black Abaya".
 *
 * Each word is now looked for on its own (all of them must be found, in any order), its
 * diacritics dropped, and each of those letters matched by any of its forms: ILIKE's `_` stands
 * for one character, so "عبايه" asks for "عب_ي_" and finds both spellings. Only an alef varies
 * anywhere; ta marbuta and alef maqsura only close a word, so a ha or a ya inside one stays
 * itself (a wildcard there would match far more than was meant).
 */

/** Characters that mean something inside a PostgREST `or=(…)` filter or an ILIKE pattern. */
const FILTER_SYNTAX = /[%_,()\\"*]/g;

/** Harakat, tanween, shadda, sukun, superscript alef and the tatweel. */
const DIACRITICS = /[ً-ٰٟـ]/g;

/** Arabic-Indic and Persian digits: a catalogue stores sizes and codes in Western digits. */
const EASTERN_DIGITS = /[٠-٩۰-۹]/g;
const westernDigit = (digit: string) => String(digit.charCodeAt(0) % 16);

/** An alef in any of its forms, anywhere in a word. */
const ALEF = /[اأإآٱ]/g;
/** A closing ta marbuta or ha, or a closing ya or alef maqsura. */
const CLOSING_VARIANT = /[ةهيى]$/;

/** Words looked for at most: a pasted sentence still makes a bounded request. */
export const MAX_SEARCH_WORDS = 5;

/** The words of a search, cleaned of filter syntax and diacritics, each once. */
export function searchWords(term: string): string[] {
  const words = term
    .replace(FILTER_SYNTAX, " ")
    .replace(DIACRITICS, "")
    .replace(EASTERN_DIGITS, westernDigit)
    .split(/\s+/)
    .map((word) => word.trim())
    .filter(Boolean);
  return [...new Set(words.map((word) => word.toLowerCase()))].slice(0, MAX_SEARCH_WORDS);
}

/** One word as an ILIKE pattern that finds any of its Arabic spellings. */
export function wordPattern(word: string): string {
  return `%${word.replace(ALEF, "_").replace(CLOSING_VARIANT, "_")}%`;
}

/**
 * One `or` filter per word, over the columns given: chained, they ask that every word be found
 * in one of the columns. Empty for a search with nothing to look for.
 */
export function searchFilters(term: string, columns: readonly string[]): string[] {
  return searchWords(term).map((word) => {
    const pattern = wordPattern(word);
    return columns.map((column) => `${column}.ilike.${pattern}`).join(",");
  });
}

/** Harakat or a tatweel that may stand between two letters, in the database's expressions. */
const MARKS = "[ً-ٰٟـ]*";

const LETTER = /[\p{L}\p{N}]/u;

/**
 * One word as an expression the database matches (`imatch`) whatever diacritics the text carries:
 * ILIKE compares letter by letter, so "غصن" never found "غُصن". Anything but a letter or a digit
 * stands for any one character, so nothing typed can change what the expression means.
 */
export function wordRegex(word: string): string {
  const letters = [...word];
  if (!letters.some((letter) => LETTER.test(letter))) return "";
  return letters
    .map((letter, index) => {
      const last = index === letters.length - 1;
      if (!LETTER.test(letter)) return ".";
      if (/[اأإآٱ]/.test(letter)) return "[اأإآٱ]";
      if (last && /[ةه]/.test(letter)) return "[ةه]";
      if (last && /[ىي]/.test(letter)) return "[ىي]";
      return letter;
    })
    .join(MARKS);
}

/**
 * A phone number typed in a staff search, as an expression that finds it however it is kept: its
 * last eight digits, with any mark between them. Null for a text that is not a number, or one of
 * fewer than four digits.
 */
export function phoneRegex(query: string): string | null {
  const text = query.replace(EASTERN_DIGITS, westernDigit).trim();
  if (!/^[+\d\s().-]+$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  return digits.length < 4 ? null : [...digits.slice(-8)].join("[^0-9]*");
}

/** `searchFilters` with every word found through its diacritics. */
export function regexFilters(term: string, columns: readonly string[]): string[] {
  return searchWords(term)
    .map(wordRegex)
    .filter(Boolean)
    .map((regex) => columns.map((column) => `${column}.imatch."${regex}"`).join(","));
}

/** A word's closing ta marbuta or alef maqsura, before a space, a mark or the end. */
const CLOSING_TA = /ة(?=$|[^\p{L}\p{N}])/gu;
const CLOSING_YA = /ى(?=$|[^\p{L}\p{N}])/gu;

/**
 * Text as a search in the browser compares it (a list the screen already holds: the order
 * editor's products and customers, the inventory): lower case, no diacritics or tatweel, Western
 * digits, one alef, and a word's closing ة / ى read as ه / ي. The same reading as `wordPattern`,
 * for text that is not asked of the database.
 */
export function foldSearchText(text: string): string {
  return text
    .toLowerCase()
    .replace(DIACRITICS, "")
    .replace(EASTERN_DIGITS, westernDigit)
    .replace(ALEF, "ا")
    .replace(CLOSING_TA, "ه")
    .replace(CLOSING_YA, "ي");
}

/** Whether a number typed in a list's search is (part of) this phone, however either is written. */
export function matchesPhone(phone: string | null | undefined, query: string): boolean {
  const regex = phoneRegex(query);
  return regex !== null && new RegExp(regex).test(foldSearchText(phone ?? ""));
}

/**
 * Whether every word of a search is found in the text, in any order, however its Arabic is
 * written: "غصن" finds "عباية | غُصن", "غاله" finds "غالة", "٥٤" finds size 54. The admin's
 * searches once looked for the words exactly as typed, so a product whose name carries a
 * diacritic could not be found by its name.
 */
export function matchesSearch(text: string, query: string): boolean {
  const words = foldSearchText(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const folded = foldSearchText(text);
  return words.every((word) => folded.includes(word));
}
