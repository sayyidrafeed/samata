# Samata technical design notes (for the semifinal proposal)

Draft material for the proposal's Proposed Solution, Technical Design, Development Plan and Validation sections. Numbers marked "measured" come from `bun run check` and `bun run e2e` (on PGlite and on Postgres 19) on the sample deck. Everything else is a plan.

## Positioning against existing tools

Anthology Ally already generates AI alt text for images, including STEM diagrams and images inside PDFs, and each suggestion needs the instructor's approval (Ally 2.15, July 2025, opt-in; [release notes](https://help.anthology.com/ally-lms/en/administrators/whats-new/2025-release-notes.html), [feature page](https://help.anthology.com/ally-lms/en/administrators/ai-alt-text-assistant.html)). So lecturer approval alone is not new.

What Samata adds:

1. **The whole deck, once.** Ally suggests alt text per image. Samata converts every element of a deck (titles, text, tables, charts, diagrams) into one structured document that the lecturer verifies once and that renders into every student profile.
2. **Evidence beside every claim.** Each converted element sits next to a readable crop of the slide region it came from, with an inline full-slide inspector that highlights the bounding box in context.
3. **Mechanical checks before human review.** Numbers not on the slide, numbers dropped from the slide, row mismatches, unverifiable image tables, and table cells where two independent extractions disagree are flagged and highlighted. Research on overreliance on AI suggests explanations reduce rubber-stamping only when they make checking cheaper (Vasconcelos et al. 2023, [arXiv:2212.06823](https://arxiv.org/abs/2212.06823); read the paper before citing it); this design makes the check a glance.
4. **Nothing unverified reaches students (confirmed rule).** Students receive only accepted elements. This replaces the preliminary abstract's earlier wording, where students got an AI version at once.
5. **Closed student-to-lecturer feedback loop and aggregate barrier overview.** Students can anonymously report issues on any released element (reopening it at the top of the lecturer's queue without blanking the page for other students), and lecturers see an aggregate barrier overview (slide check barriers, anonymous reading-profile demand, open/resolved reports) without student identities or diagnoses.

## System architecture & flow

Bun workspace monorepo with two apps:
- `apps/api`: Hono JSON API + background PDF conversion (`poppler`) + typed RPC (`AppType`) + Postgres / PGlite + local disk or S3/R2 blob storage + release gate (`modules/student/gate.ts`).
- `apps/web`: React + Vite + TanStack Router + Tailwind v4 ("Continuous Form" design system in `docs/DESIGN.md`, Atkinson Hyperlegible Next/Mono, WCAG 2.2 AA in light and dark mode).

Flow: PDF upload → page render and text layer (poppler) → primary extraction (DeepSeek V4.1 Flash on NetraRuntime for the prototype, Gemini optional; JSON reply checked by Zod, bounding boxes) and a second extraction (a different provider when two are configured, otherwise the same model with a narrower prompt) → mechanical checks → review queue (student reports and flagged items first, source crop + full-slide inspector beside output, structured grid editor for tables/charts) → accept / edit / reject, versioned → release gate → student view (screen reader or simplified) → anonymous error report loop & aggregate barrier overview.

## Data model

- `decks`: title, course, page count, conversion mode, model, processing state.
- `elements`: page, reading order, bounding box, status (`draft`, `accepted`, `rejected`).
- `element_versions`: append-only content and check results per version, authored by `ai` or `lecturer`.
- `review_events`: every accept, edit and reject, with seconds spent on the item.
- `student_reports`: anonymous issue reports linked to an accepted element (`profile`, `reason`, `note`, `status`: `open` | `resolved`).
- `profile_views`: anonymous aggregate counter of reading-profile opens per deck (no user ID or diagnosis).

The canonical element is a typed union (heading, paragraph, list, table, figure). One Zod schema defines it and validates the model's JSON reply before anything is stored, so the model contract and the database contract cannot drift apart. (A forced tool call with this schema made DeepSeek emit only headings and paragraphs, so the model replies in plain JSON text instead.)

## Verification evidence (measured)

- **Checks.** 200 generated slides with seeded errors: every changed number flagged as invented and located at the right table cell, every dropped number reported, and zero flags on faithful conversions. When a check is disabled on purpose, the tests fail.
- **Release gate.** 300 random mixes of accepted, draft and rejected elements in both profiles: students saw every accepted element and none of the others. Unreleased items cannot be fetched as images or reported by students.
- **Sample deck.** Both planted problems were flagged: 301 misread as 381 (cell highlighted), and an overall average added to the chart description that is not on the slide. The four clean slides raised no flags.
- **End-to-end flow.** Verified over HTTP and Chromium (`bun run e2e`): upload, background conversion, planted error detection, cell-grid edit validation, full-slide inspector, anonymous student error reporting reopening lecturer review, aggregate barrier dashboard metrics, and release gate enforcement.
- **Accessibility.** Home, barrier overview (`/dashboard`), student catalogue (`/materi`), both student profiles, and review pages (draft and verified): 0 axe-core violations (WCAG 2.2 AA rules plus best practice), and dark-mode contrast passes. Automated checks cover only part of accessibility, so this does not replace testing with screen-reader users.

## Validation plan (not yet run)

- **Lecturers (2–3).** Median seconds per element to verify, recorded by the app, plus how many planted errors they catch with and without the source crop and flags.
- **Students (the 1–2 survey volunteers first, then 5–10 through a disability services unit).** Task completion with NVDA or TalkBack, such as "find the number of female Sistem Informasi students", timed against the original PDF.
- **Conversion accuracy.** Run `bun run eval` against the 61 gold-labelled pages of real statistics decks (`apps/api/evals/gold/`) using a team API key and record confidence intervals for IoU, kind accuracy, number precision/recall, cell accuracy, and error-catch rate.

## Risks

- Live conversion evals on the 61 gold pages have not been recorded yet; the default demo mode uses a hand-written stand-in for model output.
- Netra has been tried on live conversion, while Gemini has not yet been tested end-to-end.
- DeepSeek's bounding boxes are unproven at scale; crops and full-slide overlays depend on them.
- With one provider the second extraction is the same model, which weakens the independence the table check relies on.
- Number checks need a PDF text layer. Scanned slides and pasted image tables are flagged as unchecked/unverifiable, so the lecturer reviews them item by item.
- The prototype has a single shared Basic Auth login for lecturers (`samata`/`samata`) rather than per-user accounts. Roles arrive with LMS integration.
- Lecturer edits are trusted and not re-checked. A wrong number that also appears elsewhere on the same slide passes the number check.
- Two models can agree on the same wrong value, which leaves the lecturer's eye as the last line. The source crop and full-slide inspector are there for that reason.
- Needs-profile data is sensitive. Students choose profiles without accounts; the barrier overview stores anonymous aggregate counts only, never diagnoses.

## Final Day tasks (proposed)

1. Moodle integration through LTI 1.3 (replacing the standalone upload page and shared demo login with LMS roles).
2. Keyboard-navigable charts (Olli-style tree: summary, axes, data points) generated from the verified chart data.
3. Video captions and OCR support for scanned slides without a PDF text layer.
