import { expect, test } from "bun:test";
import type { ExtractedElement } from "../src/shared/domain.ts";
import { gradePage, iou } from "./graders.ts";

const table: ExtractedElement = {
  bbox: [180, 50, 480, 600],
  content: {
    kind: "table",
    caption: "Jumlah mahasiswa",
    table: {
      header: ["Prodi", "Total"],
      rows: [
        ["Informatika", "599"],
        ["Sains Data", "293"],
      ],
    },
  },
};

const heading: ExtractedElement = {
  bbox: [60, 50, 140, 700],
  content: { kind: "heading", text: "Jumlah Mahasiswa 2026" },
};

const gold = [heading, table];

test("a perfect conversion scores 1 on every metric", () => {
  const score = gradePage(gold, gold);

  for (const value of Object.values(score)) expect(value).toBe(1);
});

test("nothing predicted scores 0 recall and leaves precision unmeasured", () => {
  const score = gradePage(gold, []);

  expect(score.elementRecall).toBe(0);
  expect(score.numberRecall).toBe(0);
  expect(score.cellAccuracy).toBe(0);
  expect(score.numberPrecision).toBeNull();
});

test("one wrong cell costs exactly one cell, and the wrong number counts against precision", () => {
  const wrong: ExtractedElement = {
    ...table,
    content: {
      ...table.content,
      kind: "table",
      caption: "Jumlah mahasiswa",
      table: {
        header: ["Prodi", "Total"],
        rows: [
          ["Informatika", "599"],
          ["Sains Data", "298"],
        ],
      },
    },
  };

  const score = gradePage(gold, [heading, wrong]);

  expect(score.cellAccuracy).toBe(5 / 6);
  expect(score.numberRecall).toBe(2 / 3);
  expect(score.numberPrecision).toBe(2 / 3);
});

test("a table read as paragraphs is found but typed wrong, and its cells count as missing", () => {
  const asText: ExtractedElement = {
    bbox: table.bbox,
    content: { kind: "paragraph", text: "Informatika 599 Sains Data 293" },
  };

  const score = gradePage(gold, [heading, asText]);

  expect(score.elementRecall).toBe(1);
  expect(score.kindAccuracy).toBe(0.5);
  expect(score.cellAccuracy).toBe(0);
  expect(score.numberRecall).toBe(1);
});

test("box overlap is 1 for the same box, 0 for disjoint boxes, and symmetric", () => {
  expect(iou([0, 0, 10, 10], [0, 0, 10, 10])).toBe(1);
  expect(iou([0, 0, 10, 10], [20, 20, 30, 30])).toBe(0);
  expect(iou([0, 0, 10, 10], [5, 5, 15, 15])).toBe(iou([5, 5, 15, 15], [0, 0, 10, 10]));
});
