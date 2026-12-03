import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderReviewAdminRow } from "../src/lib/order-reviews";

// The review story dialog on the engine: it previews the animated story and
// downloads it as an MP4 or a PNG, with only what is safe to publish.

const exporting = vi.hoisted(() => ({
  exportTemplateMp4: vi.fn(async () => new Blob(["mp4"], { type: "video/mp4" })),
  exportTemplatePng: vi.fn(async () => new Blob(["png"], { type: "image/png" })),
  deliverCreativeFile: vi.fn(async () => "downloaded" as const),
}));
const engineExport = async (importOriginal: () => Promise<object>) => ({
  ...(await importOriginal()),
  canExportMp4: async () => true,
  exportTemplateMp4: exporting.exportTemplateMp4,
  exportTemplatePng: exporting.exportTemplatePng,
});
vi.mock("../src/features/content-studio/engine/export", (io) => engineExport(io));
vi.mock("@/features/content-studio/engine/export", (io) => engineExport(io));
const creativeExport = async (importOriginal: () => Promise<object>) => ({
  ...(await importOriginal()),
  deliverCreativeFile: exporting.deliverCreativeFile,
});
vi.mock("../src/lib/creative-export", (io) => creativeExport(io));
vi.mock("@/lib/creative-export", (io) => creativeExport(io));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const { ReviewStoryDialog } =
  await import("../src/features/review-story/components/ReviewStoryDialog");

// jsdom has no canvas: the preview simply draws nothing.
const getContext = HTMLCanvasElement.prototype.getContext;
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof getContext;
});
afterAll(() => {
  HTMLCanvasElement.prototype.getContext = getContext;
});
beforeEach(() => vi.clearAllMocks());

const review: OrderReviewAdminRow = {
  review_id: "r1",
  request_id: "q1",
  order_id: "o1",
  invoice_number: 1042,
  customer_name: "Fatima Al-Mansoor",
  customer_phone: "97339001122",
  rating: 4,
  highlights: ["quality"],
  comment: "Beautiful abaya, fast delivery",
  reward_code: "THANKU10",
  reviewed_at: "2026-09-20T10:00:00Z",
  request_sent_at: null,
};

const open = () =>
  render(
    <ReviewStoryDialog
      open
      onOpenChange={() => undefined}
      review={review}
      brandName="Pura"
      isAr={false}
      brandInstagram="@pura.bh"
      receivedAt="2026-09-19T10:00:00Z"
      storeReviews={{ total: 11, average: 4.8 }}
      productMedia={[{ url: "https://cdn.example/p1.jpg", type: "image", piece: "Abaya Ghusn" }]}
    />,
  );

type Exported = { template: { id: string }; scene: Record<string, unknown> };

describe("the review story dialog", () => {
  it("previews the animated story and downloads it as an MP4", async () => {
    open();
    expect(screen.getByRole("img", { name: "Customer review story preview" })).toBeInTheDocument();
    const download = screen.getByRole("button", { name: "Download story video (MP4)" });
    await waitFor(() => expect(download).toBeEnabled());
    fireEvent.click(download);
    await waitFor(() => expect(exporting.deliverCreativeFile).toHaveBeenCalledTimes(1));
    const [{ template, scene }] = exporting.exportTemplateMp4.mock.lastCall as unknown as [
      Exported,
    ];
    expect(template.id).toBe("review-story");
    expect(scene).toMatchObject({
      width: 1080,
      height: 1920,
      look: "paper",
      customer: "Fatima",
      rating: 4,
      comment: "Beautiful abaya, fast delivery",
      highlights: ["Product quality"],
      details: ["Abaya Ghusn", "1 day after it arrived", "20 September 2026"],
      storeLine: "One of 11 reviews at \u2068Pura\u2069 · 4.8 out of 5 on average",
      contact: "Instagram \u2068@pura.bh\u2069",
    });
    expect(JSON.stringify(scene)).not.toMatch(/Al-Mansoor|1042|97339001122|THANKU10/);
    expect(exporting.deliverCreativeFile).toHaveBeenCalledWith(
      expect.any(Blob),
      "customer-review-story-r1.mp4",
      "video/mp4",
      "Pura",
    );
  });

  it("downloads the frame the preview is paused on", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    fireEvent.change(screen.getByRole("slider", { name: "Timeline" }), {
      target: { value: "2" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Or download the frame at 2.0 s (PNG)" }),
    );
    await waitFor(() => expect(exporting.exportTemplatePng).toHaveBeenCalledTimes(1));
    expect(exporting.exportTemplatePng).toHaveBeenCalledWith(expect.objectContaining({ t: 2 }));
  });

  it("downloads the merchant's choices as a still: the look, a hidden name, no highlights", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: /Night, in your colour/ }));
    fireEvent.click(screen.getByRole("switch", { name: "First name" }));
    fireEvent.click(screen.getByRole("switch", { name: "What the customer ticked" }));
    fireEvent.click(screen.getByRole("button", { name: "Or download static story (PNG)" }));
    await waitFor(() => expect(exporting.exportTemplatePng).toHaveBeenCalledTimes(1));
    const [{ scene }] = exporting.exportTemplatePng.mock.lastCall as unknown as [Exported];
    expect(scene).toMatchObject({
      look: "night",
      customer: null,
      byline: "A Pura customer",
      highlights: [],
    });
    await waitFor(() =>
      expect(exporting.deliverCreativeFile).toHaveBeenCalledWith(
        expect.any(Blob),
        "customer-review-story-r1.png",
        "image/png",
        "Pura",
      ),
    );
  });

  it("lets the merchant shorten the customer's words, never change them", async () => {
    open();
    const box = screen.getByRole("textbox", { name: "The customer's words, as written" });
    fireEvent.change(box, { target: { value: "Beautiful abaya…" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: "Best shop in Bahrain" } });
    expect(screen.getByRole("alert")).toHaveTextContent("These are not the customer's words");
    fireEvent.click(screen.getByRole("button", { name: "Or download static story (PNG)" }));
    await waitFor(() => expect(exporting.exportTemplatePng).toHaveBeenCalledTimes(1));
    const [{ scene }] = exporting.exportTemplatePng.mock.lastCall as unknown as [Exported];
    expect(scene.comment).toBe("Beautiful abaya, fast delivery");
    fireEvent.click(screen.getByRole("button", { name: "Restore their words" }));
    expect(box).toHaveValue("Beautiful abaya, fast delivery");
  });

  it("reminds the merchant to ask before posting on Instagram", () => {
    open();
    expect(screen.getByText(/Ask the customer before posting on Instagram/)).toBeInTheDocument();
  });
});
