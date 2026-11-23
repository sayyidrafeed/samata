import { bar, esc, page } from "../../platform/html.ts";
import type { Deck, DeckState } from "../../shared/domain.ts";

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
    `${bar('<span class="stats">Lecturer workspace</span><a href="/materi">Student catalogue</a>')}<main id="main">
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
