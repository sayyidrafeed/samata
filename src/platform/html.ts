export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// The one mark Samata repeats: a lecturer has checked this.
export const checkMark = `<svg class="mark" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CSS = `
:root { color-scheme: light dark;
  --bg: #f3f4f6; --panel: #ffffff; --sunk: #eceef2; --ink: #141a26; --muted: #4f5869; --line: #e1e4ea; --line-strong: #a9afbb;
  --accent: #1d4fa8; --accent-soft: #e6edf9; --ok: #146c45; --ok-soft: #e1f1e8; --on-ok: #ffffff;
  --warn-ink: #7a4100; --warn-bg: #fff3dc; --warn-line: #e9c27a; --flag: #ffd27a;
  --radius: 8px; --radius-s: 6px; --face: "Atkinson Hyperlegible Next", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif }
@media (prefers-color-scheme: dark) { :root {
  --bg: #111419; --panel: #181c23; --sunk: #14171d; --ink: #e9ecf2; --muted: #a6adbb; --line: #252a33; --line-strong: #4b5465;
  --accent: #93b4f2; --accent-soft: #1c2638; --ok: #72cf9e; --ok-soft: #13261c; --on-ok: #0b1c12;
  --warn-ink: #ffd68a; --warn-bg: #2c230e; --warn-line: #5c4a1f; --flag: #7a5a14 } }
* { box-sizing: border-box }
html { -webkit-text-size-adjust: 100% }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 var(--face); font-variant-numeric: tabular-nums;
  accent-color: var(--accent); caret-color: var(--accent) }
::selection { background: var(--accent-soft); color: var(--ink) }
h1, h2, h3 { line-height: 1.2; text-wrap: balance; font-weight: 700 }
h1 { font-size: 1.625rem; letter-spacing: -0.015em; margin: 0 0 .4rem }
h2 { font-size: 1.2rem; letter-spacing: -0.01em; margin: 2.75rem 0 .4rem }
h3 { font-size: 1.05rem; margin: 1.25rem 0 .4rem }
p, li { text-wrap: pretty }
a { color: var(--accent); text-underline-offset: .2em; text-decoration-thickness: 1px }
a:hover { text-decoration-thickness: 2px }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 2px }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
.skip { position: absolute; left: -999px } .skip:focus { left: 16px; top: 8px; z-index: 3; background: var(--panel); padding: 8px 12px }
.mark { flex: none; vertical-align: -0.15em }

header.bar { background: var(--panel); border-bottom: 1px solid var(--line) }
.bar-in { max-width: 1200px; margin: 0 auto; padding: 10px 24px; min-height: 60px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 20px }
.brand { display: inline-flex; align-items: center; gap: 10px; font-size: 1.15rem; font-weight: 700; letter-spacing: -0.01em; color: var(--ink); text-decoration: none }
.brand:hover { color: var(--accent) }
.brand svg { color: var(--accent) }
.role { color: var(--muted); font-size: .92rem }
.bar-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 20px; margin-left: auto; font-size: .95rem }
.bar-nav .here { color: var(--muted); max-width: 36ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
main { max-width: 1200px; margin: 0 auto; padding: 32px 24px 96px }
@media (max-width: 480px) { .bar-in { padding: 8px 16px } main { padding: 24px 16px 72px } }
.lead { color: var(--muted); max-width: 68ch; margin: 0 0 1.5rem; font-size: 1.02rem }
.stats { color: var(--muted) }
.banner { display: flex; gap: 10px; align-items: baseline; background: var(--warn-bg); color: var(--warn-ink); padding: 10px 14px; border-radius: var(--radius-s);
  margin: 0 0 24px; max-width: 92ch; font-size: .93rem; line-height: 1.45 }
.banner { flex-wrap: wrap } .banner b { white-space: nowrap } .banner span { flex: 1 1 30ch }
.note { color: var(--muted) }
.hint { color: var(--muted); font-size: .92rem; margin: 6px 0 0 }
.field-error { color: var(--warn-ink); background: var(--warn-bg); border-radius: var(--radius-s); padding: 8px 12px; margin: 8px 0 0; font-size: .95rem; font-weight: 700 }
[aria-invalid=true] { border-color: var(--warn-ink); outline: 1px solid var(--warn-ink) }
.last { grid-column: 1 / -1; order: 5; margin: 0; display: flex; gap: 8px; align-items: center; color: var(--ok); font-weight: 700 }
.last.error { color: var(--warn-ink) }

.button, button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; font: inherit; font-weight: 700;
  padding: 8px 18px; border-radius: var(--radius-s); border: 1px solid var(--line-strong); background: var(--panel); color: var(--ink); cursor: pointer;
  text-decoration: none; transition: background-color .15s ease-out, border-color .15s ease-out, transform .1s ease-out }
.button:hover, button:hover { background: var(--sunk); border-color: var(--muted) }
.button:active, button:active { transform: translateY(1px) }
.button.primary, button.primary { background: var(--ok); border-color: var(--ok); color: var(--on-ok) }
.button.primary:hover, button.primary:hover { background: color-mix(in srgb, var(--ok) 86%, var(--ink)); border-color: color-mix(in srgb, var(--ok) 86%, var(--ink)) }
button:disabled { cursor: not-allowed; opacity: .6 }
label { display: block; font-weight: 700; margin: 14px 0 0 }
textarea, input:not([type=checkbox]), select { display: block; font: inherit; font-weight: 400; width: 100%; margin-top: 6px; padding: 9px 10px;
  border: 1px solid var(--line-strong); border-radius: var(--radius-s); background: var(--bg); color: var(--ink) }
textarea { line-height: 1.5 }
input[type=file] { padding: 8px; cursor: pointer }
input[type=checkbox] { width: 20px; height: 20px; margin: 0 8px 0 0; vertical-align: -4px; cursor: pointer }
label.check { font-weight: 400; cursor: pointer }
summary { cursor: pointer; width: fit-content }

.flow { list-style: none; padding: 0; margin: 0 0 8px; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px }
.flow li { border-top: 4px solid var(--line); padding-top: 10px; color: var(--muted); font-size: .92rem; line-height: 1.4 }
.flow b { display: block; color: var(--ink); font-size: .98rem; margin-bottom: 2px }
.flow .done { border-top-color: var(--ok) }
.flow [aria-current] { border-top-color: var(--accent) } .flow [aria-current] b { color: var(--accent) }
.flow .failed { border-top-color: var(--warn-ink) } .flow .failed b { color: var(--warn-ink) }
.flow.compact { margin: 20px 0 0 } .flow.compact li { font-size: .88rem; padding-top: 8px }
@media (max-width: 760px) { .flow { grid-template-columns: 1fr; gap: 0 } .flow li { border-top: 0; border-left: 4px solid var(--line); padding: 4px 0 10px 12px }
  .flow .done { border-left-color: var(--ok) } .flow [aria-current] { border-left-color: var(--accent) } .flow .failed { border-left-color: var(--warn-ink) }
  .flow.compact { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px } .flow.compact li { border-left: 0; border-top: 4px solid var(--line); padding: 6px 0 0; font-size: .78rem }
  .flow.compact .done { border-top-color: var(--ok) } .flow.compact [aria-current] { border-top-color: var(--accent) } .flow.compact .failed { border-top-color: var(--warn-ink) }
  .flow.compact b { font-size: .8rem } }

.meter { height: 6px; border-radius: 3px; background: var(--sunk); overflow: hidden }
.meter span { display: block; height: 100%; background: var(--ok); border-radius: 3px; transition: width .3s ease-out }
.meter.busy span { width: 35%; background: var(--accent); animation: busy 1.6s cubic-bezier(.4, 0, .2, 1) infinite }
@keyframes busy { from { transform: translateX(-100%) } to { transform: translateX(290%) } }
.chip { display: inline-flex; align-items: center; gap: 6px; font-size: .88rem; font-weight: 700; padding: 3px 10px; border-radius: 999px; white-space: nowrap }
.chip.ok { background: var(--ok-soft); color: var(--ok) } .chip.warn { background: var(--warn-bg); color: var(--warn-ink) }
.chip.busy { background: var(--accent-soft); color: var(--accent) } .chip.todo { background: var(--sunk); color: var(--ink) }

.home { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 32px; align-items: start; margin-top: 8px }
@media (max-width: 860px) { .home { grid-template-columns: 1fr } }
.home h2 { margin-top: 0 }
.decks { list-style: none; padding: 0; margin: 0; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius) }
.deck { padding: 18px 20px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 16px; align-items: center }
.deck + .deck { border-top: 1px solid var(--line) }
.deck h3 { margin: 0; font-size: 1.1rem } .deck h3 a { color: var(--ink); text-decoration: none } .deck h3 a:hover { color: var(--accent); text-decoration: underline }
.deck .chip { justify-self: start } .deck .stats { margin: 2px 0 0; font-size: .93rem }
.deck .meter { grid-column: 1 / -1 }
.deck-foot { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: .95rem }
.deck-foot .state { color: var(--muted); margin: 0; flex: 1 1 240px }
.deck-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-left: auto }
@media (max-width: 480px) { .deck { grid-template-columns: 1fr; padding: 16px } .deck-actions { width: 100%; justify-content: space-between } }
.empty { background: var(--sunk); border-radius: var(--radius); padding: 18px 20px; color: var(--muted); margin: 0 }
.add { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px 22px }
.add h3 { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line) }
.add form button { margin-top: 16px } .add .banner { margin: 8px 0 0; font-size: .92rem }
.how { margin: 8px 0 40px }
.how h2 { font-size: 1rem; margin: 0 0 12px; color: var(--muted) }

.progress { position: sticky; top: 0; z-index: 2; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius);
  padding: 14px 18px; margin: 24px 0 8px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 20px; align-items: center }
.progress > p { margin: 0 } .progress strong { font-size: 1.1rem; color: var(--ink) }
.progress .meter { grid-column: 1 / -1; order: 3 }
.lead strong { color: var(--ink) }
.tally { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: .95rem; justify-content: flex-end }
.tally a { font-weight: 700 }
.complete { grid-column: 1 / -1; order: 4; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px }
.complete p { margin: 0; color: var(--ok); font-weight: 700; display: flex; gap: 8px; align-items: center; flex: 1 1 280px }
@media (max-width: 640px) { .progress { position: static; grid-template-columns: 1fr } .tally { justify-content: flex-start } }
.queue > h2 { scroll-margin-top: 150px }
.queue > .note { margin: 0 0 14px; max-width: 70ch }
.bulk { margin: 4px 0 16px }

.item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); background: var(--panel);
  border: 1px solid var(--line); border-radius: var(--radius); margin: 12px 0; overflow: hidden; scroll-margin-top: 150px }
@media (max-width: 760px) { .item { grid-template-columns: 1fr } }
.item.flagged { border-color: var(--warn-line) }
.item:target:not(:focus-visible) { border-color: var(--accent) } .item:focus { outline: none } .item:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px }
.item.done { background: transparent }
.item.done .source img { opacity: .8 }
.source { background: var(--sunk); padding: 18px 20px }
.output { padding: 18px 22px; overflow-x: auto }
@media (max-width: 760px) { .source, .output { padding: 14px 16px } }
.label { font-size: .86rem; font-weight: 700; color: var(--muted); margin: 0 0 10px }
.source img { display: block; max-width: 100%; height: auto; max-height: 420px; object-fit: contain; border-radius: 4px; background: #fff }
.output figure { margin: 0 0 8px }
.output table { min-width: min(100%, 26rem) }
.output > :is(h3, p, ul, ol, table, figure):first-of-type { margin-top: 0 }
.why { background: var(--warn-bg); color: var(--warn-ink); border-radius: var(--radius-s); padding: 12px 14px; margin: 0 0 16px }
.why p { margin: 0; font-weight: 700 } .why .hint { font-weight: 400; margin-top: 6px }
.output summary { color: var(--accent); font-weight: 700 }
.checks { margin: 4px 0 0; padding-left: 20px }
table { border-collapse: collapse; margin: 8px 0 }
th, td { border-bottom: 1px solid var(--line); padding: 7px 12px; text-align: left; vertical-align: top }
thead th { border-bottom: 2px solid var(--line-strong) }
td[data-num], th[data-num] { text-align: right }
tbody th { font-weight: 700 }
@media (max-width: 480px) { table { font-size: .9rem } th, td { padding: 6px 8px } }
caption { text-align: left; font-weight: 700; padding-bottom: 6px; caption-side: top }
.flag { background: var(--flag); font-weight: 700; outline: 2px solid var(--warn-ink); outline-offset: -2px }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px }
.actions form { margin: 0 }
details.edit-box { margin-top: 4px }
details.edit-box summary { color: var(--accent); font-weight: 700; padding: 10px 0; min-height: 44px }
form.edit button { margin-top: 16px }
.status { font-weight: 700; display: flex; align-items: center; gap: 8px; margin: 14px 0 0 }
.status.accepted { color: var(--ok) } .status.rejected { color: var(--muted) }
.working > * { max-width: 640px } .working .meter { margin: 20px 0 }

.student-bar .bar-in { max-width: 760px }
.student { max-width: 760px; font-size: 18px; line-height: 1.65 }
.student h1 { font-size: 2rem; margin-bottom: .6rem }
.student h2 { margin-top: 0; font-size: 1.4rem }
.student section { border-top: 1px solid var(--line); padding-top: 28px; margin-top: 36px }
.slide-no { display: block; font-size: .85rem; font-weight: 700; color: var(--muted); margin-bottom: 4px }
.student figure { margin: 14px 0 } .student figure img { display: block; max-width: 100%; height: auto; border-radius: var(--radius-s); background: #fff }
.student figcaption { margin-top: 10px }
.student details { margin: 8px 0 } .student summary { color: var(--accent); font-weight: 700; padding: 8px 0 }
.student.simplified { font-size: 22px; line-height: 1.75 } .student.simplified li { margin: 10px 0 }
.student .meta { color: var(--muted); margin: 0 0 14px }
.verified { display: flex; gap: 8px; align-items: flex-start; background: var(--ok-soft); color: var(--ok); font-weight: 700;
  border-radius: var(--radius-s); padding: 10px 14px; margin: 0 0 10px; font-size: 1rem; line-height: 1.45 }
.verified .mark { margin-top: 3px }
.profile-note { color: var(--muted); font-size: 1rem; margin: 0 0 8px }
.pending { color: var(--muted); font-style: italic }
.profiles { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto }
.profiles > span { color: var(--muted); font-size: .92rem }
.switch { display: inline-flex; border-radius: var(--radius); padding: 3px; background: var(--sunk) }
.switch a { display: inline-flex; align-items: center; min-height: 40px; padding: 4px 14px; border-radius: var(--radius-s); color: var(--ink); text-decoration: none; font-size: .95rem }
.switch a:hover { background: var(--panel) }
.switch a[aria-current] { background: var(--panel); font-weight: 700; color: var(--accent); box-shadow: 0 0 0 1px var(--line-strong) }
.catalog { list-style: none; padding: 0; margin: 0; background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius) }
.catalog li { padding: 16px 18px } .catalog li + li { border-top: 1px solid var(--line) }
.catalog a { font-size: 1.12rem; font-weight: 700 }
.catalog .stats { display: block; font-size: .95rem; margin-top: 2px }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important } .meter.busy span { width: 100%; opacity: .5 } }
`;

// Atkinson Hyperlegible, drawn by the Braille Institute for low-vision readers. Falls back to system-ui offline.
const FONT = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;700&display=swap">`;

// Samata means equality: two bars of the same length.
export const brandMark = `<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false"><rect x="2" y="5" width="16" height="3.4" rx="1.2" fill="currentColor"/><rect x="2" y="11.6" width="16" height="3.4" rx="1.2" fill="currentColor"/></svg>`;

const ICON = `data:image/svg+xml,${encodeURIComponent(brandMark.replace('aria-hidden="true" focusable="false"', 'xmlns="http://www.w3.org/2000/svg" color="#1d4fa8"'))}`;

export function page(title: string, body: string, lang = "en") {
  const skip = lang === "id" ? "Langsung ke isi" : "Skip to content";

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>${FONT}<link rel="icon" href="${ICON}"><style>${CSS}</style></head><body><a class="skip" href="#main">${skip}</a>${body}</body></html>`;
}

// One page for every missing or failed request, in the language of the side it was on.
export function errorPage(status: 404 | 500, lang: "en" | "id") {
  const copy = {
    en: {
      404: [
        "Not found",
        "This page or deck does not exist. It may have been removed, or the link is incomplete.",
      ],
      500: [
        "Something went wrong",
        "Samata could not finish this request. Nothing you decided was lost; go back and try again.",
      ],
      home: ["/", "Back to your decks"],
    },
    id: {
      404: [
        "Tidak ditemukan",
        "Halaman atau materi ini tidak ada. Mungkin sudah dihapus, atau tautannya tidak lengkap.",
      ],
      500: [
        "Terjadi kesalahan",
        "Samata tidak dapat menyelesaikan permintaan ini. Coba lagi sebentar lagi.",
      ],
      home: ["/materi", "Kembali ke daftar materi"],
    },
  }[lang];

  const [title, text] = copy[status];

  return page(
    title,
    `<main id="main" class="working"><h1>${title}</h1><p class="lead">${text}</p><p><a class="button primary" href="${copy.home[0]}">${copy.home[1]}</a></p></main>`,
    lang,
  );
}

export const bar = (nav: string) =>
  `<header class="bar"><div class="bar-in"><a class="brand" href="/">${brandMark}Samata</a><span class="role">Lecturer workspace</span><nav class="bar-nav" aria-label="Workspace">${nav}</nav></div></header>`;
