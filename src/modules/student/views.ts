import { esc, page } from "../../platform/html.ts";
import { PROFILES, type Deck, type Element, type Profile } from "../../shared/domain.ts";
import { renderStudentDeck } from "./render.ts";

export function studentPage(deck: Deck, elements: Element[], profile: Profile) {
  const nav = `<nav class="profiles" aria-label="Reading profile">${PROFILES.map(
    (p) =>
      `<a href="?profile=${p}"${p === profile ? ' aria-current="page"' : ""}>${p === "screen-reader" ? "Screen reader" : "Simplified"}</a>`,
  ).join(" ")}</nav>`;

  const content =
    deck.state === "ready"
      ? renderStudentDeck(deck, elements, profile)
      : `<h1>${esc(deck.title)}</h1><p role="status">Materi ini belum siap. Dosen masih menyiapkannya.</p>`;

  return page(
    deck.title,
    `<header class="bar"><strong>Samata</strong>${nav}</header><main id="main" class="student ${profile}" lang="id">${content}</main>`,
  );
}
