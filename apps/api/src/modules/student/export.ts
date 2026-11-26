import type { Content, DataTable, Deck, Profile } from "../../shared/domain.ts";
import type { StudentSlide } from "./gate.ts";

const PROFILE_LABEL: Record<Profile, string> = {
  "screen-reader": "Pembaca layar",
  simplified: "Sederhana",
};

const sentences = (text: string) => {
  const result: string[] = [];

  for (const part of text.split(/(?<=[.!?])\s+/)) {
    const trimmed = part.trim();

    if (trimmed) result.push(trimmed);
  }

  return result;
};

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const escapeMdCell = (value: string) => value.replaceAll("|", "\\|").replaceAll("\n", " ");

export function hasReleasedContent(slides: StudentSlide[]): boolean {
  return slides.some((s) => s.title !== null || s.items.length > 0);
}

export function safeFilename(title: string, ext: "html" | "md"): string {
  const slug = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

  return `${slug || "materi-samata"}.${ext}`;
}

function tableToMarkdown(table: DataTable, simple: boolean): string {
  if (simple) {
    return table.rows
      .map((row) => row.map((cell, i) => `- ${table.header[i] ?? ""}: ${cell}`).join("\n"))
      .join("\n\n");
  }

  const head = `| ${table.header.map(escapeMdCell).join(" | ")} |`;
  const sep = `| ${table.header.map(() => "---").join(" | ")} |`;
  const rows = table.rows.map((row) => `| ${row.map(escapeMdCell).join(" | ")} |`);

  return [head, sep, ...rows].join("\n");
}

function itemToMarkdown(content: Content, simple: boolean): string | null {
  switch (content.kind) {
    case "heading":
      return `### ${content.text}`;
    case "paragraph":
      return simple
        ? sentences(content.text)
            .map((s) => `- ${s}`)
            .join("\n")
        : content.text;
    case "list":
      return content.items
        .map((item, i) => (content.ordered ? `${i + 1}. ${item}` : `- ${item}`))
        .join("\n");
    case "table":
      return `### ${content.caption}\n\n${tableToMarkdown(content.table, simple)}`;
    case "figure": {
      if (content.figureType === "decorative") return null;

      const blocks: string[] = [`**Gambar:** ${content.alt}`];

      if (content.longDescription.trim()) {
        const desc = simple
          ? sentences(content.longDescription)
              .map((s) => `- ${s}`)
              .join("\n")
          : content.longDescription;

        blocks.push(desc);
      }

      if (content.data) {
        blocks.push(`**Data grafik:**\n\n${tableToMarkdown(content.data, simple)}`);
      }

      return blocks.join("\n\n");
    }
  }
}

export function exportMarkdown(deck: Deck, slides: StudentSlide[], profile: Profile): string {
  const simple = profile === "simplified";

  const lines: string[] = [
    `# ${deck.title}`,
    "",
    `- Mata kuliah: ${deck.course}`,
    `- Tampilan: ${PROFILE_LABEL[profile]}`,
    "- Status: Semua isi dalam dokumen ini sudah diperiksa dosen di Samata.",
  ];

  for (const slide of slides) {
    if (slide.title === null && slide.items.length === 0 && slide.held === 0) continue;

    const showTitle =
      slide.title && !(slide.page === 1 && slide.title === deck.title) ? `: ${slide.title}` : "";

    lines.push("", `## Slide ${slide.page}${showTitle}`);

    for (const item of slide.items) {
      const rendered = itemToMarkdown(item.content, simple);

      if (rendered) lines.push("", rendered);
    }

    if (slide.held > 0) {
      lines.push("", `> ${slide.held} bagian di slide ini masih menunggu verifikasi dosen.`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function tableToHtml(table: DataTable, caption: string, simple: boolean): string {
  if (simple) {
    const items = table.rows
      .map((row) => {
        const pairs = row
          .map(
            (cell, i) => `<span>${escapeHtml(table.header[i] ?? "")}: ${escapeHtml(cell)}</span>`,
          )
          .join("<br>");

        return `<li>${pairs}</li>`;
      })
      .join("");

    return `<h3>${escapeHtml(caption)}</h3><ul class="rows">${items}</ul>`;
  }

  const head = table.header.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("");

  const body = table.rows
    .map((row) => {
      const cells = row
        .map((val, i) =>
          i === 0 ? `<th scope="row">${escapeHtml(val)}</th>` : `<td>${escapeHtml(val)}</td>`,
        )
        .join("");

      return `<tr>${cells}</tr>`;
    })
    .join("");

  return `<table><caption>${escapeHtml(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function itemToHtml(content: Content, simple: boolean): string | null {
  switch (content.kind) {
    case "heading":
      return `<h3>${escapeHtml(content.text)}</h3>`;
    case "paragraph":
      return simple
        ? `<ul>${sentences(content.text)
            .map((s) => `<li>${escapeHtml(s)}</li>`)
            .join("")}</ul>`
        : `<p>${escapeHtml(content.text)}</p>`;
    case "list": {
      const tag = content.ordered ? "ol" : "ul";

      return `<${tag}>${content.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</${tag}>`;
    }

    case "table":
      return tableToHtml(content.table, content.caption, simple);
    case "figure": {
      if (content.figureType === "decorative") return null;

      const parts: string[] = [`<p><strong>Gambar:</strong> ${escapeHtml(content.alt)}</p>`];

      if (content.longDescription.trim()) {
        const desc = simple
          ? `<ul>${sentences(content.longDescription)
              .map((s) => `<li>${escapeHtml(s)}</li>`)
              .join("")}</ul>`
          : `<p>${escapeHtml(content.longDescription)}</p>`;

        parts.push(desc);
      }

      if (content.data) {
        parts.push(tableToHtml(content.data, `Data grafik: ${content.alt}`, simple));
      }

      return `<div class="figure">${parts.join("")}</div>`;
    }
  }
}

const EXPORT_CSS = `
:root { color-scheme: light dark; }
body { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; line-height: 1.65; max-width: 46rem; margin: 0 auto; padding: 2rem 1.25rem; color: #17201a; background: #fbfcfa; }
@media (prefers-color-scheme: dark) { body { color: #e5ece6; background: #151b17; } th, td, .figure, .rows li { border-color: #2a372e; } thead tr, .rows li { background: #1b2820; } }
.skip { position: absolute; left: -9999px; } .skip:focus { position: static; display: inline-block; margin-bottom: 1rem; }
h1 { font-size: 1.9rem; line-height: 1.2; margin: 0 0 .5rem; }
h2 { font-size: 1.35rem; border-bottom: 2px solid currentColor; padding-bottom: .35rem; margin-top: 2.5rem; }
h3 { font-size: 1.15rem; margin-top: 1.5rem; }
.meta { color: #46544b; margin: .25rem 0; }
@media (prefers-color-scheme: dark) { .meta { color: #a7b6ab; } }
.verified { font-weight: 700; color: #1f5a3a; }
@media (prefers-color-scheme: dark) { .verified { color: #86d1a3; } }
table { width: 100%; border-collapse: collapse; margin: 1rem 0; font-variant-numeric: tabular-nums; }
caption { text-align: left; font-weight: 700; margin-bottom: .5rem; }
th, td { border-bottom: 1px solid #cbd7c7; padding: .5rem .65rem; text-align: left; vertical-align: top; }
thead tr { border-bottom: 2px solid currentColor; background: #e3efde; }
.figure { border-left: 3px solid #6d8a68; padding-left: 1rem; margin: 1rem 0; }
.rows { list-style: none; padding: 0; } .rows li { background: #e3efde; padding: .75rem 1rem; margin-bottom: .5rem; border-radius: 4px; }
.held { border: 1px dashed #6d8a68; padding: .75rem 1rem; border-radius: 4px; }
body.simplified { font-size: 1.1875rem; line-height: 1.8; }
@media print { body { background: #fff; color: #000; padding: 0; max-width: none; } .skip { display: none; } section { break-inside: avoid; } }
`.trim();

export function exportHtml(deck: Deck, slides: StudentSlide[], profile: Profile): string {
  const simple = profile === "simplified";
  const sections: string[] = [];

  for (const slide of slides) {
    if (slide.title === null && slide.items.length === 0 && slide.held === 0) continue;

    const showTitle =
      slide.title && !(slide.page === 1 && slide.title === deck.title)
        ? `: ${escapeHtml(slide.title)}`
        : "";

    const body: string[] = [];

    for (const item of slide.items) {
      const rendered = itemToHtml(item.content, simple);

      if (rendered) body.push(rendered);
    }

    if (slide.held > 0) {
      body.push(
        `<p class="held">${slide.held} bagian di slide ini masih menunggu verifikasi dosen.</p>`,
      );
    }

    sections.push(
      `<section aria-labelledby="s${slide.page}"><h2 id="s${slide.page}">Slide ${slide.page}${showTitle}</h2>${body.join("")}</section>`,
    );
  }

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(deck.title)} — Samata</title>
<style>${EXPORT_CSS}</style>
</head>
<body${simple ? ' class="simplified"' : ""}>
<a class="skip" href="#main">Langsung ke isi</a>
<main id="main">
<h1>${escapeHtml(deck.title)}</h1>
<p class="meta">${escapeHtml(deck.course)} &middot; Tampilan ${escapeHtml(PROFILE_LABEL[profile])}</p>
<p class="verified">Semua isi dalam dokumen ini sudah diperiksa dosen di Samata.</p>
${sections.join("\n")}
</main>
</body>
</html>
`;
}
