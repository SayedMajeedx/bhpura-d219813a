import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import { deletePublicMediaUrl, uploadPublicMedia } from "@/lib/r2-upload";
import { clearVariantPictures } from "@/lib/data/catalog";
import { VIDEO_PRESETS, type OptimizedVideoResult } from "@/lib/video-optimizer";
import type { ProductForm } from "@/features/inventory/lib/product-form";
import {
  inOrder,
  planMediaPick,
  skippedFiles,
  PHOTO_UPLOADS_AT_ONCE,
} from "@/features/inventory/lib/media-pick";
import { arNounOblique, countOf } from "@/lib/arabic-count";
import { getFriendlyErrorMessage } from "@/lib/utils";

/**
 * Gallery uploads for the product editor. Files uploaded but never saved are
 * deleted when the editor closes; saved files the merchant removed are deleted
 * only after the product saves (`commitMedia`).
 */
export function useProductMedia(
  brandId: string,
  form: ProductForm,
  setForm: Dispatch<SetStateAction<ProductForm>>,
  isAr: boolean,
) {
  // How many uploads are going on (a batch of photos and a video can go up together).
  const [uploadsGoing, setUploadsGoing] = useState(0);
  const uploading = uploadsGoing > 0;
  const setUploading = (going: boolean) =>
    setUploadsGoing((n) => Math.max(0, n + (going ? 1 : -1)));
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [pendingImageFile, setPendingImageFile] = useState<File | null>(null);
  // Videos picked together wait here and go through the optimizer one after another.
  const [videoQueue, setVideoQueue] = useState<File[]>([]);
  const pendingVideo = videoQueue[0] ?? null;
  /**
   * The video in the optimizer is done with (added or cancelled): the next one opens. Only that
   * video leaves the queue, so the dialog saying "closed" after its own confirm skips nothing.
   */
  const nextVideo = (done: File | null = pendingVideo) =>
    setVideoQueue((queue) => (done && queue[0] === done ? queue.slice(1) : queue));
  // A batch of photos going up: how many of how many.
  const [photoProgress, setPhotoProgress] = useState<{ done: number; total: number } | null>(null);
  const uncommittedUploads = useRef(new Set<string>());
  const removedCommittedMedia = useRef(new Set<string>());

  useEffect(
    () => () => {
      for (const url of uncommittedUploads.current) {
        void deletePublicMediaUrl(brandId, url).catch(() => undefined);
      }
      uncommittedUploads.current.clear();
      removedCommittedMedia.current.clear();
    },
    [brandId],
  );

  const uploadBlob = async (blob: Blob, _ext: string, kind: "image" | "video") => {
    try {
      setUploading(true);
      const mediaBlob = blob.type
        ? blob
        : new Blob([blob], { type: kind === "image" ? "image/jpeg" : "video/mp4" });
      const url = await uploadPublicMedia(brandId, mediaBlob, "product");
      uncommittedUploads.current.add(url);
      setForm((f) => ({ ...f, media: [...f.media, { type: kind, url }] }));
      toast.success(isAr ? "تم الرفع" : "Uploaded");
    } catch (e: any) {
      toast.error(getFriendlyErrorMessage(e, "Upload failed"));
    } finally {
      setUploading(false);
    }
  };

  /** Photos of a batch go up as they are, side by side, and join the gallery in the order picked. */
  const uploadPhotos = async (photos: File[]) => {
    setUploading(true);
    setPhotoProgress({ done: 0, total: photos.length });
    let firstError: unknown = null;
    const urls = await inOrder(photos, PHOTO_UPLOADS_AT_ONCE, async (photo) => {
      try {
        const url = await uploadPublicMedia(brandId, photo, "product");
        uncommittedUploads.current.add(url);
        return url;
      } catch (e) {
        firstError ??= e;
        throw e;
      } finally {
        setPhotoProgress((p) => (p ? { ...p, done: p.done + 1 } : p));
      }
    });
    const added = urls.filter((url): url is string => Boolean(url));
    if (added.length > 0) {
      setForm((f) => ({
        ...f,
        media: [...f.media, ...added.map((url) => ({ type: "image" as const, url }))],
      }));
    }
    const lang = isAr ? "ar" : "en";
    const failed = photos.length - added.length;
    if (failed > 0) {
      toast.error(
        isAr
          ? `تعذّر رفع ${arNounOblique(failed, "image")}: ${getFriendlyErrorMessage(firstError, "فشل الرفع")}`
          : `${countOf(failed, "image", lang)} could not be uploaded: ${getFriendlyErrorMessage(firstError, "Upload failed")}`,
      );
    }
    if (added.length > 0) {
      toast.success(
        isAr
          ? `تم رفع ${arNounOblique(added.length, "image")}`
          : `Uploaded ${countOf(added.length, "image", lang)}`,
      );
    }
    setPhotoProgress(null);
    setUploading(false);
  };

  /**
   * The files picked or dropped on the gallery. One photo alone is framed first; several files are
   * a batch (photos uploaded as they are, videos through the optimizer one after another).
   */
  const handleFilesPicked = async (files: File[]) => {
    const skipped = skippedFiles(files);
    if (skipped > 0) {
      toast.error(
        isAr
          ? `تم تجاهل ${arNounOblique(skipped, "file")}: ليست صورة أو فيديو`
          : `${countOf(skipped, "file", "en")} skipped: not a photo or a video`,
      );
    }
    const plan = planMediaPick(files);
    if (plan.videos.length > 0) setVideoQueue((queue) => [...queue, ...plan.videos]);
    if (plan.frame) {
      const file = plan.frame;
      setPendingImageFile(file);
      const reader = new FileReader();
      reader.onload = () => setCropSrc(String(reader.result));
      reader.readAsDataURL(file);
    }
    if (plan.photos.length > 0) await uploadPhotos(plan.photos);
  };

  const handleConfirmProductVideo = async (result: OptimizedVideoResult) => {
    const video = pendingVideo;
    try {
      setUploading(true);
      const [videoUrl, posterUrl] = await Promise.all([
        uploadPublicMedia(brandId, result.file, "product"),
        result.posterBlob && result.posterBlob.size > 0
          ? uploadPublicMedia(brandId, result.posterBlob, "product")
          : Promise.resolve(null),
      ]);
      uncommittedUploads.current.add(videoUrl);
      if (posterUrl) uncommittedUploads.current.add(posterUrl);
      setForm((f) => ({
        ...f,
        media: [
          ...f.media,
          { type: "video", url: videoUrl, ...(posterUrl ? { poster_url: posterUrl } : {}) },
        ],
      }));
      const presetLabel = isAr
        ? VIDEO_PRESETS[result.preset].labelAr
        : VIDEO_PRESETS[result.preset].labelEn;
      if (result.wasCompressed) {
        toast.success(
          isAr
            ? `تم تحسين ورفع الفيديو بنجاح (${presetLabel} — وفّر ${result.savingsPercent}%)`
            : `Video optimized & uploaded (${presetLabel} — -${result.savingsPercent}%)`,
        );
      } else {
        toast.success(
          isAr
            ? `تم رفع الفيديو بنجاح (${presetLabel})`
            : `Video uploaded successfully (${presetLabel})`,
        );
      }
    } catch (e: any) {
      toast.error(getFriendlyErrorMessage(e, "Upload failed"));
    } finally {
      setUploading(false);
      nextVideo(video);
    }
  };

  const handleCropConfirmed = async (blob: Blob) => {
    await uploadBlob(blob, "jpg", "image");
    setCropSrc(null);
    setPendingImageFile(null);
  };

  const handleSkipCrop = async () => {
    if (pendingImageFile) {
      const ext = pendingImageFile.name.split(".").pop() ?? "jpg";
      await uploadBlob(pendingImageFile, ext, "image");
      setCropSrc(null);
      setPendingImageFile(null);
    }
  };

  const removeMedia = (index: number) => {
    const media = form.media[index];
    if (media && uncommittedUploads.current.delete(media.url)) {
      void deletePublicMediaUrl(brandId, media.url).catch(() => {
        uncommittedUploads.current.add(media.url);
      });
    } else if (media) {
      removedCommittedMedia.current.add(media.url);
    }
    setForm((current) => ({ ...current, media: current.media.filter((_, i) => i !== index) }));
  };

  const moveMedia = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= form.media.length) return;
    const next = [...form.media];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setForm((current) => ({ ...current, media: next }));
  };

  /**
   * After a successful save: keep the new uploads and delete the removed files. A variant that
   * was given one of the removed pictures is cleared first, so it falls back to the product's
   * picture; if that fails the server still keeps a file that is in use.
   */
  const commitMedia = async (productId?: string) => {
    const removed = [...removedCommittedMedia.current];
    removedCommittedMedia.current.clear();
    uncommittedUploads.current.clear();
    if (removed.length === 0) return;
    if (productId) await clearVariantPictures(brandId, productId, removed).catch(() => undefined);
    for (const url of removed) void deletePublicMediaUrl(brandId, url).catch(() => undefined);
  };

  return {
    uploading,
    photoProgress,
    cropSrc,
    setCropSrc,
    pendingVideo,
    videosWaiting: Math.max(0, videoQueue.length - 1),
    nextVideo,
    setPendingImageFile,
    handleFilesPicked,
    handleConfirmProductVideo,
    handleCropConfirmed,
    handleSkipCrop,
    removeMedia,
    moveMedia,
    commitMedia,
  };
}
