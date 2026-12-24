import type { Box } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import { coverWords } from "@/features/content-studio/templates/offer-carousel/cover-words";
import { drawDealRibbon } from "@/features/content-studio/templates/offer-carousel/deal";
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
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

const MARGIN = 64;
const RADIUS = 26;

/** Boutique: photos whole on the store's own ground, their words beside or under them. */
export const boutique = {
  cover(stage: Stage, pieces: DeckPiece[]) {
    const { W, u, base, ctx, rtl } = stage;
    fillGround(stage, base);
    const area = drawChrome(stage, base);
    const words = coverWords(stage, { maxWidth: W - 2 * MARGIN * u, side: "center" });
    words.draw(W / 2, area.top, base, arrive(stage, 0.1));
    const top = area.top + words.height + 40 * u;
    const h = area.bottom - top;
    const gap = 16 * u;
    const inner = W - 2 * MARGIN * u;
    const middle = pieces.length === 3 ? inner * 0.37 : 0;
    const widths =
      pieces.length === 3
        ? [(inner - middle) / 2 - gap, middle, (inner - middle) / 2 - gap]
        : pieces.map(() => Math.min((inner - gap * (pieces.length - 1)) / pieces.length, h * 0.8));
    // The first piece stands in the middle, the taller of the three.
    const order = pieces.length === 3 ? [1, 0, 2] : pieces.map((_, index) => index);
    const total = widths.reduce((sum, w) => sum + w, 0) + gap * (pieces.length - 1);
    let x = W / 2 - total / 2;
    widths.forEach((w, place) => {
      const piece = pieces[order[rtl ? pieces.length - 1 - place : place]];
      const tall = pieces.length !== 3 || place === 1;
      const p = arrive(stage, 0.15 + place * 0.08);
      const cardH = tall ? h : h * 0.86;
      ctx.save();
      ctx.globalAlpha *= p;
      drawPhoto(
        stage,
        piece,
        { x, y: top + (h - cardH) + (1 - p) * 60 * u, w, h: cardH },
        { radius: RADIUS },
      );
      ctx.restore();
      x += w + gap;
    });
  },

  single(stage: Stage, piece: DeckPiece) {
    const { W, u, base, bold, rtl } = stage;
    fillGround(stage, base);
    const area = drawChrome(stage, base);
    const cardH = (piece.sizes ? 200 : 170) * u;
    const h = area.bottom - area.top - cardH;
    const w = Math.min(W - 2 * MARGIN * u, h * 0.86);
    const photo: Box = { x: W / 2 - w / 2, y: area.top, w, h };
    drawPhoto(stage, piece, photo, { radius: RADIUS });
    // Its words on one row under it: what it is, and what it costs.
    const card = { y: area.bottom - cardH, w: W - 2 * MARGIN * u };
    const alpha = arrive(stage, 0.3);
    const lift = (1 - alpha) * 24 * u;
    const inset = MARGIN * u;
    const nameH = drawName(
      stage,
      piece,
      {
        x: startX(stage, inset),
        y: card.y + 22 * u + lift,
        size: 76,
        maxWidth: card.w * 0.42,
        side: "start",
        alpha,
      },
      base,
    );
    if (piece.sizes) {
      drawText(stage, piece.sizes, {
        x: startX(stage, inset),
        y: card.y + 26 * u + nameH + lift,
        size: 28,
        color: base.soft,
        side: "start",
        alpha,
      });
    }
    drawPrice(
      stage,
      piece,
      {
        x: endX(stage, inset),
        y: card.y + cardH * 0.5 + 34 * u + lift,
        size: 88,
        side: "end",
        maxWidth: card.w * 0.5,
        alpha,
      },
      base,
    );
    const corner = rtl ? photo.x : photo.x + photo.w;
    drawDisc(stage, piece.percent, { x: corner, y: photo.y + 96 * u, r: 78 }, bold);
    drawPill(
      stage,
      piece.left,
      {
        x: rtl ? photo.x + photo.w - 24 * u : photo.x + 24 * u,
        y: photo.y + 50 * u,
        size: 27,
        side: "start",
        alpha,
      },
      bold,
    );
  },

  pair(stage: Stage, pieces: DeckPiece[]) {
    const { W, u, base, bold, rtl } = stage;
    fillGround(stage, base);
    const area = drawChrome(stage, base);
    const ribbon = stage.deck.deal && pieces.every((piece) => piece.inDeal) ? 118 * u : 0;
    const colW = (W - 2 * MARGIN * u - 32 * u) / 2;
    const sized = pieces.some((piece) => piece.sizes);
    const kinds = pieces.some((piece) => piece.kind);
    const textH = ((kinds ? 42 : 0) + 74 + (sized ? 46 : 0) + 84) * u;
    const room = area.bottom - area.top - ribbon;
    const photoH = Math.min(room - textH - 22 * u, colW * 1.55);
    const top = area.top + (room - photoH - textH - 22 * u) / 2;
    pieces.forEach((piece, index) => {
      const place = rtl ? 1 - index : index;
      const x = MARGIN * u + place * (colW + 32 * u);
      const photo: Box = { x, y: top, w: colW, h: photoH };
      drawPhoto(stage, piece, photo, { radius: RADIUS, after: index * 0.08 });
      const side = rtl ? x + colW : x;
      const far = rtl ? x : x + colW;
      const alpha = arrive(stage, 0.25 + index * 0.1);
      const nameH = drawName(
        stage,
        piece,
        { x: side, y: top + photoH + 22 * u, size: 60, maxWidth: colW, side: "start", alpha },
        base,
      );
      let y = top + photoH + 22 * u + Math.max(nameH, ((kinds ? 42 : 0) + 74) * u);
      if (piece.sizes) {
        drawText(stage, piece.sizes, {
          x: side,
          y,
          size: 27,
          color: base.soft,
          side: "start",
          alpha,
        });
      }
      if (sized) y += 46 * u;
      drawPrice(
        stage,
        piece,
        { x: side, y: y + 58 * u, size: 66, side: "start", maxWidth: colW, alpha },
        base,
      );
      drawDisc(
        stage,
        piece.percent,
        { x: far + (rtl ? 1 : -1) * 34 * u, y: top + 62 * u, r: 60 },
        bold,
      );
      drawPill(
        stage,
        piece.left,
        {
          x: side + (rtl ? -1 : 1) * 20 * u,
          y: top + photoH - 46 * u,
          size: 25,
          side: "start",
          alpha,
        },
        bold,
      );
    });
    if (ribbon) drawDealRibbon(stage, { y: area.bottom - 46 * u, margin: MARGIN * u }, bold);
  },
};
