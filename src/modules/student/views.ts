import { esc, page } from "../../platform/html.ts";
import { PROFILES, type Deck, type Element, type Profile } from "../../shared/domain.ts";
import { renderStudentDeck } from "./render.ts";

// The reading profile travels in the query string, so it survives moving between catalogue and deck.
function studentBar(profile: Profile, current: string) {
  const nav = `<nav class="profiles" aria-label="Reading profile">${PROFILES.map(
    (p) =>
      `<a href="${current}?profile=${p}"${p === profile ? ' aria-current="page"' : ""}>${p === "screen-reader" ? "Screen reader" : "Simplified"}</a>`,
  ).join(" ")}</nav>`;

  return `<header class="bar"><strong><a href="/materi?profile=${profile}">Samata</a></strong>${nav}</header>`;
}

export function catalogPage(decks: (Deck & { released: number })[], profile: Profile) {
  const courses = Map.groupBy(decks, (d) => d.course);

  const content = decks.length
    ? [...courses]
        .map(
          ([course, list]) =>
            `<section><h2>${esc(course)}</h2><ul class="catalog">${list
              .map(
                (d) =>
                  `<li><a href="/decks/${d.id}/student?profile=${profile}">${esc(d.title)}</a> <span class="stats">${d.pageCount} slide, ${d.released} bagian terverifikasi</span></li>`,
              )
              .join("")}</ul></section>`,
        )
        .join("\n")
    : `<p role="status">Belum ada materi yang sudah diverifikasi dosen.</p>`;

  return page(
    "Materi kuliah",
    `${studentBar(profile, "/materi")}<main id="main" class="student" lang="id"><h1>Materi kuliah</h1>
<p class="meta">Hanya materi yang sudah diperiksa dosen yang tampil di sini.</p>
${content}</main>`,
  );
}

export function studentPage(deck: Deck, elements: Element[], profile: Profile) {
  const content =
    deck.state === "ready"
      ? renderStudentDeck(deck, elements, profile)
      : `<h1>${esc(deck.title)}</h1><p role="status">Materi ini belum siap. Dosen masih menyiapkannya.</p>`;

  return page(
    deck.title,
    `${studentBar(profile, `/decks/${deck.id}/student`)}<main id="main" class="student ${profile}" lang="id">${content}</main>`,
  );
}
