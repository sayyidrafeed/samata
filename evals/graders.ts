import { numbersIn, textOf } from "../src/modules/conversion/checks.ts";
import type { BBox, Content, DataTable, ExtractedElement } from "../src/shared/domain.ts";

// Every score is a share between 0 and 1, or null when the page gives it nothing to measure.
export type PageScore = {
  elementRecall: number | null;
  kindAccuracy: number | null;
  bboxIoU: number | null;
  textRecall: number | null;
  numberRecall: number | null;
  numberPrecision: number | null;
  cellAccuracy: number | null;
};

export const METRICS: readonly (keyof PageScore)[] = [
  "elementRecall",
  "kindAccuracy",
  "bboxIoU",
  "textRecall",
  "numberRecall",
  "numberPrecision",
  "cellAccuracy",
];

// A prediction counts as the same element when its box overlaps the gold box this much.
export const MATCH_IOU = 0.3;

export function iou(a: BBox, b: BBox): number {
  const [ay0 = 0, ax0 = 0, ay1 = 0, ax1 = 0] = a;
  const [by0 = 0, bx0 = 0, by1 = 0, bx1 = 0] = b;
  const h = Math.max(0, Math.min(ay1, by1) - Math.max(ay0, by0));
  const w = Math.max(0, Math.min(ax1, bx1) - Math.max(ax0, bx0));
  const inter = h * w;
  const union = (ay1 - ay0) * (ax1 - ax0) + (by1 - by0) * (bx1 - bx0) - inter;

  return union > 0 ? inter / union : 0;
}

// Greedy one-to-one matching on box overlap, best pairs first.
export function matchElements(gold: ExtractedElement[], predicted: ExtractedElement[]) {
  const pairs = gold
    .flatMap((g, gi) => predicted.map((p, pi) => ({ gi, pi, overlap: iou(g.bbox, p.bbox) })))
    .filter((pair) => pair.overlap >= MATCH_IOU)
    .sort((a, b) => b.overlap - a.overlap);

  const usedGold = new Set<number>();
  const usedPredicted = new Set<number>();
  const matches: { gold: ExtractedElement; predicted: ExtractedElement; overlap: number }[] = [];

  for (const { gi, pi, overlap } of pairs) {
    if (usedGold.has(gi) || usedPredicted.has(pi)) continue;

    usedGold.add(gi);
    usedPredicted.add(pi);
    matches.push({ gold: gold[gi]!, predicted: predicted[pi]!, overlap });
  }

  return matches;
}

const share = (part: number, whole: number) => (whole === 0 ? null : part / whole);
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

const words = (text: string) =>
  new Set(
    text
      .normalize("NFKC")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => w.length >= 3),
  );

function tableOf(c: Content): DataTable | null {
  if (c.kind === "table") return c.table;

  if (c.kind === "figure") return c.data;

  return null;
}

const cell = (s: string | undefined) =>
  (s ?? "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();

function correctCells(gold: DataTable, predicted: DataTable | null) {
  const goldGrid = [gold.header, ...gold.rows];
  const predictedGrid = predicted ? [predicted.header, ...predicted.rows] : [];

  let total = 0;
  let correct = 0;

  for (const [r, row] of goldGrid.entries()) {
    for (const [c, value] of row.entries()) {
      total++;

      if (cell(value) === cell(predictedGrid[r]?.[c])) correct++;
    }
  }

  return { total, correct };
}

export function gradePage(gold: ExtractedElement[], predicted: ExtractedElement[]): PageScore {
  const matches = matchElements(gold, predicted);
  const pageText = (els: ExtractedElement[]) => els.map((e) => textOf(e.content)).join("\n");

  const goldWords = words(pageText(gold));
  const predictedWords = words(pageText(predicted));
  const goldNumbers = numbersIn(pageText(gold));
  const predictedNumbers = numbersIn(pageText(predicted));

  let cells = 0;
  let rightCells = 0;

  for (const g of gold) {
    const goldTable = tableOf(g.content);

    if (!goldTable) continue;

    const match = matches.find((m) => m.gold === g);

    const { total, correct } = correctCells(
      goldTable,
      match ? tableOf(match.predicted.content) : null,
    );

    cells += total;
    rightCells += correct;
  }

  return {
    elementRecall: share(matches.length, gold.length),
    kindAccuracy: share(
      matches.filter((m) => m.gold.content.kind === m.predicted.content.kind).length,
      matches.length,
    ),
    bboxIoU: mean(matches.map((m) => m.overlap)),
    textRecall: share([...goldWords].filter((w) => predictedWords.has(w)).length, goldWords.size),
    numberRecall: share(
      [...goldNumbers.keys()].filter((n) => predictedNumbers.has(n)).length,
      goldNumbers.size,
    ),
    numberPrecision: share(
      [...predictedNumbers.keys()].filter((n) => goldNumbers.has(n)).length,
      predictedNumbers.size,
    ),
    cellAccuracy: share(rightCells, cells),
  };
}
