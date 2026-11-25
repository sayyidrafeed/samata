# Samata

Samata turns a lecture slide deck into one accessible document that a lecturer verifies before any student sees it. Each AI-converted element sits beside the slide region it came from, and mechanical checks flag numbers and table cells that do not match the source. Students then read the verified document in the profile they need: screen reader or simplified.

STACK 2026, Case 1: Smarter Campus and Learning. Team Antek Antek Vitek.

## Run it

Needs [Bun](https://bun.sh) 1.4 or later and poppler (`brew install poppler`, or `apt install poppler-utils`).

```sh
bun install          # also installs the git hooks
bun run build        # builds the web app (apps/web) that the server serves
bun start            # http://localhost:3000
```

For frontend work, `bun run dev` runs the api on :3000 and Vite on :5173 (open http://localhost:5173; API and image calls are proxied to the api).

Open the page and press **Load the sample deck**. With no model key the app runs in demo mode (see Limitations). To convert your own PDFs, copy `.env.example` to `.env` and set a key:

- `NETRA_API_KEY`: DeepSeek V4.1 Flash on NetraRuntime (the prototype default).
- `GEMINI_API_KEY`: Gemini.
- `LLM_MODEL` / `LLM_CHECK_MODEL`: pick models explicitly as `<provider>:<model>`, e.g. `netra:deepseek/deepseek-v4.1-flash`.

By default the first provider with a key converts, and the check pass uses a different provider when a second key is set. With Netra alone both passes use the same model (see Limitations).

Source PDFs, page renders and crops go to disk under `DATA_DIR/blobs` (default `data/`, relative to where the server starts: `apps/api/data` with the root scripts), or to any S3-compatible bucket when `S3_BUCKET` is set: Cloudflare R2, Google Cloud Storage interop, MinIO. The bucket stays private; the app serves every image through the release gate. The database is the Postgres server in `DATABASE_URL` when set (production), otherwise PGlite (Postgres in-process) under `DATA_DIR/pg`, so local runs need no database server.

## Verify it

```sh
bun run check        # format, lint (oxlint + anti-slop), typecheck, unit tests incl. seeded randomized ones (pre-commit hook)
bun run e2e          # end-to-end run with axe-core on PGlite (pre-push hook)
E2E_DATABASE_URL=postgres://... bun run e2e   # the same run on a real, empty Postgres database
bun run verify:llm   # live: the sample deck through the configured models (spends quota, never in hooks or CI)
```

The end-to-end script uploads the sample PDF through the upload form, checks that the two planted errors are flagged, that students see nothing (text or slide images) before review, that the lecturer's fixes are what students receive, and that both student profiles and the review page (with items still pending and after review) have zero axe-core violations, plus dark-mode contrast. It never calls a model, whatever keys are set. Automated checks cover only part of accessibility; screen-reader testing with real users is still to do. It needs a Chromium for Playwright (`bunx playwright install chromium-headless-shell`).

## Deploy

CI (`.github/workflows/ci.yml`) runs `bun run check`, then on `main` pushes the image to `ghcr.io/<owner>/<repo>` (`:main` and `:sha-<commit>`) and calls `DEPLOY_WEBHOOK_URL` if that secret exists (e.g. a Dokploy redeploy). In production set `DATABASE_URL` (Postgres 19) and the `S3_*` variables (R2); the container then keeps no state and needs no volume.

## How it works

1. **Ingest.** poppler renders each page to PNG and reads its PDF text layer.
2. **Convert once.** The model reads the page image plus text layer and returns a canonical list of elements (heading, paragraph, list, table, figure) with bounding boxes, following the NCAM/DIAGRAM Center rules for describing images: decide if decorative, a short description, a long description, the data behind any chart, and unreadable values listed instead of guessed.
3. **Check.** A second, independent extraction (a different model when two providers are configured) reads the tables and charts again. Samata flags any number in the output that is not on the slide, any number on the slide that no element mentions, and any table cell where the two extractions disagree.
4. **Verify.** The lecturer sees student-reported and flagged items first, each beside a readable crop of the original slide region (with an inline full-slide inspector) and disputed cells highlighted. Accept, edit, or reject per item. Items that passed every check can be accepted in one action. Every decision is versioned and timed.
5. **Release & feedback.** Students receive only accepted items, rendered as heading-structured HTML for screen readers or as a simplified one-idea-per-line layout. Students can anonymously report issues on any released item back to the lecturer's queue, and lecturers see an aggregate barrier overview (`/dashboard`) without student identities or diagnoses.

The repo is a Bun workspace with two apps:

- `apps/api`: the Hono server. It serves JSON under `/api`, the slide crops, and the built web app. The release gate runs here (`modules/student/gate.ts`): the student API only ever sends accepted items. Its `AppType` export gives the web app typed calls through the Hono RPC client.
- `apps/web`: every page, in React with Vite, TanStack Router, Tailwind v4, shadcn/ui components restyled to the design system, and Lucide icons. The design system is documented in `docs/DESIGN.md`.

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

## Limitations

- **Demo mode is simulated.** Without an API key, the sample deck's AI draft comes from `apps/api/fixtures/statistika/`, hand-written to stand in for model output, with one misread table cell (301 as 381) and one value added that is not on the slide. It is not real model output, and the UI says so. The checks, review flow and release gate run for real on it.
- **Netra has been tried, Gemini has not.** The model replies with JSON in plain text, which Zod checks; an unusable reply is retried once, then the deck is marked failed. A forced tool call was tried first and failed on DeepSeek: it only ever produced headings and paragraphs, and looped until its output was cut off. Bounding boxes from DeepSeek look plausible on the sample deck but have not been measured against real decks.
- **With only Netra, the check pass is the same model** with a narrower prompt, so it catches fewer misreads than a second model family would. Set a second provider's key for a truly independent check.
- Number checks need a PDF text layer. Slides without one are flagged as unchecked, so they never land in "passed every check".
- Numbers are compared by digits, so 3,5 and 35 count as the same value.
- No LMS integration yet. Upload is a standalone page; Moodle is planned.
- No accounts or roles yet. The lecturer pages sit behind one shared demo login (`samata` / `samata`), so anyone with it can accept or reject items. The release gate holds against the student pages and API. Roles come with LMS integration.
- Lecturer edits are trusted and not re-checked.
- Conversion runs in the background inside the app process. A restart mid-conversion marks that deck failed, so it must be uploaded again, and the app assumes a single instance.

## Third-party resources and AI assistance

Libraries: Bun, Hono, PGlite, Zod, Vercel AI SDK, poppler, Playwright, axe-core, oxlint and oxfmt with vendored anti-slop rules (MIT, `tools/oxlint/anti-slop`). Description rules adapted from the NCAM/DIAGRAM Center image description guidelines.

AI assistance: Claude (Anthropic) helped research prior work and wrote most of this prototype's code under the team's direction. DeepSeek (via NetraRuntime) or Gemini models do the slide conversion at runtime.
