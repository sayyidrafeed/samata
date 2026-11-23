import { test } from "node:test";
import assert from "node:assert/strict";
import { nextAnchor, parseEdit } from "./views.ts";
import type { Check, Element, Status } from "../../shared/domain.ts";

const flag: Check = { code: "invented-number", message: "Not found on the source slide: 381." };

function el(id: string, status: Status, flagged = false): Element {
  return {
    id,
    deckId: "d",
    page: 1,
    ord: 0,
    bbox: [0, 0, 1000, 1000],
    status,
    version: 1,
    author: "ai",
    content: { kind: "paragraph", text: id },
    checks: flagged ? [flag] : [],
  };
}

test("an edit with nothing in it is refused on its field, not saved", () => {
  assert.deepEqual(Object.keys(parseEdit("heading", { text: "  " })), ["field", "message"]);
  assert.deepEqual(Object.keys(parseEdit("list", { items: "\n\n" })), ["field", "message"]);
  assert.ok("content" in parseEdit("paragraph", { text: "Statistika Dasar" }));
});

test("a table row with a missing cell names its line instead of shifting the columns", () => {
  const edit = parseEdit("table", {
    caption: "Mahasiswa",
    grid: "Prodi | L | P | Total\nInformatika | 412 | 187 | 599\nSistem Informasi | 268 | 569",
  });

  assert.ok("field" in edit && edit.field === "grid");
  assert.match(edit.message, /Line 3 has 3 cells but the header has 4/);

  const good = parseEdit("table", {
    caption: "Mahasiswa",
    grid: "Prodi | Total\nInformatika | 599",
  });

  assert.ok("content" in good);
});

test("a figure needs a description unless it is decorative", () => {
  assert.ok("field" in parseEdit("figure", { figureType: "chart", alt: "" }));
  assert.ok("content" in parseEdit("figure", { figureType: "decorative", alt: "" }));
});

test("after a decision the page lands on the item below it, flagged items first", () => {
  const before = [
    el("a", "draft"),
    el("f1", "draft", true),
    el("b", "draft"),
    el("f2", "draft", true),
  ];

  const decide = (id: string) =>
    before.map((e) => (e.id === id ? { ...e, status: "accepted" as const } : e));

  // Queue order is f1, f2, a, b.
  assert.equal(nextAnchor(before, decide("f1"), "f1"), "f2");
  assert.equal(nextAnchor(before, decide("f2"), "f2"), "a");
  assert.equal(nextAnchor(before, decide("b"), "b"), "f1");

  const allDone = before.map((e) => ({ ...e, status: "accepted" as const }));

  assert.equal(nextAnchor(before, allDone, "b"), "progress");
});
