import { test, expect } from "bun:test";
import { parsePageReply } from "./extract.ts";

const reply = JSON.stringify({
  elements: [{ bbox: [70, 50, 150, 720], content: { kind: "heading", text: "Judul" } }],
});

test("a model reply parses with or without a code fence", () => {
  expect(parsePageReply(reply)).toEqual(parsePageReply("```json\n" + reply + "\n```"));
  expect(parsePageReply(reply)[0]?.content).toEqual({ kind: "heading", text: "Judul" });
});

test("a truncated reply or an unknown element kind is refused, not half-used", () => {
  expect(() => parsePageReply(reply.slice(0, -10))).toThrow();
  expect(() =>
    parsePageReply(JSON.stringify({ elements: [{ bbox: [0, 0, 1, 1], content: { kind: "x" } }] })),
  ).toThrow();
});

test("a single-element nested bbox array from smaller vision models is unwrapped cleanly", () => {
  const nested = JSON.stringify({
    elements: [{ bbox: [[70, 50, 150, 720]], content: { kind: "heading", text: "Judul" } }],
  });

  expect(parsePageReply(nested)).toEqual(parsePageReply(reply));
});
