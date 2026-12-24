import {
  drawFitted,
  drawNumber,
  drawRow,
  drawText,
  fitLines,
  measureAt,
  NUMBER_CAP,
  type Paint,
  type Side,
  type Stage,
} from "@/features/content-studio/templates/offer-carousel/parts";

/** The number a cover sets largest, by the post's shape, in reference pixels. */
const NUMBER_SIZE = { story: 360, portrait: 300, square: 210 } as const;

/**
 * The cover's words: the offer's name, then either the store's own line set large or the offer's
 * number, then how many pieces it is on and when it ends. Measured before it is drawn, so the
 * photos take the room the words leave.
 */
export function coverWords(
  stage: Stage,
  { maxWidth, side, scale = 1 }: { maxWidth: number; side: Side; scale?: number },
) {
  const { deck, scene, u } = stage;
  const eyebrow = fitLines(stage, deck.eyebrow, {
    maxWidth,
    maxLines: 1,
    min: 24,
    max: 36 * Math.max(scale, 0.8),
    weight: 500,
    face: "body",
  });
  const title = fitLines(stage, deck.title, {
    maxWidth,
    maxLines: 3,
    min: 44,
    max: (scene.format === "square" ? 104 : 128) * scale,
    leading: 1.24,
  });
  const number = deck.title ? null : deck.number;
  let size = NUMBER_SIZE[scene.format] * scale;
  const lead = 58 * Math.max(scale, 0.7);
  if (number) {
    // The digits and the unit beside them are one line: as large as it fits.
    const wide = (at: number) =>
      measureAt(stage, number.value, { weight: 600 })(at)(number.value) +
      (number.unit ? measureAt(stage, number.unit)(at * 0.26)(number.unit) + at * 0.1 * u : 0);
    const needed = wide(size);
    if (needed > maxWidth) size *= maxWidth / needed;
  }
  // With its own words on the cover, the offer's number joins the line under them.
  const small =
    deck.title && deck.number
      ? [
          { text: deck.number.lead, strong: false },
          { text: deck.number.value, strong: true },
          { text: deck.number.unit, strong: false },
          { text: "·", strong: false },
        ]
      : [];
  const tail = [deck.line, deck.line && deck.ends ? "·" : "", deck.ends ?? ""]
    .filter(Boolean)
    .map((text) => ({ text, strong: false }));
  const line = [...small.filter((run) => run.text), ...tail];
  if (line.length > 0 && line[line.length - 1].text === "·") line.pop();

  const gap = 18 * u;
  const parts = {
    eyebrow: eyebrow.lines.length ? eyebrow.height + gap : 0,
    title: title.lines.length ? title.height + gap : 0,
    lead: number?.lead ? lead * 1.3 * u : 0,
    number: number ? size * NUMBER_CAP * u + 34 * u : 0,
    line: line.length ? 36 * 1.3 * u : 0,
  };
  const height = parts.eyebrow + parts.title + parts.lead + parts.number + parts.line;

  const draw = (x: number, top: number, colors: Paint, alpha = 1) => {
    let y = top;
    drawFitted(stage, eyebrow, { x, y, color: colors.soft, side, alpha });
    y += parts.eyebrow;
    drawFitted(stage, title, { x, y, color: colors.ink, side, alpha });
    y += parts.title;
    if (number) {
      if (number.lead) {
        drawText(stage, number.lead, {
          x,
          y,
          size: lead,
          weight: 600,
          face: "display",
          color: colors.ink,
          side,
          alpha,
        });
        y += parts.lead;
      }
      drawNumber(
        stage,
        number,
        { x, y: y + size * NUMBER_CAP * u, size, maxWidth, side, alpha },
        colors,
      );
      y += parts.number;
    }
    drawRow(
      stage,
      line.map((run) => ({
        text: run.text,
        size: 36,
        weight: run.strong ? 700 : 500,
        color: colors.ink,
      })),
      { x, y: y + 34 * u, side, gap: 12, maxWidth, alpha },
    );
  };
  return { height, draw };
}
