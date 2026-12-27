import { VERTICAL_PLURALS } from "@/lib/addons/search-plurals";
import { occasionLabel } from "@/lib/product-occasion";
import {
  availabilityOf,
  variantSellable,
  type AvailabilityProduct,
} from "@/lib/product-availability";
import { foldSearchText } from "@/lib/search-terms";
import { translateOptionValue } from "@/lib/variant-i18n";
import { normalizeStorefrontQuery } from "@/lib/storefront-search-query";

/**
 * What a shopper's search finds. The database looked for the letters typed inside a name, so
 * "عبايات سوداء" found nothing among black abayas, "silk" nothing among pieces filed as حرير, a
 * name kept with its diacritics (غُصن) was never found by its own letters, and one slip of a
 * finger emptied the page.
 *
 * The store's catalogue is read once as a light index (names, category, colours, fabrics, sizes,
 * occasion) and searched here: each value in both languages through the option lexicon, a word
 * read by its forms (with or without its article, plural or not, a colour in the feminine), a
 * size matched whole, and a spelling slip forgiven only for a word that is found nowhere. When no
 * piece has every word, the closest are given and the page says so.
 */
export type SearchProduct = AvailabilityProduct & {
  id: string;
  name: string;
  name_ar: string | null;
  name_en: string | null;
  category: string | null;
  fabric_type: string | null;
  occasion: string | null;
  product_variants: Array<{
    size: string | null;
    color: string | null;
    fabric: string | null;
    stock_main: number | null;
    stock_incubator: number | null;
  }>;
};

export type SearchCategory = { slug: string; name_ar: string | null; name_en: string | null };

/** `all`: every word was found in each piece. `closest`: some were, the nearest pieces first. */
export type SearchMatch = "all" | "closest";
export type SearchOutcome = { ids: string[]; match: SearchMatch; conflictedIds?: string[] };

/** A search's words that say nothing about the piece. */
const FILLER = new Set(
  (
    "في من مع على الي عن او و لي ابي ابغي ابغا اريد لون بلون مقاس بمقاس قياس حجم " +
    "the a an for with and or of in on size sizes colour color i want"
  ).split(" "),
);

/** A colour said of a feminine piece ("عباية سوداء"), as the catalogue keeps it ("أسود"). */
const FEMININE_COLOURS: Record<string, string> = {
  سوداء: "اسود",
  سودا: "اسود",
  سوده: "اسود",
  بيضاء: "ابيض",
  بيضا: "ابيض",
  بيضه: "ابيض",
  حمراء: "احمر",
  حمرا: "احمر",
  حمره: "احمر",
  خضراء: "اخضر",
  خضرا: "اخضر",
  خضره: "اخضر",
  زرقاء: "ازرق",
  زرقا: "ازرق",
  زرقه: "ازرق",
  صفراء: "اصفر",
  صفرا: "اصفر",
  صفره: "اصفر",
};

/** Plurals Arabic does not make with an ending, as they are typed in a shop. */
const BROKEN_PLURALS: Record<string, string> = {
  ...VERTICAL_PLURALS,
  فساتين: "فستان",
  اطقم: "طقم",
  اقمشه: "قماش",
  هدايا: "هديه",
  عطور: "عطر",
  خواتم: "خاتم",
  اساور: "اسواره",
  سلاسل: "سلسله",
  شنط: "شنطه",
  حقائب: "حقيبه",
  احذيه: "حذاء",
  قمصان: "قميص",
  كعكات: "كعكه",
  شموع: "شمعه",
  ورود: "ورده",
};

const LETTERS = /[^\p{L}\p{N}]+/u;
const ARABIC = /[\u0600-\u06ff]/;
const NUMBER = /^\d+$/;
const LETTER_SIZE = /^(xxs|xs|s|m|l|xl|\d?xxl|xxxl|\dxl)$/;

/** A text's words as the search compares them. */
function wordsOf(text: string | null | undefined): string[] {
  return foldSearchText(text ?? "")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .split(LETTERS)
    .filter(Boolean);
}

/** The ways one word may be written: itself first, then without its article and in the singular. */
export function wordForms(word: string): string[] {
  const forms = [word];
  const add = (form: string | undefined) => {
    if (form && form.length >= 2 && !forms.includes(form)) forms.push(form);
  };
  if (ARABIC.test(word)) {
    const bare = /^(?:وال|بال|لل|ال)(.{3,})$/.exec(word)?.[1];
    add(bare);
    for (const form of [...forms]) {
      add(FEMININE_COLOURS[form]);
      add(BROKEN_PLURALS[form]);
      if (form.length >= 5 && form.endsWith("ات")) {
        add(`${form.slice(0, -2)}ه`);
        add(form.slice(0, -2));
      }
    }
  } else if (word.length >= 4 && word.endsWith("s") && !word.endsWith("ss")) {
    if (word.endsWith("ies")) add(`${word.slice(0, -3)}y`);
    if (/(?:s|x|ch|sh)es$/.test(word)) add(word.slice(0, -2));
    add(word.slice(0, -1));
  }
  return forms;
}

type Field = { weight: number; words: Set<string> };
type Choice = { fields: Field[]; sizes: Set<string>; ready: boolean; sellable: boolean };
type Entry = {
  id: string;
  fields: Field[];
  choices: Choice[];
  sellable: boolean;
};

export type SearchIndex = { entries: Entry[]; vocabulary: Set<string> };

/** Both languages' words of a value the store may have written in one. */
function bothLanguages(value: string | null | undefined): string[] {
  if (!value?.trim()) return [];
  return [value, translateOptionValue(value, "ar"), translateOptionValue(value, "en")].flatMap(
    wordsOf,
  );
}

const field = (weight: number, words: string[]): Field => ({
  weight,
  words: new Set(words.flatMap(wordForms)),
});

export function buildSearchIndex(
  products: readonly SearchProduct[],
  categories: readonly SearchCategory[] = [],
): SearchIndex {
  const categoryOf = new Map(categories.map((c) => [c.slug, c]));
  const vocabulary = new Set<string>();
  const entries = products.map((product): Entry => {
    const variants = product.product_variants ?? [];
    const category = product.category ? categoryOf.get(product.category) : undefined;
    const fields = [
      field(10, [product.name, product.name_ar, product.name_en].flatMap(wordsOf)),
      field(
        5,
        [product.category?.replace(/-/g, " "), category?.name_ar, category?.name_en].flatMap(
          wordsOf,
        ),
      ),
      field(5, bothLanguages(product.fabric_type)),
      field(4, [
        ...bothLanguages(product.occasion),
        ...wordsOf(occasionLabel(product.occasion, "ar")),
        ...wordsOf(occasionLabel(product.occasion, "en")),
      ]),
    ];
    const choices = variants.map((variant): Choice => ({
      fields: [field(6, bothLanguages(variant.color)), field(5, bothLanguages(variant.fabric))],
      sizes: new Set(wordsOf(variant.size)),
      ready:
        variantSellable(product, variant) &&
        (variant.stock_main ?? 0) + (variant.stock_incubator ?? 0) > 0,
      sellable: variantSellable(product, variant),
    }));
    for (const { words } of [...fields, ...choices.flatMap((choice) => choice.fields)]) {
      for (const word of words) vocabulary.add(word);
    }
    return {
      id: product.id,
      fields,
      choices,
      sellable: availabilityOf(product, variants).sellable,
    };
  });
  return { entries, vocabulary };
}

/** How far two words are apart: letters added, dropped, changed or swapped, up to `limit`. */
export function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], before[j - 2] + 1);
      }
    }
    if (Math.min(...row) > limit) return limit + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

/** How well a word answers one that was asked: whole, its beginning, or inside it. */
function closeness(asked: readonly string[], words: ReadonlySet<string>): number {
  if (words.has(asked[0])) return 1;
  if (asked.some((form) => words.has(form))) return 0.95;
  let best = 0;
  for (const form of asked) {
    if (form.length < 2) continue;
    for (const word of words) {
      if (word.startsWith(form)) best = Math.max(best, 0.7);
      else if (form.length >= 3 && word.includes(form)) best = Math.max(best, 0.4);
    }
  }
  return best;
}

type Asked = { forms: string[]; size: string | null; factor: number };

/** The words asked for, a slip of the finger put right when a word is found nowhere. */
function askedWords(query: string, index: SearchIndex): Asked[] {
  const all = [...new Set(wordsOf(normalizeStorefrontQuery(query)))];
  const telling = all.filter((word) => !FILLER.has(word));
  return (telling.length > 0 ? telling : all).slice(0, 8).map((word) => {
    const forms = wordForms(word);
    const size = NUMBER.test(word) || LETTER_SIZE.test(word) ? word : null;
    if (size || closeness(forms, index.vocabulary) > 0 || word.length < 4) {
      return { forms, size, factor: 1 };
    }
    const limit = word.length >= 7 ? 2 : 1;
    let near = limit + 1;
    let found: string[] = [];
    for (const known of index.vocabulary) {
      if (known.length < 3) continue;
      const distance = Math.min(...forms.map((form) => editDistance(form, known, limit)));
      if (distance < near) {
        near = distance;
        found = [known];
      } else if (distance === near && distance <= limit) found.push(known);
    }
    return found.length > 0
      ? { forms: found, size: null, factor: 0.6 }
      : { forms, size, factor: 1 };
  });
}

/** At most this many "closest" pieces: a page of guesses is not an answer. */
const CLOSEST_LIMIT = 12;

function scoreChoice(asked: Asked[], fields: Field[], choice?: Choice) {
  let found = 0;
  let score = 0;
  for (const { forms, size, factor } of asked) {
    let best = 0;
    for (const { weight, words } of fields) {
      const near = size ? (words.has(size) ? 1 : 0) : closeness(forms, words);
      best = Math.max(best, near * weight);
    }
    if (size && choice?.sizes.has(size)) best = Math.max(best, choice.ready ? 8 : 4);
    if (best > 0) found++;
    score += best * factor;
  }
  return { found, score };
}

/** The pieces a search finds, best first. */
export function searchProducts(index: SearchIndex, query: string): SearchOutcome {
  const asked = askedWords(query, index);
  if (asked.length === 0) return { ids: [], match: "all" };
  const scored = index.entries.map((entry, order) => {
    // Match the actual option combination, rather than a colour on one variant and a size on another.
    const candidates = entry.choices.length
      ? entry.choices.map((choice) => {
          const result = scoreChoice(asked, [...entry.fields, ...choice.fields], choice);
          return { ...result, score: result.score + (choice.sellable ? 1 : 0) };
        })
      : [scoreChoice(asked, entry.fields)];
    const best = candidates.reduce((a, b) =>
      b.found > a.found || (b.found === a.found && b.score > a.score) ? b : a,
    );
    const conflicting =
      best.found < asked.length &&
      entry.choices.length > 1 &&
      scoreChoice(asked, [...entry.fields, ...entry.choices.flatMap((c) => c.fields)], {
        fields: [],
        sizes: new Set(entry.choices.flatMap((c) => [...c.sizes])),
        ready: false,
        sellable: false,
      }).found === asked.length;
    return {
      id: entry.id,
      ...best,
      score: best.score + (!entry.choices.length && entry.sellable ? 1 : 0),
      order,
      conflicting,
    };
  });
  const full = scored.filter((s) => s.found === asked.length);
  const kept = full.length > 0 ? full : scored.filter((s) => s.found > 0);
  kept.sort((a, b) => b.found - a.found || b.score - a.score || a.order - b.order);
  const conflictedIds = scored.filter((s) => s.conflicting).map((s) => s.id);
  return full.length > 0
    ? { ids: kept.map((s) => s.id), match: "all" }
    : {
        ids: kept.slice(0, CLOSEST_LIMIT).map((s) => s.id),
        match: "closest",
        ...(conflictedIds.length ? { conflictedIds } : {}),
      };
}
