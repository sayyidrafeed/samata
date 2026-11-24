import { test } from "node:test";
import assert from "node:assert/strict";
import type { Check, Element, Status } from "@samata/api/domain";
import { nextAfter, sheetNumbers } from "./queue.ts";

const flag: Check = { code: "invented-number", message: "Not found on the source slide: 381." };

function el(id: string, status: Status, flagged = false, page = 1, ord = 0): Element {
  return {
    id,
    deckId: "d",
    page,
    ord,
    bbox: [0, 0, 1000, 1000],
    status,
    version: 1,
    author: "ai",
    content: { kind: "paragraph", text: id },
    checks: flagged ? [flag] : [],
  };
}

test("after a decision the next item is the one below it, flagged items first", () => {
  const before = [
    el("a", "draft"),
    el("f1", "draft", true),
    el("b", "draft"),
    el("f2", "draft", true),
  ];

  const decide = (id: string) =>
    before.map((e) => (e.id === id ? { ...e, status: "accepted" as const } : e));

  // Queue order is f1, f2, a, b.
  assert.equal(nextAfter(before, decide("f1"), "f1"), "f2");
  assert.equal(nextAfter(before, decide("f2"), "f2"), "a");
  assert.equal(nextAfter(before, decide("b"), "b"), "f1");

  const allDone = before.map((e) => ({ ...e, status: "accepted" as const }));

  assert.equal(nextAfter(before, allDone, "b"), null);
});

test("sheet numbers count items within each slide in slide order", () => {
  const numbers = sheetNumbers([
    el("x", "draft", false, 3, 5),
    el("y", "draft", false, 3, 1),
    el("z", "draft", false, 1, 0),
  ]);

  assert.deepEqual([numbers.get("z"), numbers.get("y"), numbers.get("x")], ["1.1", "3.1", "3.2"]);
});
