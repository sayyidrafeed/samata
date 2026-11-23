import type { DataTable, Deck, Element, Profile } from "../../shared/domain.ts";

import { esc } from "../../platform/html.ts";

// Numbers line up digit for digit when right-aligned: 412, 1.204, 74,3, 12%.
const NUMBER = /^[-+]?[\d.,\s]+%?$/;

// flagged holds [row, col] with row 0 as the header, as produced by diffTables.
function table(t: DataTable, caption: string, flagged: [number, number][] = []) {
  const mark = (r: number, c: number) =>
    flagged.some(([fr, fc]) => fr === r && fc === c) ? ' class="flag"' : "";

  // A column whose every cell is a number is right-aligned, header included.
  const num = (c: number) =>
    c > 0 && t.rows.length > 0 && t.rows.every((row) => NUMBER.test(row[c] ?? ""))
      ? " data-num"
      : "";

  const head = t.header
    .map((h, c) => `<th scope="col"${num(c)}${mark(0, c)}>${esc(h)}</th>`)
    .join("");

  const body = t.rows
    .map(
      (row, r) =>
        `<tr>${row
          .map((cell, c) =>
            c === 0
              ? `<th scope="row"${mark(r + 1, c)}>${esc(cell)}</th>`
              : `<td${num(c)}${mark(r + 1, c)}>${esc(cell)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");

  return `<table><caption>${esc(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

function rowsAsList(t: DataTable) {
  return `<ul>${t.rows
    .map(
      (row) =>
        `<li>${row.map((cell, i) => `${esc(t.header[i] ?? "")}: ${esc(cell)}`).join("; ")}</li>`,
    )
    .join("")}</ul>`;
}

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function renderElement(
  el: Element,
  profile: Profile,
  flagged: [number, number][] = [],
): string {
  const c = el.content;
  const simple = profile === "simplified";

  switch (c.kind) {
    case "heading":
      return `<h3>${esc(c.text)}</h3>`;
    case "paragraph":
      return simple
        ? `<ul class="steps">${sentences(c.text)
            .map((s) => `<li>${esc(s)}</li>`)
            .join("")}</ul>`
        : `<p>${esc(c.text)}</p>`;
    case "list": {
      const tag = c.ordered ? "ol" : "ul";

      return `<${tag}>${c.items.map((i) => `<li>${esc(i)}</li>`).join("")}</${tag}>`;
    }

    case "table":
      return simple
        ? `<h3>${esc(c.caption)}</h3>${rowsAsList(c.table)}`
        : table(c.table, c.caption, flagged);
    case "figure": {
      if (c.figureType === "decorative") return "";
      const img = `<img src="/decks/${esc(el.deckId)}/crop/${esc(el.id)}.png" alt="${esc(c.alt)}">`;

      if (simple) {
        return `<figure>${img}<figcaption>${esc(c.alt)}</figcaption></figure>${c.data ? rowsAsList(c.data) : ""}`;
      }

      return `<figure>${img}<figcaption>${esc(c.alt)}</figcaption></figure>
<details><summary>Deskripsi lengkap</summary><p>${esc(c.longDescription)}</p>${
        c.data ? table(c.data, `Data grafik: ${c.alt}`, flagged) : ""
      }</details>`;
    }
  }
}

// The release gate lives here and nowhere else: only accepted elements reach a student.
export function renderStudentDeck(deck: Deck, elements: Element[], profile: Profile): string {
  const pages = Array.from({ length: deck.pageCount }, (_, i) => i + 1);

  const sections = pages.map((page) => {
    const onPage = elements.filter((e) => e.page === page).sort((a, b) => a.ord - b.ord);
    const released = onPage.filter((e) => e.status === "accepted");
    const held = onPage.filter((e) => e.status === "draft").length;
    const [first, ...rest] = released;
    const title = first?.content.kind === "heading" ? first.content.text : null;

    const body = (first?.content.kind === "heading" ? rest : released)
      .map((e) => renderElement(e, profile))
      .join("\n");

    const pending = held
      ? `<p class="pending" role="note">${held} bagian di slide ini masih menunggu verifikasi dosen.</p>`
      : "";

    return `<section aria-labelledby="s${page}"><h2 id="s${page}">${title ? `<span class="slide-no">Slide ${page}<span class="sr">:</span></span> ${esc(title)}` : `Slide ${page}`}</h2>
${body}
${pending}</section>`;
  });

  return sections.join("\n");
}
