export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

// The one mark Samata repeats: a lecturer has checked this.
export const checkMark = `<svg class="mark" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CSS = `
:root { color-scheme: light dark;
  --bg: #f6f5f1; --panel: #ffffff; --sunk: #efede6; --ink: #1b2232; --muted: #555d70; --line: #dcd9d0; --line-strong: #b9b5aa;
  --accent: #2b5aa0; --accent-soft: #e5ecf7; --ok: #1d7148; --ok-soft: #e2f0e7; --on-ok: #ffffff;
  --warn-ink: #774400; --warn-bg: #fff2d6; --warn-line: #e0b866; --flag: #ffd27a;
  --radius: 10px; --radius-s: 6px; --shadow: 0 1px 2px rgb(27 34 50 / 6%), 0 4px 14px -6px rgb(27 34 50 / 12%); }
@media (prefers-color-scheme: dark) { :root {
  --bg: #14171e; --panel: #1c2029; --sunk: #191c24; --ink: #e8eaf0; --muted: #a7adbb; --line: #313847; --line-strong: #4a5366;
  --accent: #93b6f0; --accent-soft: #1f2a3e; --ok: #74d0a0; --ok-soft: #16281e; --on-ok: #0c1d13;
  --warn-ink: #ffd88a; --warn-bg: #32280f; --warn-line: #6e5621; --flag: #7a5a14; --shadow: none } }
* { box-sizing: border-box }
html { -webkit-text-size-adjust: 100% }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  accent-color: var(--accent); caret-color: var(--accent) }
::selection { background: var(--accent-soft); color: var(--ink) }
h1, h2, h3 { line-height: 1.2; text-wrap: balance }
h1 { font-size: clamp(1.75rem, 1.4rem + 1.4vw, 2.25rem); letter-spacing: -0.02em; margin: 0 0 .5rem }
h2 { font-size: 1.3rem; letter-spacing: -0.01em; margin: 2.5rem 0 .5rem }
h3 { font-size: 1.08rem; margin: 1.25rem 0 .4rem }
p, li { text-wrap: pretty }
a { color: var(--accent); text-underline-offset: .18em; text-decoration-thickness: 1px }
a:hover { text-decoration-thickness: 2px }
:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; border-radius: 2px }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap }
.skip { position: absolute; left: -999px } .skip:focus { left: 16px; top: 8px; z-index: 2; background: var(--panel); padding: 8px 12px }
.mark { flex: none; vertical-align: -0.15em }

header.bar { background: var(--panel); border-bottom: 1px solid var(--line) }
.bar-in { max-width: 1120px; margin: 0 auto; padding: 12px 16px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 20px }
.brand { font-size: 1.15rem; font-weight: 750; letter-spacing: -0.01em; color: var(--ink); text-decoration: none }
.brand:hover { color: var(--accent) }
.role { color: var(--muted); font-size: .9rem; padding-left: 14px; border-left: 1px solid var(--line) }
.bar-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; margin-left: auto; font-size: .95rem }
.bar-nav .here { color: var(--muted); max-width: 32ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
main { max-width: 1120px; margin: 0 auto; padding: 32px 16px 80px }
.lead { color: var(--muted); max-width: 68ch; margin: 0 0 1.5rem; font-size: 1.05rem }
.stats { color: var(--muted); font-variant-numeric: tabular-nums }
.banner { background: var(--warn-bg); color: var(--warn-ink); padding: 10px 14px; border-radius: var(--radius-s); margin: 0 0 24px; max-width: 80ch; font-size: .95rem }
.note { color: var(--muted) }

.button, button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; font: inherit; font-weight: 600;
  padding: 8px 18px; border-radius: 8px; border: 1px solid var(--line-strong); background: var(--panel); color: var(--ink); cursor: pointer;
  text-decoration: none; transition: background-color .15s ease-out, border-color .15s ease-out }
.button:hover, button:hover { background: var(--sunk); border-color: var(--muted) }
.button:active, button:active { transform: translateY(1px) }
.button.primary, button.primary { background: var(--ok); border-color: var(--ok); color: var(--on-ok) }
.button.primary:hover, button.primary:hover { background: color-mix(in srgb, var(--ok) 86%, var(--ink)); border-color: color-mix(in srgb, var(--ok) 86%, var(--ink)) }
button:disabled { cursor: not-allowed; opacity: .6 }
label { display: block; font-weight: 600; margin: 14px 0 0 }
textarea, input:not([type=checkbox]), select { display: block; font: inherit; font-weight: 400; width: 100%; margin-top: 6px; padding: 9px 10px;
  border: 1px solid var(--line-strong); border-radius: var(--radius-s); background: var(--bg); color: var(--ink) }
input[type=file] { padding: 8px; cursor: pointer }
input[type=checkbox] { width: 20px; height: 20px; margin: 0 8px 0 0; vertical-align: -4px; cursor: pointer }
label.check { font-weight: 400; cursor: pointer }
summary { cursor: pointer; width: fit-content }

.flow { list-style: none; padding: 0; margin: 0 0 8px; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; counter-reset: flow }
.flow li { border-top: 3px solid var(--line); padding-top: 8px; color: var(--muted); font-size: .9rem; line-height: 1.35 }
.flow b { display: block; color: var(--ink); font-size: .95rem; margin-bottom: 2px }
.flow b::before { counter-increment: flow; content: counter(flow) ". "; color: var(--muted); font-weight: 600 }
.flow .done { border-top-color: var(--ok) }
.flow [aria-current] { border-top-color: var(--accent) } .flow [aria-current] b { color: var(--accent) }
.flow .failed { border-top-color: var(--warn-ink) } .flow .failed b { color: var(--warn-ink) }
.flow.compact { margin: 20px 0 0 } .flow.compact li { font-size: .85rem }
@media (max-width: 760px) { .flow { grid-template-columns: 1fr; gap: 0 } .flow li { border-top: 0; border-left: 3px solid var(--line); padding: 4px 0 8px 12px }
  .flow .done { border-left-color: var(--ok) } .flow [aria-current] { border-left-color: var(--accent) } .flow .failed { border-left-color: var(--warn-ink) }
  .flow.compact { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px } .flow.compact li { border-left: 0; border-top: 3px solid var(--line); padding: 6px 0 0; font-size: .78rem }
  .flow.compact .done { border-top-color: var(--ok) } .flow.compact [aria-current] { border-top-color: var(--accent) } .flow.compact .failed { border-top-color: var(--warn-ink) }
  .flow.compact b { font-size: .8rem } .flow.compact b::before { content: none } }

.meter { height: 6px; border-radius: 3px; background: var(--sunk); box-shadow: inset 0 0 0 1px var(--line); overflow: hidden }
.meter span { display: block; height: 100%; background: var(--ok); border-radius: 3px }
.meter.busy span { width: 35%; background: var(--accent); animation: busy 1.6s cubic-bezier(.4, 0, .2, 1) infinite }
@keyframes busy { from { transform: translateX(-100%) } to { transform: translateX(290%) } }
.chip { display: inline-flex; align-items: center; gap: 6px; font-size: .88rem; font-weight: 600; padding: 2px 10px; border-radius: 999px; white-space: nowrap }
.chip.ok { background: var(--ok-soft); color: var(--ok) } .chip.warn { background: var(--warn-bg); color: var(--warn-ink) }
.chip.busy { background: var(--accent-soft); color: var(--accent) } .chip.todo { background: var(--sunk); color: var(--ink) }

.home { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 32px; align-items: start; margin-top: 8px }
@media (max-width: 860px) { .home { grid-template-columns: 1fr } }
.home h2 { margin-top: 0 }
.decks { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px }
.deck { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px 18px; box-shadow: var(--shadow);
  display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 10px 16px; align-items: center }
.deck h3 { margin: 0; font-size: 1.1rem } .deck .chip { justify-self: start } .deck .stats { margin: 2px 0 0; font-size: .92rem }
.deck .meter { grid-column: 1 / -1 }
.deck-foot { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; font-size: .95rem }
.deck-foot .state { color: var(--muted); margin: 0; flex: 1 1 240px }
.deck-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin-left: auto }
@media (max-width: 480px) { .deck { grid-template-columns: 1fr } .deck-actions { width: 100%; justify-content: space-between } }
.empty { border: 1px dashed var(--line-strong); border-radius: var(--radius); padding: 18px; color: var(--muted); margin: 0 }
.add { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 20px; box-shadow: var(--shadow) }
.add h3 { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line) }
.add form button { margin-top: 16px } .add .banner { margin: 8px 0 0; font-size: .92rem }
.how { margin: 8px 0 40px }
.how h2 { font-size: 1rem; margin: 0 0 12px; color: var(--muted); font-weight: 600 }

.progress { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px 18px; margin: 24px 0 8px; box-shadow: var(--shadow) }
.progress p { margin: 0 0 10px } .progress strong { font-size: 1.1rem; color: var(--ink) }
.lead strong { color: var(--ink) }
.tally { list-style: none; padding: 0; margin: 12px 0 0; display: flex; flex-wrap: wrap; gap: 8px 20px; font-size: .95rem }
.complete { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--line) }
.complete p { margin: 0; color: var(--ok); font-weight: 600; display: flex; gap: 8px; align-items: center }
.queue > h2 { scroll-margin-top: 16px }
.queue > .note { margin: 0 0 12px; max-width: 70ch }
.bulk { margin: 4px 0 16px }

.item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 24px; background: var(--panel);
  border: 1px solid var(--line); border-radius: var(--radius); padding: 18px; margin: 14px 0; box-shadow: var(--shadow) }
@media (max-width: 760px) { .item { grid-template-columns: 1fr; gap: 16px; padding: 14px } }
.item.flagged { border-color: var(--warn-line); box-shadow: 0 0 0 1px var(--warn-line), var(--shadow) }
.item.done { box-shadow: none; background: transparent }
.label { font-size: .85rem; font-weight: 600; color: var(--muted); margin: 0 0 8px }
.source img { display: block; max-width: 100%; height: auto; max-height: 420px; object-fit: contain; border: 1px solid var(--line); border-radius: var(--radius-s); background: #fff }
.output { overflow-x: auto } .output figure { margin: 0 0 8px }
.output > :is(h3, p, ul, ol, table, figure):first-of-type { margin-top: 0 }
.why { background: var(--warn-bg); color: var(--warn-ink); border-radius: var(--radius-s); padding: 10px 14px; margin: 0 0 14px }
.why p { margin: 0; font-weight: 700 } .why .hint { font-weight: 400; margin-top: 6px }
.output summary { color: var(--accent); font-weight: 600 }
.checks { margin: 4px 0 0; padding-left: 20px }
table { border-collapse: collapse; margin: 8px 0; font-variant-numeric: tabular-nums }
th, td { border: 1px solid var(--line); padding: 6px 10px; text-align: left; vertical-align: top }
thead th { background: var(--sunk) }
@media (max-width: 480px) { table { font-size: .9rem } th, td { padding: 5px 6px } }
caption { text-align: left; font-weight: 600; padding-bottom: 6px; caption-side: top }
.flag { background: var(--flag); font-weight: 700; outline: 2px solid var(--warn-ink); outline-offset: -2px }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px }
.actions form { margin: 0 }
details.edit-box { margin-top: 4px }
details.edit-box summary { color: var(--accent); font-weight: 600; padding: 10px 0; min-height: 44px }
form.edit button { margin-top: 16px }
.status { font-weight: 600; display: flex; align-items: center; gap: 8px; margin: 14px 0 0 }
.status.accepted { color: var(--ok) } .status.rejected { color: var(--muted) }
.working > * { max-width: 640px } .working .meter { margin: 20px 0 }

.student { max-width: 760px }
.student h2 { margin-top: 0 }
.student section { border-top: 1px solid var(--line); padding-top: 24px; margin-top: 32px }
.slide-no { display: block; font-size: .85rem; font-weight: 600; color: var(--muted); letter-spacing: 0; margin-bottom: 4px }
.student figure { margin: 12px 0 } .student figure img { display: block; max-width: 100%; height: auto; border-radius: var(--radius-s); background: #fff; border: 1px solid var(--line) }
.student figcaption { margin-top: 8px }
.student details { margin: 8px 0 } .student summary { color: var(--accent); font-weight: 600; padding: 8px 0 }
.student.simplified { font-size: 21px; line-height: 1.7 } .student.simplified li { margin: 8px 0 }
.student .meta { color: var(--muted); margin: 0 0 12px }
.verified { display: flex; gap: 8px; align-items: flex-start; background: var(--ok-soft); color: var(--ok); font-weight: 600;
  border-radius: var(--radius-s); padding: 10px 14px; margin: 0 0 8px; font-size: 1rem; line-height: 1.45 }
.verified .mark { margin-top: 3px }
.profile-note { color: var(--muted); font-size: 1rem; margin: 0 0 8px }
.pending { color: var(--muted); font-style: italic }
.profiles { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto }
.profiles > span { color: var(--muted); font-size: .9rem }
.switch { display: inline-flex; border: 1px solid var(--line-strong); border-radius: 8px; padding: 2px; background: var(--sunk) }
.switch a { display: inline-flex; align-items: center; min-height: 40px; padding: 4px 14px; border-radius: 6px; color: var(--ink); text-decoration: none; font-size: .95rem }
.switch a:hover { background: var(--panel) }
.switch a[aria-current] { background: var(--panel); font-weight: 700; color: var(--accent); box-shadow: 0 0 0 1px var(--line-strong) }
.catalog { list-style: none; padding: 0; margin: 0; display: grid; gap: 10px }
.catalog li { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px 16px }
.catalog a { font-size: 1.1rem; font-weight: 600 }
.catalog .stats { display: block; font-size: .95rem; margin-top: 2px }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important } .meter.busy span { width: 100%; opacity: .5 } }
`;

export function page(title: string, body: string, lang = "en") {
  const skip = lang === "id" ? "Langsung ke isi" : "Skip to content";

  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body><a class="skip" href="#main">${skip}</a>${body}</body></html>`;
}

export const bar = (nav: string) =>
  `<header class="bar"><div class="bar-in"><a class="brand" href="/">Samata</a><span class="role">Lecturer workspace</span><nav class="bar-nav" aria-label="Workspace">${nav}</nav></div></header>`;
