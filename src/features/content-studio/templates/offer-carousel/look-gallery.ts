import { drawShade } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import { coverWords } from "@/features/content-studio/templates/offer-carousel/cover-words";
import {
  arrive,
  drawChrome,
  drawDisc,
  drawName,
  drawPhoto,
  drawPill,
  drawPrice,
  drawText,
  endX,
  fillGround,
  startX,
  WHITE,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

const MARGIN = 64;

/** Gallery: the photos to the page's edges, white words over their foot. */
export const gallery = {
  cover(stage: Stage, pieces: DeckPiece[]) {
    const { W, H, u, ctx, rtl } = stage;
    fillGround(stage, stage.bold);
    const shown = pieces.length ? pieces : [undefined];
    const gap = 6 * u;
    const w = (W - gap * (shown.length - 1)) / shown.length;
    shown.forEach((piece, index) => {
      const place = rtl ? shown.length - 1 - index : index;
      drawPhoto(stage, piece, { x: place * (w + gap), y: 0, w, h: H }, { after: index * 0.06 });
    });
    drawShade(ctx, W, H, { height: 0.26, alpha: 0.6 }, { from: 0.26, alpha: 0.94 });
    const area = drawChrome(stage, WHITE, { onPhoto: true, rule: false });
    const words = coverWords(stage, { maxWidth: W - 2 * MARGIN * u, side: "start" });
    const alpha = arrive(stage, 0.15);
    words.draw(
      startX(stage, MARGIN * u),
      area.bottom - 20 * u - words.height + (1 - alpha) * 40 * u,
      WHITE,
      alpha,
    );
  },

  single(stage: Stage, piece: DeckPiece) {
    const { W, H, u, ctx, bold } = stage;
    drawPhoto(stage, piece, { x: 0, y: 0, w: W, h: H });
    drawShade(ctx, W, H, { height: 0.24, alpha: 0.5 }, { from: 0.52, alpha: 0.88 });
    const area = drawChrome(stage, WHITE, { onPhoto: true, rule: false });
    const alpha = arrive(stage, 0.25);
    const lift = (1 - alpha) * 30 * u;
    const x = startX(stage, MARGIN * u);
    const priceY = area.bottom - 30 * u + lift;
    drawPrice(
      stage,
      piece,
      { x, y: priceY, size: 108, side: "start", maxWidth: W * 0.66, alpha },
      WHITE,
    );
    const nameTop =
      priceY -
      (piece.now ? 130 : 20) * u -
      (piece.sizes ? 50 : 0) * u -
      (piece.kind ? 166 : 100) * u;
    const nameH = drawName(
      stage,
      piece,
      { x, y: nameTop, size: 92, maxWidth: W * 0.64, side: "start", alpha },
      WHITE,
    );
    if (piece.sizes) {
      drawText(stage, piece.sizes, {
        x,
        y: nameTop + nameH,
        size: 30,
        color: WHITE.soft,
        side: "start",
        alpha,
      });
    }
    drawDisc(
      stage,
      piece.percent,
      { x: endX(stage, (MARGIN + 88) * u), y: area.bottom - 104 * u, r: 92 },
      bold,
    );
    drawPill(stage, piece.left, { x, y: nameTop - 44 * u, size: 27, side: "start", alpha }, bold);
  },

  pair(stage: Stage, pieces: DeckPiece[]) {
    const { W, u, bold, base, rtl } = stage;
    fillGround(stage, bold);
    const area = drawChrome(stage, bold);
    const sized = pieces.some((piece) => piece.sizes);
    const kinds = pieces.some((piece) => piece.kind);
    const textH = ((kinds ? 44 : 0) + 78 + (sized ? 44 : 0) + 88) * u;
    const gap = 8 * u;
    const w = (W - gap) / 2;
    const h = area.bottom - area.top - textH - 26 * u;
    pieces.forEach((piece, index) => {
      const place = rtl ? 1 - index : index;
      const x = place * (w + gap);
      drawPhoto(stage, piece, { x, y: area.top, w, h }, { after: index * 0.08 });
      const inset = 44 * u;
      const side = rtl ? x + w - inset : x + inset;
      const alpha = arrive(stage, 0.25 + index * 0.1);
      const top = area.top + h + 26 * u;
      const nameH = drawName(
        stage,
        piece,
        { x: side, y: top, size: 62, maxWidth: w - 2 * inset, side: "start", alpha },
        bold,
      );
      let y = top + Math.max(nameH, ((kinds ? 44 : 0) + 78) * u);
      if (piece.sizes) {
        drawText(stage, piece.sizes, {
          x: side,
          y,
          size: 27,
          color: bold.soft,
          side: "start",
          alpha,
        });
      }
      if (sized) y += 44 * u;
      drawPrice(
        stage,
        piece,
        { x: side, y: y + 62 * u, size: 70, side: "start", maxWidth: w - 2 * inset, alpha },
        bold,
      );
      const far = rtl ? x + 84 * u : x + w - 84 * u;
      drawDisc(stage, piece.percent, { x: far, y: area.top + 84 * u, r: 60 }, base);
      drawPill(
        stage,
        piece.left,
        { x: side, y: area.top + h - 44 * u, size: 25, side: "start", alpha },
        base,
      );
    });
  },
};
