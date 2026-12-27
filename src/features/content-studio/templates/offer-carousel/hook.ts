import { drawBrandMark } from "@/features/content-studio/engine/brand-mark";
import {
  drawFitted,
  drawText,
  fillGround,
  fitLines,
  footY,
  headY,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

/** Editorial opener. Nothing from the offer or the product prices is drawn on this slide. */
export function drawHookSlide(stage: Stage) {
  const { W, H, u, ctx, scene, deck, bold, rtl } = stage;
  fillGround(stage, bold);
  const mark = drawBrandMark(ctx, scene.brand, {
    x: W / 2,
    y: headY(stage),
    u,
    align: "center",
    height: 116,
    maxWidth: 460,
    limit: 660,
    onPhoto: false,
    ink: bold.ink,
  });
  const top = mark.bottom + 36 * u;
  const bottom = footY(stage) - 100 * u;
  const title = fitLines(stage, deck.hook ?? "", {
    maxWidth: W - 144 * u,
    maxLines: 5,
    min: 40,
    max: Math.min(134, (bottom - top) / (5 * 1.2 * u)),
    leading: 1.2,
  });
  drawFitted(stage, title, {
    x: W / 2,
    y: Math.max(top, Math.min((H - title.height) / 2, bottom - title.height)),
    color: bold.ink,
  });
  drawText(stage, rtl ? "كمّل القراءة" : "Swipe to continue", {
    x: W / 2,
    y: footY(stage) - 18 * u,
    size: 36,
    color: bold.soft,
  });
}
