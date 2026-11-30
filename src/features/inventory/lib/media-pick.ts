/**
 * What the product editor does with the files a merchant picks (or drops) for the gallery.
 *
 * One photo alone opens the framing dialog, as it always did. Several files at once are a batch:
 * the photos are uploaded as they are, side by side, and each video still goes through the
 * optimizer, one after another (a phone's video is too large to upload untouched). Everything
 * keeps the order it was picked in.
 */
export type MediaPick = {
  /** A single photo to frame before it is uploaded. */
  frame: File | null;
  /** Photos uploaded as they are, in the order picked. */
  photos: File[];
  /** Videos for the optimizer, in the order picked. */
  videos: File[];
};

/** How many photos of a batch go up at the same time. */
export const PHOTO_UPLOADS_AT_ONCE = 3;

export function isVideoFile(file: Pick<File, "type" | "name">): boolean {
  return file.type.startsWith("video") || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
}

function isImageFile(file: Pick<File, "type" | "name">): boolean {
  return file.type.startsWith("image") || /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(file.name);
}

export function planMediaPick(files: readonly File[]): MediaPick {
  const videos = files.filter(isVideoFile);
  const photos = files.filter((file) => !isVideoFile(file) && isImageFile(file));
  if (photos.length === 1 && videos.length === 0) return { frame: photos[0], photos: [], videos };
  return { frame: null, photos, videos };
}

/** How many of the files picked are neither a photo nor a video (and are left out). */
export function skippedFiles(files: readonly File[]): number {
  return files.filter((file) => !isVideoFile(file) && !isImageFile(file)).length;
}

/**
 * Runs `task` over every item, at most `limit` at a time, and answers each item's result in the
 * items' own order (a failure is `null`), however the uploads finish.
 */
export async function inOrder<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<(R | null)[]> {
  const results: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      try {
        results[index] = await task(items[index], index);
      } catch {
        results[index] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
