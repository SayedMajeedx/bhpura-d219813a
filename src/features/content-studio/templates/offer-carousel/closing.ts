import { drawBrandMark } from "@/features/content-studio/engine/brand-mark";
import { roundedRect } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import {
  arrive,
  drawChrome,
  drawContact,
  drawFitted,
  drawName,
  drawPhoto,
  drawPrice,
  drawText,
  endX,
  fillGround,
  fitLines,
  footY,
  headY,
  measureAt,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

/** Up to this many pieces, the list is one column with the sizes said. */
const ONE_COLUMN = 6;

/** Every piece with its prices on one page: the slide a shopper keeps. */
export function drawListSlide(stage: Stage, pieces: DeckPiece[]) {
  const { W, u, base, deck, ctx, rtl } = stage;
  fillGround(stage, base);
  const area = drawChrome(stage, base);
  const margin = 64 * u;
  const title = fitLines(stage, deck.words.list, {
    maxWidth: W - 2 * margin,
    maxLines: 1,
    min: 36,
    max: 58,
  });
  drawFitted(stage, title, {
    x: W / 2,
    y: area.top - 10 * u,
    color: base.ink,
    alpha: arrive(stage, 0.05),
  });
  const top = area.top + title.height + 16 * u;
  const columns = pieces.length <= ONE_COLUMN ? 1 : 2;
  const rows = Math.ceil(pieces.length / columns);
  const gap = columns === 2 ? 40 * u : 0;
  const colW = (W - 2 * margin - gap) / columns;
  const rowH = Math.min((area.bottom - top) / rows, (columns === 1 ? 176 : 156) * u);
  const start = top + (area.bottom - top - rowH * rows) / 2;
  const k = Math.min(1, rowH / ((columns === 1 ? 150 : 128) * u));
  pieces.forEach((piece, index) => {
    const column = Math.floor(index / rows);
    const row = index % rows;
    const x = margin + (rtl ? columns - 1 - column : column) * (colW + gap);
    const y = start + row * rowH;
    const alpha = arrive(stage, 0.1 + row * 0.05 + column * 0.08);
    const near = rtl ? x + colW : x;
    const far = rtl ? x : x + colW;
    const inward = rtl ? -1 : 1;
    if (row > 0) {
      ctx.fillStyle = base.line;
      ctx.fillRect(x, y, colW, Math.max(1, 1.5 * u));
    }
    const thumbH = rowH - 20 * u;
    const thumbW = thumbH * 0.78;
    ctx.save();
    ctx.globalAlpha *= alpha;
    drawPhoto(
      stage,
      piece,
      { x: rtl ? near - thumbW : near, y: y + 10 * u, w: thumbW, h: thumbH },
      { radius: deck.look === "boutique" ? 12 : 0 },
    );
    ctx.restore();
    const words = near + inward * (thumbW + 22 * u);
    const single = { ...piece, kind: null };
    if (columns === 1) {
      const nameY = y + rowH / 2 - (piece.sizes ? 44 : 28) * k * u;
      const nameH = drawName(
        stage,
        single,
        { x: words, y: nameY, size: 46 * k, maxWidth: colW * 0.36, side: "start", alpha },
        base,
      );
      if (piece.sizes) {
        drawText(stage, piece.sizes, {
          x: words,
          y: nameY + nameH,
          size: Math.max(20, 25 * k),
          color: base.soft,
          side: "start",
          alpha,
        });
      }
      drawPrice(
        stage,
        piece,
        {
          x: far,
          y: y + rowH / 2 + 18 * k * u,
          size: 54 * k,
          side: "end",
          maxWidth: colW * 0.44,
          alpha,
        },
        base,
      );
      return;
    }
    const room = colW - thumbW - 22 * u;
    drawName(
      stage,
      single,
      {
        x: words,
        y: y + rowH / 2 - 48 * k * u,
        size: 38 * k,
        maxWidth: room,
        side: "start",
        alpha,
      },
      base,
    );
    drawPrice(
      stage,
      piece,
      {
        x: words,
        y: y + rowH / 2 + 38 * k * u,
        size: 42 * k,
        side: "start",
        maxWidth: room,
        alpha,
      },
      base,
    );
  });
}

/** Where to order, the store's last word and when it all ends. */
export function drawOrderSlide(stage: Stage) {
  const { W, H, u, bold, deck, ctx, scene, page } = stage;
  fillGround(stage, bold);
  const square = scene.format === "square";
  const foot = footY(stage);
  const mark = drawBrandMark(ctx, scene.brand, {
    x: W / 2,
    y: H * (square ? 0.2 : 0.24),
    u,
    align: "center",
    height: square ? 150 : 190,
    maxWidth: 640,
    limit: 800,
    onPhoto: false,
    ink: bold.ink,
  });
  if (page.total > 1) {
    drawText(stage, `${page.index + 1}/${page.total}`, {
      x: endX(stage, 64 * u),
      y: headY(stage),
      size: 26,
      color: bold.soft,
      side: "end",
      baseline: "middle",
    });
  }
  const maxWidth = W - 160 * u;
  // On one line while it stays large, else on two.
  const max = square ? 68 : 88;
  const oneLine = measureAt(stage, deck.ask, { weight: 600, face: "display" })(56)(deck.ask);
  const maxLines = oneLine <= maxWidth ? 1 : 2;
  const ask = fitLines(stage, deck.ask, { maxWidth, maxLines, min: 44, max });
  const closing = fitLines(stage, deck.closing, {
    maxWidth,
    maxLines: 3,
    min: 28,
    max: 42,
    weight: 400,
    face: "body",
    leading: 1.45,
  });
  const pillH = 104 * u;
  const pillY = foot - 130 * u;
  const top = mark.bottom;
  const block =
    ask.height + (closing.height ? closing.height + 30 * u : 0) + (deck.ends ? 80 * u : 0);
  let y = top + Math.max(30 * u, (pillY - pillH / 2 - top - block) / 2);
  const alpha = arrive(stage, 0.15);
  drawFitted(stage, ask, { x: W / 2, y, color: bold.ink, alpha });
  y += ask.height + 30 * u;
  if (closing.height) {
    drawFitted(stage, closing, { x: W / 2, y, color: bold.soft, alpha: arrive(stage, 0.25) });
    y += closing.height + 30 * u;
  }
  if (deck.ends) {
    drawText(stage, deck.ends, {
      x: W / 2,
      y,
      size: 38,
      weight: 600,
      color: bold.ink,
      alpha: arrive(stage, 0.35),
    });
  }
  if (scene.brand.contact || scene.brand.handle) {
    const w = W - 200 * u;
    ctx.save();
    ctx.globalAlpha *= arrive(stage, 0.4);
    roundedRect(ctx, { x: W / 2 - w / 2, y: pillY - pillH / 2, w, h: pillH }, pillH / 2);
    ctx.fillStyle = bold.ink;
    ctx.fill();
    ctx.restore();
    const inverse = { ...bold, ink: bold.ground };
    drawContact(stage, inverse, { x: W / 2, y: pillY, size: 38, maxWidth: w - 90 * u });
  }
}
