# Samata

**Education, Equal for Everyone.** Students with disabilities read verified course material on their own.

Samata turns a lecture slide deck into one accessible document that a lecturer verifies before any student sees it. Students then read it in the profile they need: screen reader or simplified.

**Demo video:** [Instagram reel](https://www.instagram.com/reel/DgX3G9Jyr7K/)

**Live demo:** [samata.sayyidrafee.com](https://samata.sayyidrafee.com) (lecturer login `samata` / `samata`; student view at [/materi](https://samata.sayyidrafee.com/materi))

STACK 2026, Case 1: Smarter Campus and Learning. Team Antek Antek Vitek.

## The problem

The number of students with disabilities in Indonesian higher education grew 45.9% from 2019 to 2024, yet only about half of the 157 institutions surveyed have a Disability Service Unit ([British Council, 2026, "Disability inclusion in Indonesia's higher education system"](https://www.britishcouncil.org/research-insight/higher-education-disability-inclusion-indonesia)). Lecture slides put their numbers in tables and charts, often as images a screen reader cannot read. An AI conversion can make them readable, but if it misreads one table cell, a blind student gets a wrong number and has no way to notice.

## How it works

Samata holds every converted item until the lecturer accepts it. Students receive only accepted items.

1. **Upload.** The lecturer uploads a slide deck as a PDF. poppler renders each page and reads its text layer.
2. **Convert once.** A model turns every slide into structured elements (heading, paragraph, list, table, figure) with the slide region each came from. Images get descriptions written to the NCAM/DIAGRAM Center image-description guidelines, and charts get their data as a table.
3. **Check.** A second, independent extraction reads tables and charts again. Samata flags any number that is not on the slide, any number on the slide that went missing, and any table cell where the two extractions disagree.
4. **Verify.** The lecturer sees student-reported and flagged items first, each beside a crop of the original slide region, with the disputed cell highlighted. The lecturer accepts, edits or rejects each item, and can accept all items that passed every check in one action.
5. **Release.** Students read only accepted items, as heading-structured HTML for screen readers or as a simplified one-idea-per-line layout. They can report a problem anonymously, which sends the item back to the lecturer's queue.

Lecturer approval of AI alt text already exists (Anthology Ally does it per image). Samata converts the whole deck at once, shows the source region beside every item, and runs mechanical checks before the lecturer looks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/proposal/user-system-flow-dark.png">
  <img src="docs/proposal/user-system-flow.png" alt="User and system flow. The lecturer uploads a PDF; a background job renders pages with poppler, runs a primary extraction (DeepSeek V4.1 Flash) and a second extraction (Gemini, or a second prompt), then mechanical checks. Flagged items go to lecturer review, then to the release gate, which holds items until verified. Released items reach students in screen reader or simplified view and as an offline export. Student reports reopen items in lecturer review and feed an aggregate barrier dashboard. Moodle LTI 1.3 launch and PDF/UA-1 export are drawn dashed as planned, not built.">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/proposal/system-architecture-dark.png">
  <img src="docs/proposal/system-architecture.png" alt="System architecture. One Docker image holds a Bun workspace: apps/web, a React 19 single-page app built with Vite, TanStack Router, Tailwind CSS v4 and shadcn/ui; and apps/api, a Hono JSON API with Zod, the AI SDK, poppler, mechanical checks, the review queue, the release gate, offline export and the barrier dashboard. The API calls DeepSeek V4.1 Flash on NetraRuntime and optionally Gemini, stores data in PostgreSQL 19 (PGlite in local development) and files in Cloudflare R2 or on disk. Quality and delivery: axe-core end-to-end tests, GitHub Actions, a GHCR image and a Dokploy redeploy. Planned, not built: PDF/UA-1 export, keyboard-navigable charts, LMS launch via LTI 1.3, captions and OCR.">
</picture>

## Screenshots

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/review-flagged-cell.webp" alt="Lecturer review page. Samata's draft of a student-count table sits beside the slide. The cell reading 381 is outlined in red under the flag 'The slide shows 301, but the draft says 381', with Accept as is, Edit and Reject buttons below.">
      <br><b>Lecturer review.</b> The check caught a misread cell. The slide says 301 and the draft says 381.
      <br><sub>Demo mode, sample deck with hand-written stand-in AI output.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/student-screen-reader.webp" alt="Student reading page in Indonesian with the screen-reader profile selected, for the deck 'Penyajian Data: Tabel dan Grafik'. A line in green states that everything shown has been checked by the lecturer, a notice marks the deck as demo material, and buttons offer Markdown download and print to PDF.">
      <br><b>Student view, screen-reader profile.</b> Only items the lecturer accepted appear.
      <br><sub>Demo mode, sample deck with hand-written stand-in AI output.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/student-anonymous-report.webp" alt="Anonymous report form below a bar chart of average midterm scores for classes A to D. The barrier type 'image or chart description unclear' is selected and the note says the chart description does not name the unit of the values.">
      <br><b>Anonymous student report.</b> A student flags an unclear chart description, and the item goes back to the lecturer's queue.
      <br><sub>Demo mode, sample deck with hand-written stand-in AI output.</sub>
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/barrier-overview.webp" alt="Lecturer barrier overview listing two open student reports, 'Hard to read structure or layout' and 'Unclear image or chart description', each with the deck, slide, reading profile and a Review link. No student names or diagnoses are shown.">
      <br><b>Barrier overview.</b> Aggregate reports and reading-profile use, with no student identities or diagnoses.
      <br><sub>Demo mode, sample deck with hand-written stand-in AI output.</sub>
    </td>
  </tr>
</table>

## Tech stack

| Part | What it uses |
| --- | --- |
| `apps/web` | React, Vite, TanStack Router, Tailwind v4, shadcn/ui components restyled to the design system, Lucide icons |
| `apps/api` | Bun, Hono JSON API, Zod, Vercel AI SDK, poppler |
| Data | Postgres (PGlite in-process for local runs), files on disk or in an S3-compatible bucket such as Cloudflare R2 |
| Models | DeepSeek V4.1 Flash on NetraRuntime by default, Gemini optional |
| Quality | oxlint, oxfmt, unit tests with seeded randomized cases, Playwright with axe-core end to end |

<details>
<summary>Code map</summary>

The repo is a Bun workspace with two apps:

- `apps/api`: the Hono server. It serves JSON under `/api`, the slide crops, and the built web app. The release gate runs here (`modules/student/gate.ts`): the student API only ever sends accepted items. Its `AppType` export gives the web app typed calls through the Hono RPC client.
- `apps/web`: every page, in React with Vite. The design system is documented in `docs/DESIGN.md`.

Code map of `apps/api` (modular monolith, one folder per stage of the flow):

```text
src/
  app.ts                  composes the modules behind the lecturer login
  server.ts               process entry: env, database, storage, Bun.serve
  shared/domain.ts        element, deck and review types and their Zod schemas
  platform/               db (Postgres or PGlite), storage (disk or S3)
  modules/
    conversion/           llm providers, extractors and prompts, checks, the background pipeline
    decks/                upload and deck list API, deck and element repository
    review/               lecturer review API, review repository, edit validation
    student/              student API and the release gate
```

Tests sit next to the code they cover (`*.test.ts`); `apps/api/scripts/e2e.ts` drives the whole app.

</details>

## Done and not yet

**Done:** upload, conversion, mechanical checks, and the review and release gate.

**Not yet:**

- A real model key in the demo. The demo uses hand-written stand-in AI output.
- LMS integration (Moodle LTI 1.3).
- Real-world accuracy evaluation.
- Testing with screen-reader users.

<details>
<summary>All known limitations</summary>

- **Demo mode is simulated.** Without an API key, the sample deck's AI draft comes from `apps/api/fixtures/statistika/`, hand-written to stand in for model output, with one misread table cell (301 as 381) and one value added that is not on the slide. It is not real model output, and the UI says so. The checks, review flow and release gate run for real on it.
- **Netra has been tried, Gemini has not.** The model replies with JSON in plain text, which Zod checks; an unusable reply is retried once, then the deck is marked failed. A forced tool call was tried first and failed on DeepSeek: it only ever produced headings and paragraphs, and looped until its output was cut off. Bounding boxes from DeepSeek look plausible on the sample deck but have not been measured against real decks.
- **With only Netra, the check pass is the same model** with a narrower prompt, so it catches fewer misreads than a second model family would. Set a second provider's key for a truly independent check.
- Number checks need a PDF text layer. Slides without one are flagged as unchecked, so they never land in "passed every check".
- Numbers are compared by digits, so 3,5 and 35 count as the same value.
- No LMS integration yet. Upload is a standalone page; Moodle is planned.
- No accounts or roles yet. The lecturer pages sit behind one shared demo login (`samata` / `samata`), so anyone with it can accept or reject items. The release gate holds against the student pages and API. Roles come with LMS integration.
- Lecturer edits are trusted and not re-checked.
- Conversion runs in the background inside the app process. A restart mid-conversion marks that deck failed, so it must be uploaded again, and the app assumes a single instance.

</details>

## Run it

Needs [Bun](https://bun.sh) 1.4 or later and poppler (`brew install poppler`, or `apt install poppler-utils`).

```sh
bun install          # also installs the git hooks
bun run build        # builds the web app (apps/web) that the server serves
bun start            # http://localhost:3000
```

Open the page, log in as `samata` / `samata` (the shared demo login), and press **Load the sample deck**. With no model key the app runs in demo mode: the AI draft is the hand-written stand-in described above, and the UI labels it.

To convert your own PDFs, copy `.env.example` to `.env` and set a key:

- `NETRA_API_KEY`: DeepSeek V4.1 Flash on NetraRuntime (the prototype default).
- `GEMINI_API_KEY`: Gemini.
- `LLM_MODEL` / `LLM_CHECK_MODEL`: pick models explicitly as `<provider>:<model>`, e.g. `netra:deepseek/deepseek-v4.1-flash`.

By default the first provider with a key converts, and the check pass uses a different provider when a second key is set. With Netra alone both passes use the same model.

For frontend work, `bun run dev` runs the api on :3000 and Vite on :5173 (open http://localhost:5173; API and image calls are proxied to the api).

<details>
<summary>Storage, tests and deployment</summary>

Source PDFs, page renders and crops go to disk under `DATA_DIR/blobs` (default `data/`, relative to where the server starts: `apps/api/data` with the root scripts), or to any S3-compatible bucket when `S3_BUCKET` is set: Cloudflare R2, Google Cloud Storage interop, MinIO. The bucket stays private; the app serves every image through the release gate. The database is the Postgres server in `DATABASE_URL` when set (production), otherwise PGlite (Postgres in-process) under `DATA_DIR/pg`, so local runs need no database server.

```sh
bun run check        # format, lint (oxlint + anti-slop), typecheck, unit tests incl. seeded randomized ones (pre-commit hook)
bun run e2e          # end-to-end run with axe-core on PGlite (pre-push hook)
E2E_DATABASE_URL=postgres://... bun run e2e   # the same run on a real, empty Postgres database
bun run verify:llm   # live: the sample deck through the configured models (spends quota, never in hooks or CI)
```

The end-to-end script uploads the sample PDF through the upload form, checks that the two planted errors are flagged, that students see nothing (text or slide images) before review, that the lecturer's fixes are what students receive, and that both student profiles and the review page (with items still pending and after review) have zero axe-core violations, plus dark-mode contrast. It never calls a model, whatever keys are set. Automated checks cover only part of accessibility; screen-reader testing with real users is still to do. It needs a Chromium for Playwright (`bunx playwright install chromium-headless-shell`).

CI (`.github/workflows/ci.yml`) runs `bun run check`, then on `main` pushes the image to `ghcr.io/<owner>/<repo>` (`:main` and `:sha-<commit>`) and calls `DEPLOY_WEBHOOK_URL` if that secret exists (e.g. a Dokploy redeploy). In production set `DATABASE_URL` (Postgres 19) and the `S3_*` variables (R2); the container then keeps no state and needs no volume.

</details>

## Team

Antek Antek Vitek, STACK 2026 Case 1: Smarter Campus and Learning.

Members:

- Daffa Aditya Putra Ellyas, Team Leader
- Dara R. Aresti, Product Manager
- M. Sayyid Rafee' Djamil, AI Engineer
- M. Hafizh Hanifuddin, Software Engineer

## Third-party resources and AI assistance

Libraries: Bun, Hono, PGlite, Zod, Vercel AI SDK, poppler, Playwright, axe-core, oxlint and oxfmt with vendored anti-slop rules (MIT, `tools/oxlint/anti-slop`). Description rules adapted from the NCAM/DIAGRAM Center image description guidelines.

AI assistance: Claude (Anthropic) helped research prior work and wrote most of this prototype's code under the team's direction. DeepSeek (via NetraRuntime) or Gemini models do the slide conversion at runtime.

## Further reading (optional)

Everything a judge needs is above. These files have the detail:

- [`PRODUCT.md`](PRODUCT.md): users, positioning, principles and the evidence on hand.
- [`docs/technical-design.md`](docs/technical-design.md): architecture, data model, measured verification and the validation plan.
- [`docs/API.md`](docs/API.md): every HTTP endpoint, including the release gate.
- [`docs/DESIGN.md`](docs/DESIGN.md): the design system.
