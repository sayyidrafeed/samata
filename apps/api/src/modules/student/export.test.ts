import assert from "node:assert/strict";
import { test } from "node:test";
import type { Deck } from "../../shared/domain.ts";
import type { StudentSlide } from "./gate.ts";
import { exportHtml, exportMarkdown, hasReleasedContent, safeFilename } from "./export.ts";

const DECK: Deck = {
  id: "deck1",
  title: "Penyajian Data: <Tabel> & Grafik",
  course: "Statistika Dasar",
  pageCount: 2,
  mode: "fixture",
  model: "demo",
  state: "ready",
  error: null,
};

const SLIDES: StudentSlide[] = [
  {
    page: 1,
    title: "Ringkasan",
    items: [
      {
        id: "e1",
        content: { kind: "paragraph", text: "Data disusun rapi. Angka 301 sudah benar." },
      },
      {
        id: "e2",
        content: {
          kind: "table",
          caption: "Jumlah mahasiswa",
          table: {
            header: ["Prodi", "Total"],
            rows: [["Sistem Informasi", "301"]],
          },
        },
      },
    ],
    held: 1,
  },
  {
    page: 2,
    title: "Grafik",
    items: [
      {
        id: "e3",
        content: {
          kind: "figure",
          figureType: "decorative",
          alt: "Hiasan",
          longDescription: "",
          data: null,
          unreadable: [],
        },
      },
      {
        id: "e4",
        content: {
          kind: "figure",
          figureType: "chart",
          alt: "Grafik batang nilai",
          longDescription: "Kelas C tertinggi. Kelas B terendah.",
          data: { header: ["Kelas", "Nilai"], rows: [["C", "81,2"]] },
          unreadable: [],
        },
      },
    ],
    held: 0,
  },
];

test("exportHtml escapes title, renders semantic tables, skips decorative figures and notes held items", () => {
  const html = exportHtml(DECK, SLIDES, "screen-reader");

  assert.match(html, /<html lang="id">/);
  assert.match(html, /Penyajian Data: &lt;Tabel&gt; &amp; Grafik/);
  assert.match(html, /<th scope="col">Prodi<\/th>/);
  assert.match(html, /<th scope="row">Sistem Informasi<\/th>/);
  assert.match(html, /1 bagian di slide ini masih menunggu verifikasi dosen/);
  assert.doesNotMatch(html, /Hiasan/);
  assert.match(html, /Grafik batang nilai/);
});

test("exportMarkdown formats simplified mode with bulleted sentences and list rows", () => {
  const md = exportMarkdown(DECK, SLIDES, "simplified");

  assert.match(md, /- Data disusun rapi\.\n- Angka 301 sudah benar\./);
  assert.match(md, /- Prodi: Sistem Informasi\n- Total: 301/);
  assert.match(md, /> 1 bagian di slide ini masih menunggu verifikasi dosen\./);
  assert.doesNotMatch(md, /Hiasan/);
});

test("hasReleasedContent and safeFilename enforce release gate and clean slugs", () => {
  assert.equal(hasReleasedContent(SLIDES), true);
  assert.equal(hasReleasedContent([{ page: 1, title: null, items: [], held: 2 }]), false);
  assert.equal(
    safeFilename("Penyajian Data: Tabel & Grafik!", "html"),
    "penyajian-data-tabel-grafik.html",
  );
  assert.equal(safeFilename("???", "md"), "materi-samata.md");
});
