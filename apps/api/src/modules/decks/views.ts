import { bar, checkMark, esc, page } from "../../platform/html.ts";
import type { Deck } from "../../shared/domain.ts";
import type { DeckProgress } from "./repository.ts";

const STEPS = [
  ["Upload", "Add a lecture deck as a PDF."],
  ["Convert", "Samata drafts an accessible version of every heading, list, table and chart."],
  ["Check", "Each number and table cell is compared with the slide, and mismatches are flagged."],
  ["Verify", "You accept, fix or reject each item beside its slide."],
  ["Students read", "Students see only the items you accepted."],
] as const;

// at is the index of the step in progress; STEPS.length means every step is done.
export function flow(at: number, compact: boolean, failed = false) {
  const steps = STEPS.map(([name, detail], i) => {
    const current = i === at;
    const cls = current && failed ? "failed" : i < at ? "done" : "";
    const state = i < at ? "done" : current ? (failed ? "failed" : "") : "";

    return `<li${cls ? ` class="${cls}"` : ""}${current && !failed ? ' aria-current="step"' : ""}><b>${name}</b>${compact ? "" : detail}${state ? `<span class="sr">, ${state}</span>` : ""}</li>`;
  }).join("");

  return `<ol class="flow${compact ? " compact" : ""}" aria-label="How a deck reaches students">${steps}</ol>`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function deckCard(d: Deck & DeckProgress) {
  const verified = d.total - d.drafts;
  const review = `/decks/${d.id}/review`;
  const student = `<a href="/decks/${d.id}/student">Student view</a>`;
  let chip, detail, action;

  if (d.state === "processing") {
    chip = `<span class="chip busy">Converting</span>`;
    detail = "Drafting and checking each slide.";
    action = `<a class="button" href="${review}">See progress</a>`;
  } else if (d.state === "failed") {
    chip = `<span class="chip warn">Conversion failed</span>`;
    detail = esc(d.error ?? "The conversion stopped.");
    action = `<a class="button" href="${review}">See what happened</a>`;
  } else if (d.drafts > 0) {
    chip = `<span class="chip ${d.flagged ? "warn" : "todo"}">${d.flagged ? `${d.flagged} flagged` : "Ready to verify"}</span>`;
    detail = `${verified} of ${plural(d.total, "item")} verified. Students see ${d.released}.`;
    action = `<a class="button primary" href="${review}">${verified ? "Continue review" : "Start review"}</a>`;
  } else {
    chip = `<span class="chip ok">${checkMark}All verified</span>`;
    detail = `All ${d.total} verified. ${plural(d.released, "item")} released to students.`;
    action = `<a class="button" href="${review}">Open review</a>`;
  }

  const meter =
    d.state === "ready" && d.total
      ? `<div class="meter" aria-hidden="true"><span style="width:${Math.round((verified / d.total) * 100)}%"></span></div>`
      : d.state === "processing"
        ? `<div class="meter busy" aria-hidden="true"><span></span></div>`
        : "";

  return `<li class="deck"><div><h3><a href="${review}">${esc(d.title)}</a></h3><p class="stats">${esc(d.course)}, ${plural(d.pageCount, "slide")}</p></div>${chip}
${meter}<div class="deck-foot"><p class="state">${detail}</p><div class="deck-actions">${student}${action}</div></div></li>`;
}

export const MAX_PDF_MB = 50;

export type UploadForm = { title?: string; course?: string; error: string };

export function homePage(decks: (Deck & DeckProgress)[], canUpload: boolean, form?: UploadForm) {
  const list = decks.length
    ? `<ul class="decks">${decks.map(deckCard).join("")}</ul>`
    : `<p class="empty">No decks yet. Load the sample deck to walk through the whole flow, or upload your own PDF.</p>`;

  return page(
    "Samata",
    `${bar('<a href="/materi">Student catalogue</a>')}<main id="main">
<h1>Course materials</h1>
<p class="lead">Samata turns lecture slides into accessible course material. Nothing reaches students until you have checked it against the slide.</p>
<section class="how" aria-labelledby="how-h"><h2 id="how-h">How a deck reaches students</h2>${flow(-1, false)}</section>
<div class="home">
<section aria-labelledby="decks-h"><h2 id="decks-h">Your decks</h2>${list}</section>
<section class="add" aria-labelledby="add-h"><h2 id="add-h">Add a deck</h2>
<p class="note">See the whole flow with a six-slide statistics deck${canUpload ? "." : " that has two planted errors for the checks to catch."}</p>
<form method="post" action="/decks/sample"><button class="primary">Load the sample deck (Statistika Dasar)</button></form>
<h3>Upload your own PDF</h3>
${
  canUpload
    ? ""
    : `<p class="banner" role="note">No model key is set (NETRA_API_KEY or GEMINI_API_KEY), so only the sample deck can be converted.</p>`
}
${form ? `<p class="field-error" id="upload-err" role="alert">${esc(form.error)}</p>` : ""}
<form method="post" action="/decks" enctype="multipart/form-data"${form ? ` aria-describedby="upload-err"` : ""}>
<label>Title <input name="title" required maxlength="200" value="${esc(form?.title ?? "")}"></label>
<label>Course <input name="course" required maxlength="120" value="${esc(form?.course ?? "")}"></label>
<label>PDF file <input type="file" name="pdf" accept="application/pdf,.pdf" required aria-describedby="pdf-hint"></label>
<p class="hint" id="pdf-hint">A PDF export of the slides, up to ${MAX_PDF_MB} MB.</p>
<button>Upload and convert</button></form></section>
</div></main>`,
  );
}
