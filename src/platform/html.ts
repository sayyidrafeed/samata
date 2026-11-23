export const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

const CSS = `
:root { --bg: #f7f6f2; --panel: #ffffff; --ink: #1d2433; --muted: #5a6275; --line: #d9dbe1;
  --accent: #2f5fa7; --ok: #1f7a4d; --warn-bg: #fff4dc; --warn-ink: #7a4b00; --flag: #ffd27a; }
@media (prefers-color-scheme: dark) { :root { --bg: #15181f; --panel: #1d212b; --ink: #e8eaf0; --muted: #a3a9b8;
  --line: #333a48; --accent: #8fb3ef; --ok: #6fcf9b; --warn-bg: #3a2e12; --warn-ink: #ffd88a; --flag: #7a5a14; } }
* { box-sizing: border-box }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif }
a { color: var(--accent) } :focus-visible { outline: 3px solid var(--accent); outline-offset: 2px }
.skip { position: absolute; left: -999px } .skip:focus { left: 16px; top: 8px; background: var(--panel); padding: 8px }
header.bar { display: flex; flex-wrap: wrap; gap: 8px 24px; align-items: baseline; padding: 14px 24px; border-bottom: 1px solid var(--line); background: var(--panel) }
header.bar strong { font-size: 19px }
main { max-width: 1120px; margin: 0 auto; padding: 24px 16px 64px }
.banner { background: var(--warn-bg); color: var(--warn-ink); padding: 10px 14px; border-radius: 8px; margin-bottom: 20px }
.stats { color: var(--muted); font-variant-numeric: tabular-nums }
.item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 20px; background: var(--panel);
  border: 1px solid var(--line); border-radius: 10px; padding: 16px; margin: 14px 0 }
@media (max-width: 760px) { .item { grid-template-columns: 1fr } }
.item.flagged { border-left: 5px solid var(--warn-ink) }
.label { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: var(--muted); margin: 0 0 6px }
.source img { max-width: 100%; border: 1px solid var(--line); border-radius: 6px; background: #fff }
.output img { display: none } .output { overflow-x: auto }
.checks { background: var(--warn-bg); color: var(--warn-ink); border-radius: 8px; padding: 8px 12px 8px 30px; margin: 10px 0 }
table { border-collapse: collapse; margin: 8px 0 } th, td { border: 1px solid var(--line); padding: 6px 10px; text-align: left }
caption { text-align: left; font-weight: 600; padding-bottom: 4px }
.flag { background: var(--flag); font-weight: 700 }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px }
button { font: inherit; padding: 8px 16px; border-radius: 8px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer }
button.primary { background: var(--ok); border-color: var(--ok); color: #fff }
textarea, input, select { font: inherit; width: 100%; padding: 8px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--ink) }
form.edit label { display: block; margin-top: 10px; font-weight: 600 }
.status { font-weight: 600 } .status.accepted { color: var(--ok) } .status.rejected { color: var(--muted) }
.student { max-width: 760px } .student section { border-top: 1px solid var(--line); padding-top: 8px; margin-top: 24px }
.student figure { margin: 12px 0 } .student figure img { max-width: 100%; border-radius: 6px; background: #fff }
.student.simplified { font-size: 21px; line-height: 1.7 } .student.simplified li { margin: 8px 0 }
.pending { color: var(--muted); font-style: italic }
.catalog { padding-left: 20px } .catalog li { margin: 8px 0 } .catalog .stats { display: block; font-size: 15px }
nav.profiles a[aria-current] { font-weight: 700; text-decoration: none; color: var(--ink) }
`;

export function page(title: string, body: string, lang = "en") {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body><a class="skip" href="#main">Skip to content</a>${body}</body></html>`;
}

export const bar = (inner: string) =>
  `<header class="bar"><strong><a href="/">Samata</a></strong>${inner}</header>`;
