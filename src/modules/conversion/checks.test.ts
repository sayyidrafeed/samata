import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPage, numbersIn } from "./checks.ts";
import type { ExtractedElement } from "../../shared/domain.ts";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 2 ** 32;

    return seed / 2 ** 32;
  };
}

// A slide holding one table of distinct numbers: the source text layer contains exactly its cells.
function slide(seed: number) {
  const r = rng(seed);
  const rows = 2 + Math.floor(r() * 4);
  const cols = 2 + Math.floor(r() * 3);
  const used = new Set<number>();

  const fresh = () => {
    let n: number;

    do n = 10 + Math.floor(r() * 9000);
    while (used.has(n));
    used.add(n);

    return n;
  };

  const header = Array.from({ length: cols }, (_, c) => `Kolom ${String.fromCharCode(65 + c)}`);

  const body = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => String(fresh())),
  );

  const element = (table = { header, rows: body }): ExtractedElement => ({
    bbox: [100, 100, 900, 900],
    content: { kind: "table", caption: "Tabel", table },
  });

  const source = [header.join(" "), ...body.map((row) => row.join(" "))].join("\n");

  return { r, header, body, element, source, fresh };
}

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

test("a faithful conversion raises no flags", () => {
  for (const seed of SEEDS) {
    const s = slide(seed);
    const checks = checkPage({ text: s.source, number: 1 }, [s.element()], [s.element()]);
    assert.deepEqual(checks, [[]], `seed ${seed}`);
  }
});

test("every changed number is flagged as invented and as a cell mismatch at its position", () => {
  for (const seed of SEEDS) {
    const s = slide(seed);
    const row = Math.floor(s.r() * s.body.length);
    const col = Math.floor(s.r() * s.header.length);
    const wrong = String(s.fresh());
    const body = s.body.map((r) => [...r]);
    body[row]![col] = wrong;

    const [checks] = checkPage(
      { text: s.source, number: 1 },
      [s.element({ header: s.header, rows: body })],
      [s.element()],
    );

    const invented = checks!.find((c) => c.code === "invented-number");
    assert.ok(invented?.message.includes(wrong), `seed ${seed}: invented ${wrong} not flagged`);
    const cell = checks!.find((c) => c.code === "table-cell");
    assert.deepEqual(cell?.cells, [[row + 1, col]], `seed ${seed}`);
  }
});

test("every dropped number is reported as missing", () => {
  for (const seed of SEEDS) {
    const s = slide(seed);
    const row = Math.floor(s.r() * s.body.length);
    const col = Math.floor(s.r() * s.header.length);
    const dropped = s.body[row]![col]!;
    const body = s.body.map((r) => [...r]);
    body[row]![col] = "";

    const [checks] = checkPage(
      { text: s.source, number: 1 },
      [s.element({ header: s.header, rows: body })],
      [s.element()],
    );

    const missing = checks!.find((c) => c.code === "missing-numbers");
    assert.ok(missing?.message.includes(dropped), `seed ${seed}: dropped ${dropped} not reported`);
  }
});

test("a second extraction with a different shape flags the whole table", () => {
  const s = slide(7);
  const shorter = { header: s.header, rows: s.body.slice(1) };
  const [checks] = checkPage({ text: s.source, number: 1 }, [s.element()], [s.element(shorter)]);
  assert.ok(checks!.some((c) => c.code === "table-shape"));
});

test("Indonesian and English number formats are treated as the same value", () => {
  assert.deepEqual(
    [...numbersIn("Rp1.250.000 dan 3,5%").keys()],
    [...numbersIn("1250000 and 3.5 %").keys()],
  );
});

test("pages without a text layer are flagged as unchecked, never as passing", () => {
  const s = slide(3);
  const [checks] = checkPage({ text: "", number: 1 }, [s.element()], [s.element()]);
  assert.deepEqual(
    checks!.map((c) => c.code),
    ["no-text-layer"],
  );
});

test("a table pasted as an image is flagged as unchecked, not as invented numbers", () => {
  for (const seed of SEEDS) {
    const s = slide(seed);

    const [checks] = checkPage(
      { text: s.header.join(" "), number: 1 },
      [s.element()],
      [s.element()],
    );

    assert.deepEqual(
      checks!.map((c) => c.code),
      ["unverifiable-numbers"],
      `seed ${seed}`,
    );
  }
});

test("the slide's own number in the corner is not reported as dropped, other numbers still are", () => {
  const s = slide(5);
  const [kept] = checkPage({ text: `${s.source}\n14`, number: 14 }, [s.element()], [s.element()]);
  assert.deepEqual(kept, []);

  const [dropped] = checkPage(
    { text: `${s.source}\n15`, number: 14 },
    [s.element()],
    [s.element()],
  );

  assert.deepEqual(
    dropped!.map((c) => c.code),
    ["missing-numbers"],
  );
});

test("a value moved into the wrong row is caught even though it appears elsewhere on the slide", () => {
  const table = {
    header: ["Kelas", "Frekuensi"],
    rows: [
      ["10", "2"],
      ["20", "8"],
      ["30", "5"],
    ],
  };

  const source = "Kelas Frekuensi\n10   2\n20   8\n30   5";
  const swapped = { ...table, rows: [["10", "8"], ...table.rows.slice(1)] };

  const element = (t: typeof table): ExtractedElement => ({
    bbox: [100, 100, 900, 900],
    content: { kind: "table", caption: "Tabel", table: t },
  });

  const [checks] = checkPage({ text: source, number: 1 }, [element(swapped)], [element(swapped)]);
  const row = checks!.find((c) => c.code === "row-mismatch");

  assert.deepEqual(row?.cells, [[1, 1]]);
});
