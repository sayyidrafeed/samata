// Builds the sample lecture deck (a PDF with a real text layer) and its recorded extraction fixture.
// The fixture content is hand-written to mimic model output, with two planted problems, so the
// review flow can be shown without an API key. Bounding boxes are measured from the rendered slides.
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { BBox, type Content, type ExtractedElement } from "../src/shared/domain.ts";

const OUT = new URL("../fixtures/statistika/", import.meta.url);

const W = 1280;
const H = 720;

const css = `
@page { size: ${W}px ${H}px; margin: 0 }
* { box-sizing: border-box; margin: 0 }
body { font-family: Helvetica, Arial, sans-serif; color: #1d2433 }
.slide { width: ${W}px; height: ${H}px; padding: 56px 72px; page-break-after: always; position: relative; background: #fbfaf7 }
h1 { font-size: 54px; margin-top: 180px } h2 { font-size: 40px; margin-bottom: 28px }
.sub { font-size: 26px; color: #5a6275; margin-top: 18px }
li { font-size: 28px; margin: 14px 0 14px 32px } p { font-size: 26px; line-height: 1.45; max-width: 1050px }
table { border-collapse: collapse; font-size: 26px } td, th { border: 1px solid #b8bdc8; padding: 12px 22px; text-align: left }
th { background: #e8ebf1 }
svg text { font-family: Helvetica, Arial, sans-serif }
`;

const bars = [
  ["A", "72,5", 72.5],
  ["B", "68,0", 68.0],
  ["C", "81,2", 81.2],
  ["D", "75,4", 75.4],
] as const;

const chart = `<svg data-el="chart" width="760" height="440" viewBox="0 0 760 440">
<line x1="70" y1="390" x2="740" y2="390" stroke="#1d2433"/><line x1="70" y1="20" x2="70" y2="390" stroke="#1d2433"/>
${[0, 25, 50, 75, 100].map((v) => `<text x="58" y="${390 - v * 3.6 + 6}" font-size="18" text-anchor="end">${v}</text>`).join("")}
${bars
  .map(
    (
      [k, label, v],
      i,
    ) => `<rect x="${110 + i * 160}" y="${390 - v * 3.6}" width="100" height="${v * 3.6}" fill="#3d6fb6"/>
<text x="${160 + i * 160}" y="${380 - v * 3.6}" font-size="22" text-anchor="middle">${label}</text>
<text x="${160 + i * 160}" y="420" font-size="22" text-anchor="middle">Kelas ${k}</text>`,
  )
  .join("")}
</svg>`;

const steps = ["Kumpulkan", "Bersihkan", "Ringkas", "Visualisasikan", "Tafsirkan"];

const diagram = `<svg data-el="diagram" width="1130" height="160" viewBox="0 0 1130 160">
${steps
  .map(
    (
      s,
      i,
    ) => `<rect x="${i * 228}" y="40" width="190" height="80" rx="12" fill="#e8ebf1" stroke="#3d6fb6" stroke-width="2"/>
<text x="${i * 228 + 95}" y="88" font-size="22" text-anchor="middle">${s}</text>${
      i < steps.length - 1
        ? `<path d="M${i * 228 + 192} 80 L${i * 228 + 224} 80" stroke="#1d2433" stroke-width="2" marker-end="url(#a)"/>`
        : ""
    }`,
  )
  .join("")}
<defs><marker id="a" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 z"/></marker></defs>
</svg>`;

const tableRows = [
  ["Informatika", "412", "187", "599"],
  ["Sistem Informasi", "268", "301", "569"],
  ["Sains Data", "154", "139", "293"],
];

const slides = [
  `<h1 data-el="title">Penyajian Data: Tabel dan Grafik</h1><p class="sub" data-el="subtitle">Statistika Dasar, Pertemuan 3</p>`,
  `<h2 data-el="h">Tujuan Pembelajaran</h2><ul data-el="goals"><li>Memilih bentuk penyajian yang sesuai dengan jenis data</li><li>Membaca tabel distribusi dan grafik batang</li><li>Mengenali grafik yang menyesatkan</li></ul>`,
  `<h2 data-el="h">Jumlah Mahasiswa per Program Studi, 2026</h2><table data-el="table"><tr><th>Program Studi</th><th>Laki-laki</th><th>Perempuan</th><th>Total</th></tr>${tableRows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</table>`,
  `<h2 data-el="h">Rata-rata Nilai UTS per Kelas</h2>${chart}`,
  `<h2 data-el="h">Alur Penyajian Data</h2>${diagram}<p data-el="flow-note" style="margin-top:36px">Setiap tahap bergantung pada tahap sebelumnya. Data yang belum dibersihkan akan menghasilkan grafik yang keliru.</p>`,
  `<h2 data-el="h">Catatan</h2><p data-el="note">Grafik batang cocok untuk membandingkan kategori. Hindari sumbu tegak yang tidak dimulai dari 0, karena selisih 5% bisa terlihat seperti 50%.</p>`,
];

const header = ["Program Studi", "Laki-laki", "Perempuan", "Total"];
const tableOk = { header, rows: tableRows };

// Planted misread 1: "301" read as "381", the kind of 0/8 confusion OCR makes on small type.
const tableMisread = {
  header,
  rows: tableRows.map((r) => (r[0] === "Sistem Informasi" ? [r[0], r[1], "381", r[3]] : r)),
};

const chartData = {
  header: ["Kelas", "Rata-rata nilai UTS"],
  rows: bars.map(([k, label]) => [`Kelas ${k}`, label]),
};

type Spec = Record<string, { primary: Content; secondary?: Content }>;

const content: Spec[] = [
  {
    title: { primary: { kind: "heading", text: "Penyajian Data: Tabel dan Grafik" } },
    subtitle: { primary: { kind: "paragraph", text: "Statistika Dasar, Pertemuan 3" } },
  },
  {
    h: { primary: { kind: "heading", text: "Tujuan Pembelajaran" } },
    goals: {
      primary: {
        kind: "list",
        ordered: false,
        items: [
          "Memilih bentuk penyajian yang sesuai dengan jenis data",
          "Membaca tabel distribusi dan grafik batang",
          "Mengenali grafik yang menyesatkan",
        ],
      },
    },
  },
  {
    h: { primary: { kind: "heading", text: "Jumlah Mahasiswa per Program Studi, 2026" } },
    table: {
      primary: {
        kind: "table",
        caption: "Jumlah mahasiswa per program studi menurut jenis kelamin, 2026",
        table: tableMisread,
      },
      secondary: {
        kind: "table",
        caption: "Jumlah mahasiswa per program studi, 2026",
        table: tableOk,
      },
    },
  },
  {
    h: { primary: { kind: "heading", text: "Rata-rata Nilai UTS per Kelas" } },
    chart: {
      primary: {
        kind: "figure",
        figureType: "chart",
        alt: "Grafik batang rata-rata nilai UTS empat kelas. Kelas C tertinggi, Kelas B terendah.",
        // Planted problem 2: the description adds an overall mean that is not on the slide.
        longDescription:
          "Grafik batang tegak dengan sumbu tegak bergaris 0, 25, 50, 75, dan 100. Kelas A 72,5, Kelas B 68,0, Kelas C 81,2, Kelas D 75,4. Rata-rata keseluruhan 74,3. Selisih kelas tertinggi dan terendah sekitar 13 poin.",
        data: chartData,
        unreadable: [],
      },
      secondary: {
        kind: "figure",
        figureType: "chart",
        alt: "Grafik batang nilai UTS per kelas",
        longDescription: "",
        data: chartData,
        unreadable: [],
      },
    },
  },
  {
    h: { primary: { kind: "heading", text: "Alur Penyajian Data" } },
    diagram: {
      primary: {
        kind: "figure",
        figureType: "diagram",
        alt: "Diagram alur lima tahap penyajian data, dari mengumpulkan sampai menafsirkan.",
        longDescription:
          "Lima kotak berurutan dari kiri ke kanan, dihubungkan panah: Kumpulkan, Bersihkan, Ringkas, Visualisasikan, Tafsirkan. Setiap panah menunjukkan bahwa tahap berikutnya memakai hasil tahap sebelumnya.",
        data: null,
        unreadable: [],
      },
    },
    "flow-note": {
      primary: {
        kind: "paragraph",
        text: "Setiap tahap bergantung pada tahap sebelumnya. Data yang belum dibersihkan akan menghasilkan grafik yang keliru.",
      },
    },
  },
  {
    h: { primary: { kind: "heading", text: "Catatan" } },
    note: {
      primary: {
        kind: "paragraph",
        text: "Grafik batang cocok untuk membandingkan kategori. Hindari sumbu tegak yang tidak dimulai dari 0, karena selisih 5% bisa terlihat seperti 50%.",
      },
    },
  },
];

const html = `<!doctype html><html lang="id"><meta charset="utf-8"><style>${css}</style><body>${slides
  .map((s, i) => `<div class="slide" data-page="${i + 1}">${s}</div>`)
  .join("")}</body></html>`;

await mkdir(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });

await page.setContent(html);

const boxes = await page.$$eval(".slide", (els) =>
  els.map((slide) => {
    const s = slide.getBoundingClientRect();

    return [...slide.querySelectorAll("[data-el]")].map((el) => {
      // Text boxes hug the glyphs (a range over the contents), not the full-width block, as a model draws them.
      const range = document.createRange();

      range.selectNodeContents(el);

      const r =
        el instanceof SVGElement ? el.getBoundingClientRect() : range.getBoundingClientRect();

      return {
        key: el.getAttribute("data-el")!,
        box: [r.top - s.top, r.left - s.left, r.bottom - s.top, r.right - s.left],
      };
    });
  }),
);

await page.pdf({
  path: fileURLToPath(new URL("deck.pdf", OUT)),
  width: `${W}px`,
  height: `${H}px`,
  printBackground: true,
});

await browser.close();

for (const [i, measured] of boxes.entries()) {
  const toBBox = (b: number[]) =>
    BBox.parse(
      [b[0]! / H, b[1]! / W, b[2]! / H, b[3]! / W].map((v) =>
        Math.round(Math.min(1, Math.max(0, v)) * 1000),
      ),
    );

  const spec = content[i]!;

  const primary: ExtractedElement[] = measured.map((m) => ({
    bbox: toBBox(m.box),
    content: spec[m.key]!.primary,
  }));

  const secondary: ExtractedElement[] = measured.map((m) => ({
    bbox: toBBox(m.box),
    content: spec[m.key]!.secondary ?? spec[m.key]!.primary,
  }));

  await writeFile(
    new URL(`page-${i + 1}.json`, OUT),
    JSON.stringify({ primary, secondary }, null, 2),
  );
}

console.log(`wrote ${boxes.length} slides to ${fileURLToPath(OUT)}`);
