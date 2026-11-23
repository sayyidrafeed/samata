import { bar, esc, page } from "../../platform/html.ts";
import { Content, type Check, type Deck, type Element } from "../../shared/domain.ts";
import { renderElement } from "../student/render.ts";

const modeBanner = (deck: Deck) =>
  deck.mode === "fixture"
    ? `<p class="banner" role="note">Demo mode. No live model call ran: this deck's AI draft is a hand-written stand-in for model output, with one misread table cell and one value added that is not on the slide. The checks, review and release gate below run for real.</p>`
    : `<p class="stats">Converted by ${esc(deck.model)}.</p>`;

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
