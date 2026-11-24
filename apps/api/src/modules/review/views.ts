import { bar, checkMark, esc, page } from "../../platform/html.ts";
import { Content, type Check, type Deck, type Element } from "../../shared/domain.ts";
import { flow } from "../decks/views.ts";
import { renderElement } from "../student/render.ts";

const modeBanner = (deck: Deck) =>
  deck.mode === "fixture"
    ? `<p class="banner" role="note"><b>Demo mode.</b><span>No live model call ran: this deck's AI draft is a hand-written stand-in for model output, with one misread table cell and one value added that is not on the slide. The checks, review and release gate below run for real.</span></p>`
    : `<p class="stats">Converted by ${esc(deck.model)}.</p>`;

function whyFlagged(checks: Check[], cells: number) {
  if (!checks.length) return "";

  const hint = cells
    ? `<p class="hint">The highlighted cell is the value to compare with the slide.</p>`
    : "";

  return `<div class="why"><p>Why this was flagged</p><ul class="checks">${checks.map((c) => `<li>${esc(c.message)}</li>`).join("")}</ul>${hint}</div>`;
}

const grid = (header: string[], rows: string[][]) =>
  [header, ...rows].map((r) => r.join(" | ")).join("\n");

// A rejected edit comes back with what the lecturer typed and the field that needs fixing.
export type EditError = {
  id: string;
  form: Record<string, string>;
  field: string;
  message: string;
};

function editFields(el: Element, error?: EditError) {
  const c = el.content;
  const typed = error?.id === el.id ? error.form : undefined;
  const value = (name: string, fallback: string) => typed?.[name] ?? fallback;

  const invalid = (name: string) =>
    error?.id === el.id && error.field === name
      ? ` aria-invalid="true" aria-describedby="${el.id}-err"`
      : "";

  const message = (name: string) =>
    error?.id === el.id && error.field === name
      ? `<p class="field-error" id="${el.id}-err">${esc(error.message)}</p>`
      : "";

  const area = (name: string, label: string, fallback: string, rows = 3) =>
    `<label>${label}<textarea name="${name}" rows="${rows}"${invalid(name)}>${esc(value(name, fallback))}</textarea></label>${message(name)}`;

  switch (c.kind) {
    case "heading":
    case "paragraph":
      return area("text", "Text", c.text, 4);
    case "list": {
      const ordered = typed ? typed.ordered === "on" : c.ordered;

      return `${area("items", "Items, one per line", c.items.join("\n"), 5)}<label class="check"><input type="checkbox" name="ordered" ${ordered ? "checked" : ""}>Numbered list</label>`;
    }

    case "table":
      return `<label>Caption<input name="caption" value="${esc(value("caption", c.caption))}"${invalid("caption")}></label>${message("caption")}${area("grid", "Cells, one row per line, separated by |. First line is the header.", grid(c.table.header, c.table.rows), 6)}`;
    case "figure": {
      const type = value("figureType", c.figureType);

      return `<label>Type<select name="figureType">${["chart", "diagram", "photo", "decorative"].map((t) => `<option ${t === type ? "selected" : ""}>${t}</option>`).join("")}</select></label>
${area("alt", "Short description", c.alt)}${area("longDescription", "Full description", c.longDescription, 5)}
${area("grid", "Data behind the chart (optional), rows separated by |, first line is the header", c.data ? grid(c.data.header, c.data.rows) : "", 5)}`;
    }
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

// A row with more or fewer cells than the header would shift every value after it into the wrong column.
function raggedRow(table: { header: string[]; rows: string[][] }) {
  const at = table.rows.findIndex((r) => r.length !== table.header.length);

  return at < 0
    ? null
    : `Line ${at + 2} has ${table.rows[at]!.length} cells but the header has ${table.header.length}. Check the | separators on that line.`;
}

type Parsed = { content: Content } | { field: string; message: string };

export function parseEdit(kind: Content["kind"], form: Record<string, string>): Parsed {
  const v = (k: string) => (form[k] ?? "").trim();

  switch (kind) {
    case "heading":
    case "paragraph":
      return v("text")
        ? { content: Content.parse({ kind, text: v("text") }) }
        : {
            field: "text",
            message: `A ${kind} cannot be empty. Type its text, or reject the item instead.`,
          };
    case "list": {
      const items = v("items")
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      return items.length
        ? { content: Content.parse({ kind, ordered: form.ordered === "on", items }) }
        : { field: "items", message: "A list needs at least one item, one per line." };
    }

    case "table": {
      const table = parseGrid(v("grid"));

      if (!v("caption"))
        return {
          field: "caption",
          message: "Give the table a caption; screen readers announce it first.",
        };

      if (!table || !table.rows.length)
        return { field: "grid", message: "A table needs a header line and at least one row." };

      const ragged = raggedRow(table);

      return ragged
        ? { field: "grid", message: ragged }
        : { content: Content.parse({ kind, caption: v("caption"), table }) };
    }

    case "figure": {
      const data = parseGrid(v("grid"));
      const ragged = data && raggedRow(data);

      if (v("figureType") !== "decorative" && !v("alt"))
        return {
          field: "alt",
          message: "Describe the figure in one sentence, or set its type to decorative.",
        };

      if (ragged) return { field: "grid", message: ragged };

      return {
        content: Content.parse({
          kind,
          figureType: v("figureType"),
          alt: v("alt"),
          longDescription: v("longDescription"),
          data,
          unreadable: [],
        }),
      };
    }
  }
}

function reviewItem(deck: Deck, el: Element, error?: EditError) {
  const flagged = el.checks.flatMap((c) => c.cells ?? []);
  const done = el.status !== "draft";
  const state = done ? " done" : el.checks.length ? " flagged" : "";

  // The slide crop already sits beside the output, and the student image route 404s for drafts.
  const output = renderElement(el, "screen-reader", flagged)
    .replace(/<img [^>]*>/, "")
    .replace("<details>", "<details open>");

  const statusLine = done
    ? `<p class="status ${el.status}">${el.status === "accepted" ? `${checkMark}${el.author === "lecturer" ? "Edited and released to students" : "Accepted and released to students"}` : "Rejected, hidden from students"}</p>`
    : "";

  const actions = done
    ? ""
    : `<div class="actions">
<form method="post" action="/elements/${el.id}/accept" class="timed"><input type="hidden" name="shownAt">${el.checks.length ? "<button>Accept as is</button>" : '<button class="primary">Accept</button>'}</form>
<form method="post" action="/elements/${el.id}/reject" class="timed"><input type="hidden" name="shownAt"><button>Reject</button></form>
</div>
<details class="edit-box"${error?.id === el.id ? " open" : ""}><summary>Edit before accepting</summary><form method="post" action="/elements/${el.id}/edit" class="edit timed"><input type="hidden" name="shownAt">${editFields(el, error)}<button class="primary">Save and accept</button></form></details>`;

  return `<article class="item${state}" id="${el.id}" tabindex="-1" aria-labelledby="${el.id}-h">
<div class="source"><p class="label" id="${el.id}-h">Slide ${el.page}, ${el.content.kind}</p><img src="/review/decks/${deck.id}/crop/${el.id}.png" alt="Original ${el.content.kind} from slide ${el.page}"></div>
<div class="output"><p class="label">Samata's version${el.author === "lecturer" ? ", edited by lecturer" : ", AI draft"}</p>${whyFlagged(el.checks, flagged.length)}${output}${statusLine}${actions}</div>
</article>`;
}

function unfinishedPage(deck: Deck) {
  const processing = deck.state === "processing";

  const message = processing
    ? `Converting ${deck.pageCount} slide${deck.pageCount === 1 ? "" : "s"}. This page reloads once the items are ready to review. <a href="/decks/${deck.id}/review">Check now</a>`
    : esc(deck.error ?? "Conversion failed.");

  return page(
    `${processing ? "Converting" : "Failed"}: ${deck.title}`,
    `${bar(`<span class="here">${esc(deck.title)}</span>`)}
<main id="main" class="working">${processing ? modeBanner(deck) : ""}
<h1>${processing ? "Converting your deck" : "Conversion failed"}</h1>
<p class="lead">${esc(deck.title)}, ${esc(deck.course)}</p>
${flow(1, true, !processing)}
${processing ? `<div class="meter busy" aria-hidden="true"><span></span></div>` : ""}
<p role="status">${message}</p>
${processing ? "" : `<p><a class="button primary" href="/">Back to your decks</a></p>`}</main>${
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

function progress(deck: Deck, elements: Element[], median: string, note: string) {
  const drafts = elements.filter((e) => e.status === "draft");
  const flagged = drafts.filter((e) => e.checks.length > 0).length;
  const verified = elements.length - drafts.length;
  const released = elements.filter((e) => e.status === "accepted").length;
  const width = elements.length ? Math.round((verified / elements.length) * 100) : 0;

  const next = drafts.length
    ? `<ul class="tally"><li><a href="#flagged-h">${flagged} need a closer look</a></li><li><a href="#clean-h">${drafts.length - flagged} passed every check</a></li><li><a href="#done-h">${verified} verified</a></li></ul>`
    : `<div class="complete"><p>${checkMark}Every item is verified. Students now see the ${released} you accepted.</p><a class="button primary" href="/decks/${deck.id}/student">Open the student view</a></div>`;

  return `<div class="progress" id="progress"><p class="stats"><strong>${verified} of ${elements.length} items verified</strong>${median}</p>
<div class="meter" aria-hidden="true"><span style="width:${width}%"></span></div>${next}${note}</div>`;
}

function lastNote(elements: Element[], opts: { last?: Element; error?: EditError }) {
  const failed = opts.error && elements.find((e) => e.id === opts.error!.id);

  if (failed)
    return `<p class="last error" role="alert">${itemName(failed)} was not saved. ${esc(opts.error!.message)}</p>`;

  if (!opts.last) return "";

  const done =
    opts.last.status === "rejected"
      ? "rejected, hidden from students"
      : opts.last.author === "lecturer"
        ? "edited and released to students"
        : "accepted and released to students";

  return `<p class="last" role="status">${checkMark}${itemName(opts.last)} ${done}.</p>`;
}

function queue(id: string, heading: string, intro: string, body: string) {
  return `<section class="queue" aria-labelledby="${id}"><h2 id="${id}">${heading}</h2>${body ? `<p class="note">${intro}</p>${body}` : `<p class="empty">${intro}</p>`}</section>`;
}

const itemName = (el: Element) => `Slide ${el.page}, ${el.content.kind}`;

// The order items wait in on the page: flagged first, then the ones that passed every check.
const waiting = (elements: Element[]) => {
  const drafts = elements.filter((e) => e.status === "draft");

  return [
    ...drafts.filter((e) => e.checks.length > 0),
    ...drafts.filter((e) => e.checks.length === 0),
  ];
};

// Where to land after a decision: the item that was below it in the queue, else the first one still waiting.
export function nextAnchor(before: Element[], after: Element[], decided: string) {
  const queue = waiting(before);
  const left = new Set(waiting(after).map((e) => e.id));

  const next = queue
    .slice(queue.findIndex((e) => e.id === decided) + 1)
    .find((e) => left.has(e.id));

  return next?.id ?? waiting(after)[0]?.id ?? "progress";
}

export function reviewPage(
  deck: Deck,
  elements: Element[],
  stats: { reviewed: number; median_seconds: number | null },
  opts: { last?: Element; error?: EditError } = {},
) {
  if (deck.state !== "ready") return unfinishedPage(deck);

  const drafts = elements.filter((e) => e.status === "draft");
  const flagged = drafts.filter((e) => e.checks.length > 0);
  const clean = drafts.filter((e) => e.checks.length === 0);
  const done = elements.filter((e) => e.status !== "draft");
  const items = (list: Element[]) => list.map((e) => reviewItem(deck, e, opts.error)).join("");

  const median =
    stats.median_seconds == null ? "" : `, median ${stats.median_seconds.toFixed(1)} s per item`;

  const bulk = clean.length
    ? `<form method="post" action="/decks/${deck.id}/accept-clean" class="bulk"><button class="primary">Accept all ${clean.length} items that passed every check</button></form>`
    : "";

  return page(
    `Review: ${deck.title}`,
    `${bar(`<span class="here">${esc(deck.title)}</span><a href="/decks/${deck.id}/student">Student view</a>`)}
<main id="main">${modeBanner(deck)}
<h1>Verify before students see it</h1>
<p class="lead"><strong>${esc(deck.title)}</strong>, ${esc(deck.course)}. Each item puts the original slide beside Samata's accessible version. Students only ever receive items you accept.</p>
${flow(drafts.length ? 3 : 5, true)}
${progress(deck, elements, median, lastNote(elements, opts))}
${queue(
  "flagged-h",
  `Needs a closer look (${flagged.length})`,
  flagged.length
    ? "A check found something in these items that does not match the slide. Compare them with the slide, then fix and accept, or reject."
    : "Nothing flagged is waiting for you.",
  items(flagged),
)}
${queue(
  "clean-h",
  `Passed every check (${clean.length})`,
  clean.length
    ? "Every number and table cell in these items matches the slide. Skim them, then accept them together or one by one."
    : "No unchecked items are waiting.",
  bulk + items(clean),
)}
${queue(
  "done-h",
  `Verified (${done.length})`,
  done.length
    ? "Accepted items are on the student page now. Rejected items stay hidden."
    : "Nothing verified yet. Items move here as you accept or reject them.",
  items(done),
)}
</main>
<script>
const shownAt = Date.now();
for (const f of document.querySelectorAll("main form")) f.addEventListener("submit", () => {
  if (f.shownAt) f.shownAt.value = String(shownAt);
  // One decision per click: a second click while the page loads would post the same decision again.
  for (const b of f.querySelectorAll("button")) b.disabled = true;
});
// After a decision the page opens on the next item; focus it so a screen reader starts there.
const target = location.hash && document.getElementById(location.hash.slice(1));
if (target && target.classList.contains("item")) target.focus({ preventScroll: true });
// A rejected edit opens on the field to fix.
document.querySelector("[aria-invalid=true]")?.focus();
</script>`,
  );
}
