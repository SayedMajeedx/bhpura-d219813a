import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { creativeFileName, deliverCreativeFile, deliverCreativeFiles } from "@/lib/creative-export";
import { FORMATS } from "@/features/content-studio/lib/studio-content";
import {
  canExportMp4,
  exportTemplateCarousel,
  exportTemplateMp4,
  exportTemplatePng,
} from "@/features/content-studio/engine/export";
import { loadStudioFonts } from "@/features/content-studio/engine/fonts";
import { openVideoFrames, type VideoFrames } from "@/features/content-studio/engine/video-frames";
import type { StudioTemplate } from "@/features/content-studio/engine/scene";
import type { useTemplateScene } from "@/features/content-studio/hooks/use-template-scene";
import { countOf } from "@/lib/arabic-count";

/**
 * Exports the chosen animated template: an MP4 rendered frame by frame (with
 * the product video's own frames when the media is a video), or a still PNG.
 */
export function useTemplateExport({
  template,
  buildScene,
  format,
  photo,
  isCurrentVideo,
  brandSlugClean,
  productFileName,
  headline,
  businessName,
  isAr,
}: {
  template: StudioTemplate | null;
  buildScene: ReturnType<typeof useTemplateScene>["buildScene"];
  format: keyof typeof FORMATS;
  photo: string | null;
  isCurrentVideo: boolean;
  brandSlugClean: string;
  productFileName: string | null | undefined;
  headline: string;
  businessName: string;
  isAr: boolean;
}) {
  const [templateExporting, setTemplateExporting] = useState(false);
  const [templateProgress, setTemplateProgress] = useState(0);
  const [mp4Supported, setMp4Supported] = useState<boolean | null>(null);
  // The frame the preview is paused on: the still exports that one (else the finished frame).
  const [stillAt, setStillAt] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { width, height } = FORMATS[format];

  useEffect(() => {
    let alive = true;
    void canExportMp4(width, height).then((supported) => {
      if (alive) setMp4Supported(supported);
    });
    return () => {
      alive = false;
    };
  }, [width, height]);

  const deliver = async (blob: Blob, extension: "mp4" | "png", mimeType: string) => {
    const fileName = creativeFileName(brandSlugClean, productFileName, format, extension);
    const delivered = await deliverCreativeFile(blob, fileName, mimeType, headline || businessName);
    if (delivered === "cancelled") return;
    toast.success(
      delivered === "shared"
        ? isAr
          ? "التصميم جاهز للحفظ أو المشاركة"
          : "Creative ready to save or share"
        : isAr
          ? `تم تنزيل التصميم ${width}×${height}`
          : `Downloaded at ${width}×${height}`,
    );
  };

  const exportTemplateVideo = async () => {
    if (!template) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setTemplateExporting(true);
    setTemplateProgress(0);
    let frames: VideoFrames | null = null;
    try {
      await loadStudioFonts();
      if (isCurrentVideo && photo) frames = await openVideoFrames(photo, { width, height });
      const blob = await exportTemplateMp4({
        template,
        scene: buildScene(width, height, frames ? null : undefined),
        frameAt: frames?.frameAt,
        onProgress: (fraction) => setTemplateProgress(Math.round(fraction * 100)),
        signal: controller.signal,
      });
      await deliver(blob, "mp4", "video/mp4");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        toast.info(isAr ? "تم إلغاء التصدير" : "Export cancelled");
      } else {
        console.error("Template video export failed", error);
        toast.error(
          isAr
            ? "تعذر تصدير الفيديو. جرّب صورة PNG بدلاً منه."
            : "Could not export the video. Try the PNG instead.",
        );
      }
    } finally {
      frames?.dispose();
      abortRef.current = null;
      setTemplateExporting(false);
      setTemplateProgress(0);
    }
  };

  const exportTemplateStill = async () => {
    if (!template) return;
    setTemplateExporting(true);
    try {
      await loadStudioFonts();
      const blob = await exportTemplatePng({
        template,
        scene: buildScene(width, height),
        t: stillAt === null ? undefined : Math.min(stillAt, template.duration),
      });
      await deliver(blob, "png", "image/png");
    } catch (error) {
      console.error("Template PNG export failed", error);
      toast.error(
        isAr
          ? "تعذر تصدير الصورة. تحقق من صورة المنتج."
          : "Could not export. Check the product image.",
      );
    } finally {
      setTemplateExporting(false);
    }
  };

  // An Instagram carousel: one 4:5 PNG per slide, shared together or zipped.
  const exportTemplateSlides = async () => {
    if (!template?.slideTimes) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setTemplateExporting(true);
    setTemplateProgress(0);
    try {
      await loadStudioFonts();
      // The Lookbook's slides are always 4:5; a carousel's are the size the merchant chose.
      const slideFormat = template.carousel ? format : "portrait";
      const { width: slideW, height: slideH } = FORMATS[slideFormat];
      const slides = await exportTemplateCarousel({
        template,
        scene: { ...buildScene(slideW, slideH), format: slideFormat },
        onProgress: (fraction) => setTemplateProgress(Math.round(fraction * 100)),
        signal: controller.signal,
      });
      const files = slides.map((blob, index) => ({
        name: `${brandSlugClean}-${template.id}-${String(index + 1).padStart(2, "0")}.png`,
        blob,
        type: "image/png",
      }));
      const delivered = await deliverCreativeFiles(
        files,
        `${brandSlugClean}-${template.id}.zip`,
        headline || businessName,
      );
      if (delivered === "cancelled") return;
      toast.success(
        delivered === "shared"
          ? isAr
            ? "الشرائح جاهزة للمشاركة"
            : "Carousel ready to share"
          : isAr
            ? `نزلت في ملف مضغوط: ${countOf(files.length, "slide", "ar")}`
            : `Downloaded ${countOf(files.length, "slide", "en")} as a ZIP`,
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        toast.info(isAr ? "تم إلغاء التصدير" : "Export cancelled");
        return;
      }
      console.error("Template carousel export failed", error);
      toast.error(
        isAr
          ? "تعذر تصدير الشرائح. تحقق من صور المنتجات."
          : "Could not export the slides. Check the product images.",
      );
    } finally {
      abortRef.current = null;
      setTemplateExporting(false);
      setTemplateProgress(0);
    }
  };

  const cancelTemplateExport = () => abortRef.current?.abort();

  /** The product's own video, as uploaded, with nothing drawn on it. */
  const downloadOriginalVideo = async () => {
    if (!photo || !isCurrentVideo) return;
    const extension =
      photo.split("?")[0].split(".").pop()?.toLowerCase() === "webm" ? "webm" : "mp4";
    try {
      const response = await fetch(photo);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const fileName = creativeFileName(brandSlugClean, productFileName, format, "mp4").replace(
        /\.mp4$/,
        `-original.${extension}`,
      );
      const delivered = await deliverCreativeFile(
        blob,
        fileName,
        blob.type || "video/mp4",
        headline,
      );
      if (delivered === "cancelled") return;
      toast.success(isAr ? "الفيديو الأصلي جاهز" : "Original video ready");
    } catch {
      toast.error(isAr ? "تعذر تنزيل الفيديو الأصلي" : "Could not download the original video");
    }
  };

  return {
    templateExporting,
    templateProgress,
    mp4Supported,
    exportTemplateVideo,
    exportTemplateStill,
    stillAt,
    setStillAt,
    exportTemplateSlides,
    cancelTemplateExport,
    downloadOriginalVideo,
  };
}
