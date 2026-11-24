import { brandMark, checkMark, esc, page } from "../../platform/html.ts";
import { PROFILES, type Deck, type Element, type Profile } from "../../shared/domain.ts";
import { renderStudentDeck } from "./render.ts";

const PROFILE_NAME: Record<Profile, string> = {
  "screen-reader": "Pembaca layar",
  simplified: "Sederhana",
};

const PROFILE_NOTE: Record<Profile, string> = {
  "screen-reader":
    "Tampilan pembaca layar: tabel lengkap dengan judul kolom, dan deskripsi untuk setiap gambar.",
  simplified:
    "Tampilan sederhana: huruf lebih besar, satu kalimat per baris, dan tabel diubah menjadi daftar.",
};

// The reading profile travels in the query string, so it survives moving between catalogue and deck.
function studentBar(profile: Profile, current: string) {
  const links = PROFILES.map(
    (p) =>
      `<a href="${current}?profile=${p}"${p === profile ? ' aria-current="page"' : ""}>${PROFILE_NAME[p]}</a>`,
  ).join("");

  return `<header class="bar student-bar"><div class="bar-in"><a class="brand" href="/materi?profile=${profile}">${brandMark}Samata</a><span class="role">Ruang mahasiswa</span>
<nav class="profiles" aria-label="Tampilan bacaan"><span aria-hidden="true">Tampilan</span><span class="switch">${links}</span></nav></div></header>`;
}

const verified = (text: string) => `<p class="verified">${checkMark}<span>${text}</span></p>`;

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
    : `<p role="status" class="empty">Belum ada materi yang sudah diverifikasi dosen.</p>`;

  return page(
    "Materi kuliah",
    `${studentBar(profile, "/materi")}<main id="main" class="student"><h1>Materi kuliah</h1>
${verified("Hanya materi yang sudah diperiksa dosen yang tampil di sini.")}
<p class="profile-note">${PROFILE_NOTE[profile]} Pilihan ini ikut terbawa saat Anda membuka materi.</p>
${content}</main>`,
    "id",
  );
}

export function studentPage(deck: Deck, elements: Element[], profile: Profile) {
  const content =
    deck.state === "ready"
      ? `<p class="meta">${esc(deck.course)}</p>
${verified("Semua isi yang tampil di sini sudah diperiksa dosen.")}
<p class="profile-note">${PROFILE_NOTE[profile]}</p>
${renderStudentDeck(deck, elements, profile)}`
      : `<p role="status" class="empty">Materi ini belum siap. Dosen masih menyiapkannya.</p>
<p><a href="/materi?profile=${profile}">Lihat materi lain yang sudah siap</a></p>`;

  return page(
    deck.title,
    `${studentBar(profile, `/decks/${deck.id}/student`)}<main id="main" class="student ${profile}"><h1>${esc(deck.title)}</h1>
${content}</main>`,
    "id",
  );
}
