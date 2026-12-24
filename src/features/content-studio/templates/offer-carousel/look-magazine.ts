import { drawBrandMark } from "@/features/content-studio/engine/brand-mark";
import type { Box } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import { coverWords } from "@/features/content-studio/templates/offer-carousel/cover-words";
import {
  arrive,
  drawChrome,
  drawContact,
  drawName,
  drawPhoto,
  drawPill,
  drawPrice,
  drawRow,
  drawText,
  fillGround,
  footY,
  startX,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

const COLUMN = 0.37;

/**
 * The page in two: a column of the store's ground on the reading side with the logo at its head
 * and the contact at its foot, and the photo beside it to the page's edge (a story keeps the photo
 * off Instagram's own bars).
 */
function spread(stage: Stage) {
  const { W, H, u, rtl, scene, base, page } = stage;
  const colW = W * COLUMN;
  const story = scene.format === "story";
  const top = story ? H * 0.075 : 0;
  const bottom = story ? H * 0.87 : H;
  const photo: Box = { x: rtl ? 0 : colW, y: top, w: W - colW, h: bottom - top };
  const middle = rtl ? W - colW / 2 : colW / 2;
  const inner = colW - 68 * u;
  fillGround(stage, base);
  const head = (story ? 0.11 : 0.075) * H;
  const draw = () => {
    const mark = drawBrandMark(stage.ctx, scene.brand, {
      x: middle,
      y: head,
      u,
      align: "center",
      height: 110,
      maxWidth: inner / u,
      limit: inner / u,
      minTop: 50,
      onPhoto: false,
      ink: base.ink,
    });
    const foot = footY(stage);
    drawContact({ ...stage, scene: { ...scene, brand: { ...scene.brand, handle: null } } }, base, {
      x: middle,
      y: foot - 40 * u,
      size: 27,
      maxWidth: inner,
    });
    drawContact({ ...stage, scene: { ...scene, brand: { ...scene.brand, contact: null } } }, base, {
      x: middle,
      y: foot,
      size: 25,
      maxWidth: inner,
    });
    return { top: mark.bottom + 34 * u, bottom: foot - 84 * u };
  };
  const pageMark = () => {
    if (page.total < 2) return;
    drawPill(
      stage,
      `${page.index + 1}/${page.total}`,
      { x: rtl ? 34 * u : W - 34 * u, y: top + 54 * u, size: 23, side: "end" },
      base,
    );
  };
  return { photo, middle, inner, colW, draw, pageMark };
}

/** Magazine: the photo down one side, the words in a column beside it. */
export const magazine = {
  cover(stage: Stage, pieces: DeckPiece[]) {
    const { W, u, rtl, bold, ctx } = stage;
    const page = spread(stage);
    drawPhoto(stage, pieces[0], page.photo);
    const area = page.draw();
    page.pageMark();
    // The words on a block of the store's ink that runs from the column over the photo.
    const w = W * 0.8;
    const words = coverWords(stage, { maxWidth: w - 128 * u, side: "start", scale: 0.92 });
    const h = words.height + 104 * u;
    const block: Box = { x: rtl ? W - w : 0, y: area.bottom - h, w, h };
    // A second piece in the column, when there is room over the block.
    const room = block.y - area.top;
    if (pieces[1] && room > 220 * u) {
      drawPhoto(
        stage,
        pieces[1],
        { x: page.middle - page.inner / 2, y: area.top, w: page.inner, h: room - 34 * u },
        { after: 0.12 },
      );
    }
    const p = arrive(stage, 0.1);
    ctx.fillStyle = bold.ground;
    ctx.fillRect(rtl ? W - w * p : 0, block.y, w * p, h);
    words.draw(startX(stage, 64 * u), block.y + 52 * u, bold, arrive(stage, 0.35));
  },

  single(stage: Stage, piece: DeckPiece) {
    const { u, rtl, base, bold, ctx, deck, W } = stage;
    const page = spread(stage);
    drawPhoto(stage, piece, page.photo);
    const area = page.draw();
    page.pageMark();
    const x = startX(stage, 34 * u);
    const alpha = arrive(stage, 0.25);
    const lift = (1 - alpha) * 26 * u;
    // From the foot up: the price, the sizes and the name.
    let y = area.bottom - 20 * u + lift;
    if (piece.now) {
      drawRow(
        stage,
        [
          { text: piece.from ?? "", size: 34, weight: 500, color: base.ink },
          { text: piece.now, size: 92, weight: 700, color: base.ink },
          { text: deck.currency, size: 34, weight: 500, color: base.ink },
        ],
        { x, y, side: "start", gap: 10, maxWidth: page.inner, alpha },
      );
      y -= 104 * u;
      if (piece.was) {
        drawRow(
          stage,
          [{ text: piece.was, size: 46, weight: 500, color: base.soft, strike: true }],
          { x, y, side: "start", alpha },
        );
        y -= 62 * u;
      }
      ctx.fillStyle = base.line;
      ctx.fillRect(rtl ? W - 34 * u - page.inner : 34 * u, y - 6 * u, page.inner, 2 * u);
      y -= 32 * u;
    }
    if (piece.sizes) {
      drawText(stage, piece.sizes, {
        x,
        y: y - 34 * u,
        size: 28,
        color: base.soft,
        side: "start",
        alpha,
      });
      y -= 52 * u;
    }
    const nameSize = 84;
    y -= (piece.kind ? 164 : 106) * u;
    drawName(
      stage,
      piece,
      { x, y, size: nameSize, maxWidth: page.inner, side: "start", alpha },
      base,
    );
    // The saving as large as the column takes, in the room left under the logo.
    if (piece.percent && y - area.top > 170 * u) {
      const middle = area.top + (y - area.top) / 2;
      drawText(stage, deck.words.off, {
        x,
        // "خصم" reads before its number, "off" after it.
        y: middle + (rtl ? -96 : 66) * u,
        size: 44,
        weight: 500,
        color: base.ink,
        side: "start",
        alpha,
      });
      drawRow(stage, [{ text: piece.percent, size: 168, weight: 700, color: base.ink }], {
        x,
        y: middle + (rtl ? 88 : 48) * u,
        side: "start",
        maxWidth: page.inner,
        alpha,
      });
    }
    drawPill(
      stage,
      piece.left,
      {
        x: rtl ? page.photo.x + page.photo.w - 26 * u : page.photo.x + 26 * u,
        y: page.photo.y + page.photo.h - 66 * u,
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
    const gap = 26 * u;
    const h = (area.bottom - area.top - gap) / 2;
    // As near the photo's own shape as the row allows: the garment shows whole.
    const w = Math.min(520 * u, h * 0.8);
    pieces.forEach((piece, index) => {
      // The first photo stands at the reading end, the second across from it.
      const right = (index === 0) !== rtl;
      const y = area.top + index * (h + gap);
      const photo: Box = { x: right ? W - w : 0, y, w, h };
      drawPhoto(stage, piece, photo, { after: index * 0.08 });
      const alpha = arrive(stage, 0.25 + index * 0.1);
      const left = right ? 64 * u : w + 52 * u;
      const room = W - w - 116 * u;
      const x = rtl ? left + room : left;
      const k = Math.min(1, h / (470 * u));
      const block =
        ((piece.percent ? 78 : 0) + (piece.kind ? 48 : 0) + 88 + (piece.sizes ? 48 : 0) + 92) *
        k *
        u;
      let at = y + (h - block) / 2;
      if (piece.percent) {
        drawPill(
          stage,
          `${deckOff(stage, piece)}`,
          { x, y: at + 28 * k * u, size: 27 * k, side: "start", alpha },
          bold,
        );
        at += 78 * k * u;
      }
      at += drawName(
        stage,
        piece,
        { x, y: at, size: 70 * k, maxWidth: room, side: "start", alpha },
        base,
      );
      if (piece.sizes) {
        drawText(stage, piece.sizes, {
          x,
          y: at,
          size: 28 * k,
          color: base.soft,
          side: "start",
          alpha,
        });
        at += 48 * k * u;
      }
      drawPrice(
        stage,
        piece,
        { x, y: at + 72 * k * u, size: 76 * k, side: "start", maxWidth: room, alpha },
        base,
      );
      drawPill(
        stage,
        piece.left,
        {
          x: rtl ? photo.x + w - 24 * u : photo.x + 24 * u,
          y: y + h - 44 * u,
          size: 25,
          side: "start",
          alpha,
        },
        bold,
      );
    });
  },
};

const deckOff = ({ deck, rtl }: Stage, piece: DeckPiece) =>
  rtl ? `${deck.words.off} ${piece.percent}` : `${piece.percent} ${deck.words.off}`;
