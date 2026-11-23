import {
  Content,
  PROFILES,
  type Check,
  type Deck,
  type DeckState,
  type Element,
  type Profile,
} from "./domain.ts";
import { esc, renderElement, renderStudentDeck } from "./render.ts";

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
nav.profiles a[aria-current] { font-weight: 700; text-decoration: none; color: var(--ink) }
`;

function page(title: string, body: string, lang = "en") {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><style>${CSS}</style></head><body><a class="skip" href="#main">Skip to content</a>${body}</body></html>`;
}

const bar = (inner: string) =>
  `<header class="bar"><strong><a href="/">Samata</a></strong>${inner}</header>`;

const modeBanner = (deck: Deck) =>
  deck.mode === "fixture"
    ? `<p class="banner" role="note">Demo mode. No live model call ran: this deck's AI draft is a hand-written stand-in for model output, with one misread table cell and one value added that is not on the slide. The checks, review and release gate below run for real.</p>`
    : `<p class="stats">Converted by ${esc(deck.model)}.</p>`;

const STATE_NOTE: Record<DeckState, string> = {
  processing: " Converting.",
  ready: "",
  failed: " Conversion failed.",
};

export function homePage(decks: Deck[], canUpload: boolean) {
  const list = decks.length
    ? `<ul>${decks.map((d) => `<li><a href="/decks/${d.id}/review">${esc(d.title)}</a>, ${esc(d.course)}.${STATE_NOTE[d.state]} <a href="/decks/${d.id}/student">Student view</a></li>`).join("")}</ul>`
    : "<p>No decks yet.</p>";

  return page(
    "Samata",
    `${bar('<span class="stats">Lecturer workspace</span>')}<main id="main">
<h1>Course materials</h1>
<p>Upload a lecture deck as PDF. Samata converts it once, checks the result against the slide, and holds every item until you accept it.</p>
<form method="post" action="/decks/sample"><button class="primary">Load the sample deck (Statistika Dasar)</button></form>
<h2>Upload a deck</h2>
${
  canUpload
    ? ""
    : `<p class="banner" role="note">No model key is set (NETRA_API_KEY or GEMINI_API_KEY), so only the sample deck can be converted.</p>`
}
<form method="post" action="/decks" enctype="multipart/form-data">
<label>Title <input name="title" required></label>
<label>Course <input name="course" required></label>
<label>PDF <input type="file" name="pdf" accept="application/pdf" required></label>
<p><button>Convert</button></p></form>
<h2>Your decks</h2>${list}</main>`,
  );
}

function checkList(checks: Check[]) {
  return checks.length
    ? `<ul class="checks">${checks.map((c) => `<li>${esc(c.message)}</li>`).join("")}</ul>`
    : "";
}

const grid = (header: string[], rows: string[][]) =>
  [header, ...rows].map((r) => r.join(" | ")).join("\n");

function editFields(c: Content) {
  const area = (name: string, label: string, value: string, rows = 3) =>
    `<label>${label}<textarea name="${name}" rows="${rows}">${esc(value)}</textarea></label>`;

  switch (c.kind) {
    case "heading":
    case "paragraph":
      return area("text", "Text", c.text, 4);
    case "list":
      return `${area("items", "Items, one per line", c.items.join("\n"), 5)}<label><input type="checkbox" name="ordered" ${c.ordered ? "checked" : ""} style="width:auto"> Numbered list</label>`;
    case "table":
      return `<label>Caption<input name="caption" value="${esc(c.caption)}"></label>${area("grid", "Cells, one row per line, separated by |. First line is the header.", grid(c.table.header, c.table.rows), 6)}`;
    case "figure":
      return `<label>Type<select name="figureType">${["chart", "diagram", "photo", "decorative"].map((t) => `<option ${t === c.figureType ? "selected" : ""}>${t}</option>`).join("")}</select></label>
${area("alt", "Short description", c.alt)}${area("longDescription", "Full description", c.longDescription, 5)}
${area("grid", "Data behind the chart (optional), rows separated by |, first line is the header", c.data ? grid(c.data.header, c.data.rows) : "", 5)}`;
  }
}

function parseGrid(text: string) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split("|").map((c) => c.trim()));

  return lines.length ? { header: lines[0]!, rows: lines.slice(1) } : null;
}

export function parseEdit(kind: Content["kind"], form: Record<string, string>): Content {
  const v = (k: string) => (form[k] ?? "").trim();

  switch (kind) {
    case "heading":
    case "paragraph":
      return Content.parse({ kind, text: v("text") });
    case "list":
      return Content.parse({
        kind,
        ordered: form.ordered === "on",
        items: v("items")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      });
    case "table":
      return Content.parse({ kind, caption: v("caption"), table: parseGrid(v("grid")) });
    case "figure":
      return Content.parse({
        kind,
        figureType: v("figureType"),
        alt: v("alt"),
        longDescription: v("longDescription"),
        data: parseGrid(v("grid")),
        unreadable: [],
      });
  }
}

function reviewItem(deck: Deck, el: Element) {
  const flagged = el.checks.flatMap((c) => c.cells ?? []);
  const output = renderElement(el, "screen-reader", flagged).replace("<details>", "<details open>");
  const done = el.status !== "draft";

  const statusLine = done
    ? `<p class="status ${el.status}">${el.status === "accepted" ? (el.author === "lecturer" ? "Edited and released" : "Accepted and released") : "Rejected, hidden from students"}</p>`
    : "";

  const actions = done
    ? ""
    : `<div class="actions">
<form method="post" action="/elements/${el.id}/accept" class="timed"><input type="hidden" name="shownAt"><button class="primary">Accept</button></form>
<form method="post" action="/elements/${el.id}/reject" class="timed"><input type="hidden" name="shownAt"><button>Reject</button></form>
</div>
<details><summary>Edit before accepting</summary><form method="post" action="/elements/${el.id}/edit" class="edit timed"><input type="hidden" name="shownAt">${editFields(el.content)}<p><button class="primary">Save and accept</button></p></form></details>`;

  return `<article class="item${el.checks.length && !done ? " flagged" : ""}" id="${el.id}" aria-labelledby="${el.id}-h">
<div class="source"><p class="label" id="${el.id}-h">Slide ${el.page}, ${el.content.kind}</p><img src="/review/decks/${deck.id}/crop/${el.id}.png" alt="Original ${el.content.kind} from slide ${el.page}"></div>
<div class="output"><p class="label">Samata's version${el.author === "lecturer" ? ", edited by lecturer" : ", AI draft"}</p>${output}${checkList(el.checks)}${statusLine}${actions}</div>
</article>`;
}

function unfinishedPage(deck: Deck) {
  const processing = deck.state === "processing";

  const message = processing
    ? `Converting ${deck.pageCount} slide${deck.pageCount === 1 ? "" : "s"}. This page reloads once the items are ready to review. <a href="/decks/${deck.id}/review">Check now</a>`
    : `${esc(deck.error ?? "Conversion failed.")} <a href="/">Back to your decks</a>`;

  return page(
    `${processing ? "Converting" : "Failed"}: ${deck.title}`,
    `${bar(`<span>${esc(deck.title)}</span>`)}
<main id="main">${modeBanner(deck)}
<h1>${processing ? "Converting your deck" : "Conversion failed"}</h1>
<p role="status">${message}</p></main>${
      processing
        ? `<script>
setInterval(async () => {
  const r = await fetch("/decks/${deck.id}/state");
  if (r.ok && (await r.json()).state !== "processing") location.reload();
}, 2000);
</script>`
        : ""
    }`,
  );
}

export function reviewPage(
  deck: Deck,
  elements: Element[],
  stats: { reviewed: number; median_seconds: number | null },
) {
  if (deck.state !== "ready") return unfinishedPage(deck);

  const drafts = elements.filter((e) => e.status === "draft");
  const flagged = drafts.filter((e) => e.checks.length > 0);
  const clean = drafts.filter((e) => e.checks.length === 0);
  const done = elements.filter((e) => e.status !== "draft");

  const median =
    stats.median_seconds == null ? "" : `, median ${stats.median_seconds.toFixed(1)} s per item`;

  return page(
    `Review: ${deck.title}`,
    `${bar(`<span>${esc(deck.title)}</span><span class="stats">${done.length} of ${elements.length} items verified${median}</span><a href="/decks/${deck.id}/student">Student view</a>`)}
<main id="main">${modeBanner(deck)}
<h1>Verify before students see it</h1>
<p>Each item shows the original slide on the left and Samata's accessible version on the right. Students only ever receive items you accept.</p>
<section aria-labelledby="flagged-h"><h2 id="flagged-h">Needs a closer look (${flagged.length})</h2>
${flagged.length ? flagged.map((e) => reviewItem(deck, e)).join("") : "<p>Nothing flagged.</p>"}</section>
<section aria-labelledby="clean-h"><h2 id="clean-h">Passed every check (${clean.length})</h2>
${clean.length ? `<form method="post" action="/decks/${deck.id}/accept-clean"><button class="primary">Accept all ${clean.length} items that passed every check</button></form>` : ""}
${clean.map((e) => reviewItem(deck, e)).join("")}</section>
<section aria-labelledby="done-h"><h2 id="done-h">Verified (${done.length})</h2>${done.map((e) => reviewItem(deck, e)).join("")}</section>
</main>
<script>
const shownAt = Date.now();
for (const f of document.querySelectorAll("form.timed")) f.addEventListener("submit", () => { f.shownAt.value = String(shownAt) });
</script>`,
  );
}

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
