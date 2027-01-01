import type { ProductRow } from "@/lib/data/storefront";
import { productCover } from "@/lib/product-photo";

export const STORY_LIMIT = 12;

/** Only merchant-published videos are stories; old product videos remain gallery-only. */
type StoryMedia = {
  type?: unknown;
  url?: unknown;
  stream_iframe_url?: unknown;
  poster_url?: unknown;
  show_in_stories?: unknown;
};

function publicUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** Only approved Cloudflare Stream embeds; other URLs are never embedded as documents. */
function storyStream(value: unknown): string | null {
  const safe = publicUrl(value);
  if (!safe) return null;
  const url = new URL(safe);
  if (
    url.hostname !== "iframe.videodelivery.net" &&
    !/^customer-[a-z0-9]+\.cloudflarestream\.com$/i.test(url.hostname)
  )
    return null;
  if (
    !/^\/[\w-]+\/iframe\/?$/.test(url.pathname) &&
    !(url.hostname === "iframe.videodelivery.net" && /^\/[\w-]+\/?$/.test(url.pathname))
  )
    return null;
  url.searchParams.set("autoplay", "false");
  url.searchParams.set("muted", "true");
  url.searchParams.set("controls", "true");
  return url.href;
}

export function storySource(media: StoryMedia) {
  if (media.type !== "video") return null;
  const stream = storyStream(media.stream_iframe_url);
  if (stream) return { kind: "stream" as const, url: stream };
  const direct = publicUrl(media.url);
  if (!direct || !/\.(mp4|webm|m4v|mov)$/i.test(new URL(direct).pathname)) return null;
  return { kind: "video" as const, url: direct };
}

export function setStoryPublished<T extends StoryMedia>(
  items: readonly T[],
  index: number,
  published: boolean,
): T[] {
  return items.map((item, i) =>
    i === index && item.type === "video" && (!published || storySource(item))
      ? { ...item, show_in_stories: published }
      : item,
  );
}

export type ShoppableStory = {
  id: string;
  product: ProductRow;
  source: NonNullable<ReturnType<typeof storySource>>;
  poster: string | null;
};

/** Catalog is already scoped to the store and active products; never join a story to another product. */
export function shoppableStories(
  products: readonly ProductRow[],
  brandId: string,
): ShoppableStory[] {
  const stories: ShoppableStory[] = [];
  const newestFirst = [...products].sort(
    (a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "") || a.id.localeCompare(b.id),
  );
  for (const product of newestFirst) {
    if (
      product.brand_id !== brandId ||
      product.item_kind === "service" ||
      product.is_package ||
      !Array.isArray(product.media)
    )
      continue;
    const seen = new Set<string>();
    for (const [index, raw] of product.media.entries()) {
      if (!raw || typeof raw !== "object") continue;
      const media = raw as StoryMedia;
      if (media.show_in_stories !== true) continue;
      const source = storySource(media);
      if (!source || seen.has(source.url)) continue;
      seen.add(source.url);
      stories.push({
        id: `${product.id}:${index}:${source.url}`,
        product,
        source,
        poster: publicUrl(media.poster_url) ?? publicUrl(productCover(product)),
      });
      if (stories.length >= STORY_LIMIT) return stories;
    }
  }
  return stories;
}
