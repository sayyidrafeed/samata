import { test } from "node:test";
import assert from "node:assert/strict";
import { releasedSlides } from "./gate.ts";
import type { Content, Deck, Element, Status } from "../../shared/domain.ts";

const deck: Deck = {
  id: "d1",
  title: "Deck",
  course: "Course",
  pageCount: 3,
  mode: "fixture",
  model: "fixture",
  state: "ready",
  error: null,
};

function contentWith(marker: string, kind: number): Content {
  switch (kind) {
    case 0:
      return { kind: "heading", text: `Judul ${marker}` };
    case 1:
      return { kind: "paragraph", text: `Kalimat ${marker}. Kalimat kedua.` };
    case 2:
      return { kind: "list", ordered: false, items: [`butir ${marker}`] };
    case 3:
      return {
        kind: "table",
        caption: "T",
        table: { header: ["A", "B"], rows: [[`x`, `sel ${marker}`]] },
      };
    default:
      return {
        kind: "figure",
        figureType: "chart",
        alt: `grafik ${marker}`,
        longDescription: "panjang",
        data: null,
        unreadable: [],
      };
  }
}

test("students receive accepted elements and never the content of draft or rejected ones", () => {
  const statuses: Status[] = ["draft", "accepted", "rejected"];
  let seed = 42;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;

  for (let round = 0; round < 300; round++) {
    const elements: Element[] = Array.from({ length: 12 }, (_, i) => ({
      id: `e${i}`,
      deckId: deck.id,
      page: 1 + (i % 3),
      ord: i,
      bbox: [0, 0, 1000, 1000],
      status: statuses[Math.floor(next() * 3)]!,
      version: 1,
      author: "ai",
      content: contentWith(`MARK${round}x${i}Z`, Math.floor(next() * 5)),
      checks: [],
    }));

    // What the student API sends is exactly this payload, serialized.
    const sent = JSON.stringify(releasedSlides(deck, elements));

    for (const el of elements) {
      const marker = `MARK${round}x${el.id.slice(1)}Z`;

      assert.equal(
        sent.includes(marker),
        el.status === "accepted",
        `round ${round}: ${el.status} ${el.content.kind} ${el.id}`,
      );
    }
  }
});

test("a slide's first released heading becomes its title, and drafts are counted, not sent", () => {
  const el = (id: string, status: Status, content: Content, ord: number): Element => ({
    id,
    deckId: deck.id,
    page: 1,
    ord,
    bbox: [0, 0, 1000, 1000],
    status,
    version: 1,
    author: "ai",
    content,
    checks: [],
  });

  const [slide] = releasedSlides({ ...deck, pageCount: 1 }, [
    el("h", "accepted", { kind: "heading", text: "Tujuan" }, 0),
    el("p", "accepted", { kind: "paragraph", text: "Isi." }, 1),
    el("d", "draft", { kind: "paragraph", text: "Belum." }, 2),
  ]);

  assert.equal(slide!.title, "Tujuan");
  assert.deepEqual(
    slide!.items.map((i) => i.id),
    ["p"],
  );
  assert.equal(slide!.held, 1);
});
