import { test } from "node:test";
import assert from "node:assert/strict";
import { checkEdit } from "./edit.ts";

test("an edit with nothing in it is refused on its field, not saved", () => {
  assert.deepEqual(Object.keys(checkEdit({ kind: "heading", text: "  " })), ["field", "message"]);
  assert.deepEqual(Object.keys(checkEdit({ kind: "list", ordered: false, items: ["", " "] })), [
    "field",
    "message",
  ]);
  assert.ok("content" in checkEdit({ kind: "paragraph", text: "Statistika Dasar" }));
});

test("a table row with a missing cell names its row instead of shifting the columns", () => {
  const edit = checkEdit({
    kind: "table",
    caption: "Mahasiswa",
    table: {
      header: ["Prodi", "L", "P", "Total"],
      rows: [
        ["Informatika", "412", "187", "599"],
        ["Sistem Informasi", "268", "569"],
      ],
    },
  });

  assert.ok("field" in edit && edit.field === "grid");
  assert.match(edit.message, /Row 2 has 3 cells but the header has 4/);

  const good = checkEdit({
    kind: "table",
    caption: " Mahasiswa ",
    table: {
      header: ["Prodi", "Total"],
      rows: [
        ["Informatika", " 599 "],
        ["", ""],
      ],
    },
  });

  assert.ok("content" in good && good.content.kind === "table");
  assert.deepEqual(good.content.table.rows, [["Informatika", "599"]]);
});

test("a figure needs a description unless it is decorative", () => {
  const figure = {
    kind: "figure" as const,
    alt: "",
    longDescription: "",
    data: null,
    unreadable: [],
  };

  assert.ok("field" in checkEdit({ ...figure, figureType: "chart" }));
  assert.ok("content" in checkEdit({ ...figure, figureType: "decorative" }));
});
