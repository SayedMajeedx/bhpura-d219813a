import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The product editor takes many photos and videos at once: one photo alone is still framed first,
// a batch of photos goes up as it is in the order picked, and videos wait their turn in the
// optimizer.

const stubs = vi.hoisted(() => ({
  uploadPublicMedia: vi.fn(),
  deletePublicMediaUrl: vi.fn(async () => undefined),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));
const storage = {
  uploadPublicMedia: stubs.uploadPublicMedia,
  deletePublicMediaUrl: stubs.deletePublicMediaUrl,
};
vi.mock("../src/lib/r2-upload", () => storage);
vi.mock("@/lib/r2-upload", () => storage);
const catalog = { clearVariantPictures: vi.fn(async () => undefined) };
vi.mock("../src/lib/data/catalog", () => catalog);
vi.mock("@/lib/data/catalog", () => catalog);
const toastModule = { toast: { success: stubs.toastSuccess, error: stubs.toastError } };
vi.mock("sonner", () => toastModule);
vi.mock("../src/components/responsive-media", () => ({
  OptimizedVideo: () => <div />,
  ResponsiveImage: () => <img alt="" />,
}));
vi.mock("@/components/responsive-media", () => ({
  OptimizedVideo: () => <div />,
  ResponsiveImage: () => <img alt="" />,
}));

const { planMediaPick, skippedFiles, inOrder } =
  await import("../src/features/inventory/lib/media-pick");
const { useProductMedia } = await import("../src/features/inventory/hooks/use-product-media");
const { ProductMediaTab } = await import("../src/features/inventory/components/ProductMediaTab");

const photo = (name: string) => new File(["x"], name, { type: "image/jpeg" });
const video = (name: string) => new File(["x"], name, { type: "video/mp4" });

describe("what a pick of files becomes", () => {
  it("frames a photo picked alone", () => {
    const one = photo("a.jpg");
    expect(planMediaPick([one])).toEqual({ frame: one, photos: [], videos: [] });
  });

  it("uploads several photos as they are and queues the videos, in the order picked", () => {
    const [a, b, v1, c, v2] = [
      photo("a.jpg"),
      photo("b.jpg"),
      video("v1.mp4"),
      photo("c.jpg"),
      video("v2.mov"),
    ];
    expect(planMediaPick([a, b, v1, c, v2])).toEqual({
      frame: null,
      photos: [a, b, c],
      videos: [v1, v2],
    });
  });

  it("does not frame a photo picked with a video", () => {
    const [a, v] = [photo("a.jpg"), video("v.mp4")];
    expect(planMediaPick([a, v])).toEqual({ frame: null, photos: [a], videos: [v] });
  });

  it("knows a video by its name when the phone gives no type, and leaves other files out", () => {
    const untyped = new File(["x"], "clip.MOV", { type: "" });
    const pdf = new File(["x"], "sheet.pdf", { type: "application/pdf" });
    expect(planMediaPick([untyped, pdf]).videos).toEqual([untyped]);
    expect(skippedFiles([untyped, pdf, photo("a.jpg")])).toBe(1);
  });

  it("answers each upload in the items' order however they finish, a failure as null", async () => {
    const order: number[] = [];
    const results = await inOrder([30, 5, 15, 1], 2, async (ms, i) => {
      await new Promise((r) => setTimeout(r, ms));
      order.push(i);
      if (i === 2) throw new Error("nope");
      return `r${i}`;
    });
    expect(results).toEqual(["r0", "r1", null, "r3"]);
    expect(order).not.toEqual([0, 1, 2, 3]);
  });
});

describe("the editor's gallery with a batch", () => {
  beforeEach(() => {
    stubs.uploadPublicMedia.mockReset();
    stubs.toastSuccess.mockReset();
    stubs.toastError.mockReset();
  });

  const mount = () =>
    renderHook(() => {
      const [form, setForm] = useState({ media: [] as { type: string; url: string }[] });
      const gallery = useProductMedia("brand-1", form as never, setForm as never, false);
      return { form, gallery };
    });

  it("adds every photo of a batch in the order picked, keeping those that went up", async () => {
    stubs.uploadPublicMedia.mockImplementation(async (_brand: string, file: File) => {
      if (file.name === "b.jpg") throw new Error("too large");
      await new Promise((r) => setTimeout(r, file.name === "a.jpg" ? 20 : 1));
      return `https://media.test/${file.name}`;
    });
    const { result } = mount();
    await act(async () => {
      await result.current.gallery.handleFilesPicked([
        photo("a.jpg"),
        photo("b.jpg"),
        photo("c.jpg"),
      ]);
    });
    expect(result.current.form.media).toEqual([
      { type: "image", url: "https://media.test/a.jpg" },
      { type: "image", url: "https://media.test/c.jpg" },
    ]);
    expect(stubs.toastSuccess).toHaveBeenCalledWith("Uploaded 2 images");
    expect(stubs.toastError.mock.calls[0][0]).toMatch(/^1 image could not be uploaded/);
    expect(result.current.gallery.uploading).toBe(false);
    expect(result.current.gallery.photoProgress).toBeNull();
  });

  it("opens each video in the optimizer in turn, a cancel moving to the next", async () => {
    const [v1, v2] = [video("v1.mp4"), video("v2.mp4")];
    const { result } = mount();
    await act(async () => {
      await result.current.gallery.handleFilesPicked([v1, v2]);
    });
    expect(result.current.gallery.pendingVideo).toBe(v1);
    expect(result.current.gallery.videosWaiting).toBe(1);
    // The dialog says both "cancelled" and "closed": only one video leaves the queue.
    act(() => {
      result.current.gallery.nextVideo();
      result.current.gallery.nextVideo();
    });
    expect(result.current.gallery.pendingVideo).toBe(v2);
    act(() => result.current.gallery.nextVideo());
    expect(result.current.gallery.pendingVideo).toBeNull();
    expect(stubs.uploadPublicMedia).not.toHaveBeenCalled();
  });
});

describe("the add box", () => {
  const tab = (handleFilesPicked = vi.fn(async () => undefined), progress = null as never) =>
    render(
      <ProductMediaTab
        isAr={false}
        form={{ media: [] } as never}
        uploading={Boolean(progress)}
        photoProgress={progress}
        handleFilesPicked={handleFilesPicked}
        removeMedia={vi.fn()}
        moveMedia={vi.fn()}
      />,
    );

  it("lets a phone or a laptop pick several files at once and hands them all over", () => {
    const picked = vi.fn(async () => undefined);
    tab(picked);
    const input = screen.getByLabelText("Add photos and videos") as HTMLInputElement;
    expect(input.multiple).toBe(true);
    expect(input.accept).toBe("image/*,video/*");
    const files = [photo("a.jpg"), video("v.mp4")];
    fireEvent.change(input, { target: { files } });
    expect(picked).toHaveBeenCalledWith(files);
  });

  it("takes files dropped on it", () => {
    const picked = vi.fn(async () => undefined);
    tab(picked);
    const box = screen.getByLabelText("Add photos and videos").closest("label") as HTMLElement;
    const files = [photo("a.jpg"), photo("b.jpg")];
    fireEvent.drop(box, { dataTransfer: { files, types: ["Files"] } });
    expect(picked).toHaveBeenCalledWith(files);
  });

  it("says how far a batch has gone", () => {
    tab(undefined, { done: 2, total: 5 } as never);
    expect(screen.getByText("Uploading… 2 of 5")).toBeTruthy();
  });
});
