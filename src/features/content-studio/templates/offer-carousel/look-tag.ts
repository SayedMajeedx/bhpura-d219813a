import { drawShade, luminance } from "@/features/content-studio/engine/draw";
import type { DeckPiece } from "@/features/content-studio/engine/offer-deck";
import { coverWords } from "@/features/content-studio/templates/offer-carousel/cover-words";
import {
  arrive,
  drawChrome,
  drawName,
  drawPhoto,
  drawPill,
  drawPrice,
  drawRow,
  drawText,
  fillGround,
  WHITE,
  type Paint,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

/** The tag's paper: whichever of the store's two grounds is the light one. */
const paperOf = ({ base, bold }: Stage) =>
  luminance(base.ground) >= luminance(bold.ground) ? base : bold;

/** A tag hung a moment ago: it swings, and comes to rest at `rest` (radians). */
const swing = (at: number, rest: number) =>
  rest + Math.exp(-3.2 * Math.max(0, at)) * Math.cos(at * 9) * 0.22;

/**
 * A shop's paper tag on its thread, hung from the hole at (`x`, `y`): `inside` draws on it with the
 * hole at the origin, the paper `w` wide and `h` tall under it.
 */
function drawTag(
  stage: Stage,
  {
    x,
    y,
    w,
    h,
    rest,
    thread,
  }: { x: number; y: number; w: number; h: number; rest: number; thread: number },
  inside: (paper: Paint) => void,
) {
  const { ctx, u, at } = stage;
  const paper = paperOf(stage);
  const angle = swing(at, rest);
  const cut = Math.min(w * 0.16, 70 * u);
  const head = 46 * u;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // The paper, its two upper corners cut, with the shade it throws on the garment.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.34)";
  ctx.shadowBlur = 44 * u;
  ctx.shadowOffsetY = 16 * u;
  ctx.fillStyle = paper.ground;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + cut, -head);
  ctx.lineTo(w / 2 - cut, -head);
  ctx.lineTo(w / 2, -head + cut);
  ctx.lineTo(w / 2, h - head);
  ctx.lineTo(-w / 2, h - head);
  ctx.lineTo(-w / 2, -head + cut);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // The eyelet, and the thread through it.
  ctx.beginPath();
  ctx.arc(0, 0, 13 * u, 0, Math.PI * 2);
  ctx.fillStyle = paper.ink;
  ctx.fill();
  ctx.strokeStyle = paper.ground;
  ctx.lineWidth = 3.5 * u;
  ctx.lineCap = "round";
  // A loop of thread, thrown a little to one side.
  const lean = rest > 0 ? 1 : -1;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.4)";
  ctx.shadowBlur = 8 * u;
  ctx.shadowOffsetY = 4 * u;
  ctx.beginPath();
  ctx.moveTo(-3 * u, 0);
  ctx.bezierCurveTo(-46 * u, -thread * 0.45, -34 * u, -thread, lean * 14 * u, -thread);
  ctx.bezierCurveTo(48 * u, -thread, 40 * u, -thread * 0.4, 3 * u, 0);
  ctx.stroke();
  ctx.restore();
  inside(paper);
  ctx.restore();
}

/** A stitched line across the tag. */
function stitches({ ctx, u }: Stage, w: number, y: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 * u;
  ctx.setLineDash?.([12 * u, 9 * u]);
  ctx.beginPath();
  ctx.moveTo(-w / 2, y);
  ctx.lineTo(w / 2, y);
  ctx.stroke();
  ctx.restore();
}

/** What a piece's tag says: its name, its sizes, the saving and the two prices. */
function pieceTag(stage: Stage, piece: DeckPiece, paper: Paint, w: number, size: number) {
  const { u, deck, rtl } = stage;
  const inner = w - size * 0.9 * u;
  let y = 34 * u;
  y += drawName(stage, piece, { x: 0, y, size, maxWidth: inner, side: "center" }, paper);
  if (piece.sizes) {
    drawText(stage, piece.sizes, { x: 0, y, size: size * 0.42, color: paper.soft });
    y += size * 0.66 * u;
  }
  y += 14 * u;
  stitches(stage, inner, y, paper.line);
  y += 16 * u;
  if (piece.percent) {
    y += size * 0.56 * u;
    const off = { text: deck.words.off, size: size * 0.5, weight: 500, color: paper.ink };
    const percent = { text: piece.percent, size: size * 0.6, weight: 700, color: paper.ink };
    drawRow(
      stage,
      // "خصم 30%", "30% off".
      rtl ? [off, percent] : [percent, off],
      { x: 0, y, gap: 12, maxWidth: inner },
    );
  }
  drawPrice(
    stage,
    piece,
    { x: 0, y: y + size * 1.16 * u, size: size * 1.12, maxWidth: inner },
    paper,
  );
}

/** The paper a piece's tag needs, in reference pixels. */
const tagHeight = (piece: DeckPiece, size: number) =>
  46 +
  34 +
  (piece.kind ? Math.max(22, size * 0.42) * 1.62 : 0) +
  size * 1.22 +
  (piece.sizes ? size * 0.66 : 0) +
  30 +
  (piece.percent ? size * 0.56 : 0) +
  (piece.now ? size * 1.16 : 0) +
  34;

/** Tag: each price on a paper tag hung over the garment. */
export const tag = {
  cover(stage: Stage, pieces: DeckPiece[]) {
    const { W, H, u, ctx } = stage;
    drawPhoto(stage, pieces[0], { x: 0, y: 0, w: W, h: H });
    drawShade(ctx, W, H, { height: 0.26, alpha: 0.55 }, { from: 0.72, alpha: 0.72 });
    const area = drawChrome(stage, WHITE, { onPhoto: true, rule: false });
    const w = 740 * u;
    const words = coverWords(stage, { maxWidth: w - 110 * u, side: "center", scale: 0.84 });
    const h = words.height + 150 * u;
    const top = area.bottom - h + 10 * u;
    drawTag(stage, { x: W / 2, y: top, w, h, rest: -0.045, thread: 230 * u }, (paper) =>
      words.draw(0, 48 * u, paper),
    );
  },

  single(stage: Stage, piece: DeckPiece) {
    const { W, H, u, ctx, rtl, bold } = stage;
    drawPhoto(stage, piece, { x: 0, y: 0, w: W, h: H });
    drawShade(ctx, W, H, { height: 0.24, alpha: 0.5 }, { from: 0.74, alpha: 0.72 });
    const area = drawChrome(stage, WHITE, { onPhoto: true, rule: false });
    const w = 410 * u;
    const h = tagHeight(piece, 66) * u;
    // On the reading side, clear of the piece's middle.
    const x = rtl ? W - 60 * u - w / 2 : 60 * u + w / 2;
    drawTag(
      stage,
      { x, y: area.bottom - h + 30 * u, w, h, rest: rtl ? 0.05 : -0.05, thread: 210 * u },
      (paper) => pieceTag(stage, piece, paper, w, 66),
    );
    drawPill(
      stage,
      piece.left,
      {
        x: rtl ? 60 * u : W - 60 * u,
        y: area.bottom - 40 * u,
        size: 28,
        side: "end",
        alpha: arrive(stage, 0.4),
      },
      bold,
    );
  },

  pair(stage: Stage, pieces: DeckPiece[]) {
    const { W, u, base, bold, rtl } = stage;
    fillGround(stage, base);
    const area = drawChrome(stage, base);
    const margin = 40 * u;
    const gap = 20 * u;
    const w = (W - 2 * margin - gap) / 2;
    const size = 52;
    const h = area.bottom - area.top - 90 * u;
    pieces.forEach((piece, index) => {
      const place = rtl ? 1 - index : index;
      const x = margin + place * (w + gap);
      drawPhoto(stage, piece, { x, y: area.top, w, h }, { radius: 10, after: index * 0.08 });
      const tagH = tagHeight(piece, size) * u;
      const tagW = 360 * u;
      drawTag(
        stage,
        {
          x: x + w / 2,
          y: area.bottom - tagH + 40 * u,
          w: tagW,
          h: tagH,
          rest: index === 0 ? -0.04 : 0.045,
          thread: 150 * u,
        },
        (paper) => pieceTag(stage, piece, paper, tagW, size),
      );
      drawPill(
        stage,
        piece.left,
        {
          x: rtl ? x + w - 22 * u : x + 22 * u,
          y: area.top + 46 * u,
          size: 25,
          side: "start",
          alpha: arrive(stage, 0.3),
        },
        bold,
      );
    });
  },
};
