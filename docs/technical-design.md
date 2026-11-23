# Samata technical design notes (for the semifinal proposal)

Draft material for the proposal's Proposed Solution, Technical Design, Development Plan and Validation sections. Numbers marked "measured" come from `bun run check` and `bun run e2e` (on PGlite and on Postgres 19) on the sample deck. Everything else is a plan.

## Positioning against existing tools

Anthology Ally already generates AI alt text for images, including STEM diagrams and images inside PDFs, and each suggestion needs the instructor's approval (Ally 2.15, July 2025, opt-in; [release notes](https://help.anthology.com/ally-lms/en/administrators/whats-new/2025-release-notes.html), [feature page](https://help.anthology.com/ally-lms/en/administrators/ai-alt-text-assistant.html)). So lecturer approval alone is not new.

What Samata adds:

1. **The whole deck, once.** Ally suggests alt text per image. Samata converts every element of a deck (titles, text, tables, charts, diagrams) into one structured document that the lecturer verifies once and that renders into every student profile.
2. **Evidence beside every claim.** Each converted element sits next to a crop of the slide region it came from.
3. **Mechanical checks before human review.** Numbers not on the slide, numbers dropped from the slide, and table cells where two independent extractions disagree are flagged and highlighted. Research on overreliance on AI suggests explanations reduce rubber-stamping only when they make checking cheaper (Vasconcelos et al. 2023, [arXiv:2212.06823](https://arxiv.org/abs/2212.06823); read the paper before citing it); this design makes the check a glance.
4. **Nothing unverified reaches students (proposed rule, team to confirm).** Students receive only accepted elements. This would replace the abstract's earlier wording, where students got an AI version at once.

## System flow

PDF upload → page render and text layer (poppler) → primary extraction (DeepSeek V4.1 Flash on NetraRuntime for the prototype, Gemini later; JSON reply checked by Zod, bounding boxes) and a second extraction (a different provider when two are configured, otherwise the same model with a narrower prompt) → checks → review queue (flagged first, source crop beside output) → accept / edit / reject, versioned → release gate → student view (screen reader or simplified).

## Data model

- `decks`: title, course, page count, conversion mode and model.
- `elements`: page, reading order, bounding box, status (`draft`, `accepted`, `rejected`).
- `element_versions`: append-only content and check results per version, authored by `ai` or `lecturer`.
- `review_events`: every accept, edit and reject, with seconds spent on the item.

The canonical element is a typed union (heading, paragraph, list, table, figure). One Zod schema defines it and validates the model's JSON reply before anything is stored, so the model contract and the database contract cannot drift apart. (A forced tool call with this schema made DeepSeek emit only headings and paragraphs, so the model replies in plain JSON text instead.)

## Verification evidence (measured)

- **Checks.** 200 generated slides with seeded errors: every changed number flagged as invented and located at the right table cell, every dropped number reported, and zero flags on faithful conversions. When a check is disabled on purpose, the tests fail.
- **Release gate.** 300 random mixes of accepted, draft and rejected elements in both profiles: students saw every accepted element and none of the others.
- **Sample deck.** Both planted problems were flagged: 301 misread as 381 (cell highlighted), and an overall average added to the chart description that is not on the slide. The four clean slides raised no flags.
- **Accessibility.** Both student profiles and the review page: 0 axe-core violations (WCAG 2.2 AA rules plus best practice), and dark-mode contrast passes. Automated checks cover only part of accessibility, so this does not replace testing with screen-reader users.

## Validation plan (not yet run)

- **Lecturers (2–3).** Median seconds per element to verify, recorded by the app, plus how many planted errors they catch with and without the source crop and flags.
- **Students (the 1–2 survey volunteers first, then 5–10 through a disability services unit).** Task completion with NVDA or TalkBack, such as "find the number of female Sistem Informasi students", timed against the original PDF.
- **Conversion accuracy.** On 3–5 real decks from the chosen course, the share of elements accepted without edits, and the cell-level match of tables against a hand-checked copy.

## Risks

- No live model conversion has run yet (Netra or Gemini). The demo uses a hand-written stand-in for model output.
- DeepSeek's bounding boxes are unproven; crops and cell highlights depend on them.
- With one provider the second extraction is the same model, which weakens the independence the table check relies on.
- Number checks need a PDF text layer. Scanned slides are flagged as unchecked, so the lecturer reviews them item by item.
- The prototype has no accounts, so lecturer pages are open to anyone with the URL. The hold-until-verified rule holds for student pages only until roles arrive with LMS integration.
- Lecturer edits are trusted and not re-checked. A wrong number that also appears elsewhere on the same slide passes the number check.
- Two models can agree on the same wrong value, which leaves the lecturer's eye as the last line. The source crop is there for that reason.
- Needs-profile data is sensitive. Students opt in; lecturers see aggregate data only.

## Final Day tasks (proposed)

1. Moodle integration through LTI 1.3, so a verified deck appears inside the course page.
2. A student error-report loop that sends a flagged element back to the lecturer's queue.
3. Keyboard-navigable charts (Olli-style tree: summary, axes, data points) generated from the verified chart data.
