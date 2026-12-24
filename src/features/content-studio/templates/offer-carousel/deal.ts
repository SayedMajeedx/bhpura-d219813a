import { roundedRect } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import {
  arrive,
  drawChrome,
  drawFitted,
  drawNumber,
  drawPhoto,
  drawRow,
  drawText,
  fillGround,
  fitLines,
  NUMBER_CAP,
  type Paint,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

const RADIUS = { boutique: 26, gallery: 0, tag: 10, magazine: 0 } as const;

/** The deal on one line across a slide of pieces ("أي قطعتين بـ 41 د.ب."). */
export function drawDealRibbon(
  stage: Stage,
  { y, margin }: { y: number; margin: number },
  colors: Paint,
) {
  const { deal } = stage.deck;
  if (!deal) return;
  const { ctx, W, u } = stage;
  const h = 82 * u;
  const alpha = arrive(stage, 0.5);
  ctx.save();
  ctx.globalAlpha *= alpha;
  roundedRect(ctx, { x: margin, y: y - h / 2, w: W - 2 * margin, h }, h / 2);
  ctx.fillStyle = colors.ground;
  ctx.fill();
  ctx.restore();
  const runs = deal.number
    ? [
        { text: deal.number.lead, size: 36, weight: 500, color: colors.ink },
        { text: deal.number.value, size: 42, weight: 700, color: colors.ink },
        { text: deal.number.unit, size: 34, weight: 500, color: colors.ink },
      ]
    : [{ text: deal.words, size: 36, weight: 600, color: colors.ink }];
  drawRow(stage, runs, {
    x: W / 2,
    y: y + 13 * u,
    gap: 10,
    maxWidth: W - 2 * margin - 80 * u,
    alpha,
  });
}

/** What the deal is, on a page of its own: its number (or its words) over two of its pieces. */
export function drawDealSlide(stage: Stage, pieces: DeckPiece[]) {
  const { W, u, bold, deck, ctx, rtl, scene } = stage;
  fillGround(stage, bold);
  const area = drawChrome(stage, bold);
  const { deal } = deck;
  if (!deal) return;
  const maxWidth = W - 128 * u;
  const alpha = arrive(stage, 0.1);
  const square = scene.format === "square";
  let y = area.top;
  if (deal.number) {
    const lead = fitLines(stage, deal.number.lead, {
      maxWidth,
      maxLines: 1,
      min: 40,
      max: square ? 72 : 96,
    });
    drawFitted(stage, lead, { x: W / 2, y, color: bold.ink, alpha });
    y += lead.height + 10 * u;
    const size = square ? 220 : 320;
    drawNumber(
      stage,
      deal.number,
      { x: W / 2, y: y + size * NUMBER_CAP * u, size, maxWidth, alpha: arrive(stage, 0.2) },
      bold,
    );
    y += size * NUMBER_CAP * u + 30 * u;
  } else {
    const words = fitLines(stage, deal.words, {
      maxWidth,
      maxLines: 3,
      min: 44,
      max: square ? 80 : 104,
    });
    drawFitted(stage, words, { x: W / 2, y, color: bold.ink, alpha });
    y += words.height + 20 * u;
  }
  const notes = [deal.note, deck.ends].filter(Boolean).join("  ·  ");
  if (notes) {
    drawText(stage, notes, { x: W / 2, y, size: 34, color: bold.soft, alpha: arrive(stage, 0.3) });
    y += 34 * 1.4 * u;
  }
  // Two of its pieces side by side, leaning as if just laid down.
  y += 44 * u;
  const h = area.bottom - y - 6 * u;
  const w = Math.min(h * 0.76, 430 * u);
  pieces.slice(0, 2).forEach((piece, index) => {
    const p = arrive(stage, 0.25 + index * 0.12);
    const side = (index === 0) === rtl ? 1 : -1;
    ctx.save();
    ctx.globalAlpha *= p;
    ctx.translate(W / 2 + side * (pieces.length > 1 ? w * 0.53 : 0), y + h / 2 + (1 - p) * 70 * u);
    ctx.rotate(side * 0.035 * (2 - p));
    drawPhoto(stage, piece, { x: -w / 2, y: -h / 2, w, h }, { radius: RADIUS[deck.look] });
    ctx.restore();
  });
}
