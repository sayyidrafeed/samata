# Samata API reference

This reference covers the HTTP API served by `apps/api`, a Hono app running on Bun. It is derived from the source and checked against:

- `apps/api/src/app.ts`: auth layer, health, web pages, 404 and 500 handling
- `apps/api/src/modules/decks/routes.ts`: deck upload and lifecycle
- `apps/api/src/modules/review/routes.ts`: lecturer review, images, dashboard
- `apps/api/src/modules/student/routes.ts`: student catalogue, reading, reports, export, gated crops
- `apps/api/src/shared/domain.ts`: shared Zod schemas and types

Everything below describes the **prototype as built**. Where something is planned rather than built, it is marked **Planned**.

The web app (`apps/web`) calls this API through Hono's typed RPC client (`AppType`, exported from `app.ts`). Any other HTTP client works the same way.

## Contents

1. [Conventions](#conventions)
2. [Authentication](#authentication)
3. [Shared types](#shared-types)
4. [Endpoints at a glance](#endpoints-at-a-glance)
5. [Decks (lecturer)](#decks-lecturer)
6. [Review (lecturer)](#review-lecturer)
7. [Student (public)](#student-public)
8. [Health and web pages](#health-and-web-pages)
9. [Errors](#errors)
10. [The release gate](#the-release-gate)

---

## Conventions

- Base URL: the server origin (`http://localhost:3000` by default; the `PORT` env var changes it). There is no version prefix.
- JSON bodies use `Content-Type: application/json`. Deck upload uses `multipart/form-data`.
- IDs:
  - **Deck ID**: 8 characters, the first 8 of a random UUID (for example `3f9a1c07`). Routes match it as `\w+`.
  - **Element ID**: `<deckId>-<page>-<ord>` (for example `3f9a1c07-2-0`). Routes match it as `[\w-]+`.
- Timestamps are ISO 8601 strings.
- `shownAt` in review requests is a client epoch time in **milliseconds** (`Date.now()`).

## Authentication

There are two zones. The middleware in `app.ts` decides which zone a request is in:

```ts
c.req.path === "/healthz" || STUDENT_PATH.test(c.req.path) ? next() : lecturerLogin(c, next)
```

### Lecturer zone: shared HTTP Basic Auth (built)

Every path **not** listed under the public zone below needs HTTP Basic Auth with the single shared demo login:

```
Authorization: Basic c2FtYXRhOnNhbWF0YQ==     # samata:samata
```

There are no per-user accounts or roles yet. The same login also guards the model quota spent by uploads. A missing or wrong login gets `401 Unauthorized` with a `WWW-Authenticate: Basic` challenge, from Hono's `basicAuth` middleware.

### Public zone: student routes (built)

A path is public when it is `/healthz` or matches `STUDENT_PATH` (`modules/student/routes.ts`):

```ts
/^\/(materi|decks\/\w+\/(student|crop\/[\w-]+\.png)|api\/(materi|student\/decks\/\w+(?:\/(?:export|elements\/[\w-]+\/report))?)|assets\/[\w.-]+|favicon\.svg)$/
```

That covers:

| Public path | Purpose |
| --- | --- |
| `/healthz` | Health check |
| `/materi`, `/decks/:id/student` | Student web pages |
| `/assets/*`, `/favicon.svg` | Built web app assets |
| `/api/materi` | Released-deck catalogue |
| `/api/student/decks/:id` | Released slides for one deck |
| `/api/student/decks/:id/export` | Offline download |
| `/api/student/decks/:id/elements/:elementId/report` | Anonymous error report |
| `/decks/:id/crop/:elementId.png` | Source crop of a **released** element |

Students never log in and never send an identity. The server stores reading-profile views and reports anonymously.

### Planned: LTI 1.3

**Planned, not built.** LMS integration through LTI 1.3, starting with Moodle, will replace the shared Basic Auth login and the standalone upload page. It will provide launch, authentication, lecturer and student roles, and course context. No LTI endpoints exist in the prototype.

---

## Shared types

All types come from `apps/api/src/shared/domain.ts` unless noted.

### Content (the canonical element)

One Zod discriminated union, `Content`, validates both the model's JSON reply and every lecturer edit:

```ts
type DataTable = { header: string[]; rows: string[][] };

type Content =
  | { kind: "heading";   text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list";      ordered: boolean; items: string[] }
  | { kind: "table";     caption: string; table: DataTable }
  | { kind: "figure";
      figureType: "chart" | "diagram" | "photo" | "decorative";
      alt: string;
      longDescription: string;
      data: DataTable | null;     // chart data, when the figure has any
      unreadable: string[] };     // values the model could not read
```

### BBox

`[ymin, xmin, ymax, xmax]`. Each value is 0 to 1000, relative to the page (Gemini spatial convention).

### Check

The output of one deterministic check (`modules/conversion/checks.ts`):

```ts
type Check = {
  code: CheckCode;
  message: string;
  cells?: [number, number][];   // [row, column] cells to highlight in a table grid
  values?: string[];            // the numbers the check is about, as written
};
```

The 8 `CheckCode` values:

| Code | Raised when |
| --- | --- |
| `invented-number` | A number in the draft is not found on the slide's text layer. |
| `missing-numbers` | Numbers on the slide are not mentioned by any converted element. |
| `unverifiable-numbers` | Most of an element's numbers are missing from the text layer, so the values are probably a pasted image and cannot be checked. |
| `row-mismatch` | Table cells do not match their row on the slide. |
| `table-shape` | The two extractions disagree on table shape, or the second extraction found no matching table. |
| `table-cell` | Individual cells differ between the two extractions. |
| `unreadable-value` | The model reported values it could not read. |
| `no-text-layer` | The slide has no PDF text layer, so numbers could not be checked. |

### Element

```ts
type Element = {
  id: string;           // "<deckId>-<page>-<ord>"
  deckId: string;
  page: number;         // 1-based
  ord: number;          // reading order on the page, 0-based
  bbox: BBox;
  status: "draft" | "accepted" | "rejected";
  version: number;      // latest version number
  author: "ai" | "lecturer";
  content: Content;     // latest version's content
  checks: Check[];      // latest version's checks (lecturer edits store [])
};

type ElementVersion = {
  version: number;
  author: "ai" | "lecturer";
  content: Content;
  checks: Check[];
  createdAt: string;
};
```

### Deck

```ts
type Deck = {
  id: string;
  title: string;
  course: string;
  pageCount: number;
  mode: "llm" | "fixture";   // "fixture" = demo mode on the bundled stand-in output
  model: string;
  state: "processing" | "ready" | "failed";
  error: string | null;
};
```

### Student-facing types

```ts
type Profile = "screen-reader" | "simplified";
type ReportReason = "wrong-number" | "missing-info" | "unclear-description" | "formatting" | "other";

type StudentReport = {
  id: number;
  deckId: string;
  elementId: string;
  profile: Profile;
  reason: ReportReason;
  note: string;
  status: "open" | "resolved";
  createdAt: string;
  resolvedAt: string | null;
};

// modules/student/gate.ts
type StudentSlide = {
  page: number;
  title: string | null;                          // the first released element, when it is a heading
  items: { id: string; content: Content }[];     // released elements only, in reading order
  held: number;                                  // elements on this page still waiting for review (drafts)
};
```

---

## Endpoints at a glance

| Method | Path | Zone | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | public | Liveness probe |
| GET | `/api/decks` | lecturer | List decks with review progress |
| POST | `/api/decks` | lecturer | Upload a PDF deck (multipart) |
| POST | `/api/decks/sample` | lecturer | Convert the bundled sample deck |
| GET | `/api/decks/:id/state` | lecturer | Poll conversion state |
| DELETE | `/api/decks/:id` | lecturer | Delete a deck and its blobs |
| GET | `/api/decks/:id/review` | lecturer | Review queue data for one deck |
| POST | `/api/decks/:id/accept-clean` | lecturer | Accept every unflagged draft |
| GET | `/api/elements/:id/versions` | lecturer | Version history of one element |
| POST | `/api/elements/:id/decide` | lecturer | Accept or reject an element |
| POST | `/api/elements/:id/edit` | lecturer | Save a corrected version (and accept it) |
| GET | `/api/dashboard` | lecturer | Aggregate barrier dashboard |
| GET | `/review/decks/:id/crop/:elementId.png` | lecturer | Source crop of any element |
| GET | `/review/decks/:id/page/:n.png` | lecturer | Full-slide render for the inspector |
| GET | `/api/materi` | public | Catalogue of released decks |
| GET | `/api/student/decks/:id` | public | Released slides of one deck |
| POST | `/api/student/decks/:id/elements/:elementId/report` | public | Anonymous error report |
| GET | `/api/student/decks/:id/export` | public | Offline HTML or Markdown download |
| GET | `/decks/:id/crop/:elementId.png` | public | Source crop of a released element |

---

## Decks (lecturer)

### `GET /api/decks`

Lists every deck, newest first, with review progress.

**200**

```json
{
  "decks": [
    {
      "id": "3f9a1c07",
      "title": "Penyajian Data: Tabel dan Grafik",
      "course": "Statistika Dasar",
      "pageCount": 6,
      "mode": "fixture",
      "model": "hand-written stand-in for model output (no live call)",
      "state": "ready",
      "error": null,
      "total": 24,
      "drafts": 10,
      "flagged": 2,
      "released": 14,
      "openReports": 1
    }
  ],
  "canUpload": false
}
```

- `canUpload` is `true` only when a live model is configured (`NETRA_API_KEY` or `GEMINI_API_KEY`). Without one, the app is in demo mode and only the bundled sample deck can be converted.
- `flagged` counts drafts whose latest version has at least one check.

### `POST /api/decks`

Uploads a slide deck PDF. The server records the deck at once, converts it in the background, and returns before conversion finishes.

**Request**: `multipart/form-data` (`DeckUpload` schema)

| Field | Type | Rules |
| --- | --- | --- |
| `title` | string | Trimmed, 1–200 characters |
| `course` | string | Trimmed, 1–120 characters |
| `pdf` | file | MIME type `application/pdf` or a `.pdf` file name. The first 5 bytes must be `%PDF-`. |

Body limit: 50 MB (`MAX_PDF_MB`) plus 64 KB for the form overhead.

**Responses**

| Status | Body | When |
| --- | --- | --- |
| 201 | `{ "id": "3f9a1c07" }` | Deck recorded with `state: "processing"`. Poll `/api/decks/:id/state`. |
| 400 | `{ "error": "Give the deck a title and a course, and choose a PDF file." }` | Form fails `DeckUpload` |
| 400 | `{ "error": "<file name> is not a PDF. Export the slides as PDF and choose that file." }` | Missing `%PDF-` header |
| 413 | `{ "error": "That file is larger than 50 MB. Split the deck or export it with compressed images." }` | Body over the limit |
| 422 | `{ "error": "No model is configured (set NETRA_API_KEY or GEMINI_API_KEY), so only the bundled sample deck can be converted." }` | No live model and no bundled stand-in for this PDF |

**Background conversion** (`modules/conversion/pipeline.ts`), page by page:

1. Poppler renders the page to PNG at 144 DPI (`pdftoppm`) and reads its text layer (`pdftotext -layout`).
2. Two extractions run in parallel. The primary is DeepSeek V4.1 Flash on NetraRuntime by default. The second uses a different provider when two are configured (for example Gemini); otherwise it is the same model with a narrower prompt.
3. The 8 deterministic checks compare both drafts with the text layer.
4. Each element's crop is rendered and stored. The source PDF, page renders and crops go to the blob store (local disk, or an S3-compatible bucket such as Cloudflare R2).
5. All elements are written as version 1 (`author: "ai"`, `status: "draft"`), and the deck becomes `ready`.

If conversion throws, the deck becomes `failed` with `error: "Conversion failed. Upload the deck again or try another file."`. A deck still `processing` when the server starts is marked `failed` ("The server restarted during conversion. Upload the deck again.").

### `POST /api/decks/sample`

Converts the bundled six-slide sample deck ("Penyajian Data: Tabel dan Grafik", course "Statistika Dasar"). It uses the live model when one is configured and the hand-written fixture otherwise (`mode: "fixture"`). No request body.

| Status | Body |
| --- | --- |
| 201 | `{ "id": "<deckId>" }` |
| 422 | `{ "error": "<NO_MODEL message>" }`, only when there is neither a live model nor a fixture |

### `GET /api/decks/:id/state`

| Status | Body |
| --- | --- |
| 200 | `{ "state": "processing" \| "ready" \| "failed" }` |
| 404 | `{ "error": "not found" }` |

### `DELETE /api/decks/:id`

Deletes the deck. Its elements, versions, review events, reports and profile views cascade. Blobs under `decks/<id>/` are then removed on a best-effort basis: a blob cleanup failure is logged, not returned.

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "deleted": true }` | Deleted |
| 404 | `{ "error": "not found" }` | Unknown deck |
| 409 | `{ "error": "Wait for conversion to finish before deleting this deck." }` | `state` is `processing` |

---

## Review (lecturer)

### `GET /api/decks/:id/review`

Everything the review queue needs for one deck.

**200**

```json
{
  "deck": { "...": "Deck" },
  "elements": [ { "...": "Element" } ],
  "stats": { "reviewed": 12, "median_seconds": 8.4 },
  "reports": [ { "...": "StudentReport (open only, newest first)" } ]
}
```

- `stats.reviewed` counts review events with a recorded time. `stats.median_seconds` is the median time spent per item (`null` when there are none). The key is snake_case in the response.
- The web client puts items with open student reports and flagged items first. The API returns elements in stored order.

**404** `{ "error": "not found" }`

### `POST /api/decks/:id/accept-clean`

Accepts every element of the deck that is still a `draft` **and** has no checks. Flagged items stay in the queue. Each acceptance is a normal review event with no recorded time. No request body.

**200** `{ "accepted": 9 }`. An unknown deck ID also returns `200` with `{ "accepted": 0 }`.

### `GET /api/elements/:id/versions`

The full append-only history of one element, newest version first.

| Status | Body |
| --- | --- |
| 200 | `{ "versions": ElementVersion[] }` |
| 404 | `{ "error": "not found" }` |

### `POST /api/elements/:id/decide`

Accepts or rejects an element.

**Request** (JSON)

```ts
{
  action: "accept" | "reject";
  shownAt?: number;   // ms epoch when the item appeared; used to record seconds spent
  revise?: boolean;   // true to deliberately change an earlier decision
}
```

**Decision guard** (`canDecide`). This guards against double clicks and accidental re-decisions:

| Current status | Allowed without `revise` | With `revise: true` |
| --- | --- | --- |
| `draft` | accept, reject | accept, reject |
| `accepted` with an open student report | accept, reject | accept, reject |
| `accepted` (no open report) | none | reject |
| `rejected` | none | accept |

**Effects** (one transaction): the status becomes `accepted` or `rejected`, every **open** student report on the element is set to `resolved`, and a `review_events` row records the action, version and seconds on the item.

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "element": Element }` | Updated element |
| 400 | Validation error (see [Errors](#errors)) | Body fails the schema |
| 404 | `{ "error": "not found" }` | Unknown element |
| 409 | `{ "element": Element }` | Blocked by the guard. Returns the unchanged element. |

### `POST /api/elements/:id/edit`

Saves a lecturer-corrected version **and accepts it**.

**Request** (JSON)

```ts
{
  content: Content;   // must keep the element's current kind
  shownAt?: number;
  revise?: boolean;
}
```

Checks run in this order:

1. Unknown element → **404** `{ "error": "not found" }`
2. Decision guard (`canDecide` with action `edit`; with `revise: true` any status may be edited) → **409** `{ "element": Element }`
3. Kind changed → **400** `{ "field": "kind", "message": "This item is a <kind>." }`
4. `checkEdit` (`modules/review/edit.ts`) trims every field and refuses the one field that needs fixing → **400** `{ "field": string, "message": string }`

| Kind | Refused when | `field` |
| --- | --- | --- |
| heading, paragraph | Text is empty | `text` |
| list | No non-empty items | `items` |
| table | Empty caption | `caption` |
| table | No header text, or no rows | `grid` |
| table, figure data | A row's cell count differs from the header | `grid` |
| figure | Empty `alt` for a non-decorative figure | `alt` |

Fully empty table rows are dropped. A figure whose data has no rows is saved with `data: null`.

**Effects**: a new version is inserted (`version + 1`, `author: "lecturer"`, `checks: []`), the status becomes `accepted`, open reports on the element are resolved, and an `edit` review event is recorded.

**200** `{ "element": Element }`

> Lecturer edits are trusted and **not** re-checked; this is a known limitation in `docs/technical-design.md`.

### `GET /api/dashboard`

The aggregate barrier dashboard for all decks. It holds counts only: no student identities and no diagnoses.

**200** (`BarrierDashboard`, `modules/review/repository.ts`)

```ts
{
  totals: {
    decksReady: number; decksTotal: number; decksDemo: number;
    elementsTotal: number; elementsReleased: number; elementsDraft: number; elementsFlagged: number;
    openReports: number; resolvedReports: number;
    profileViews: number;
    medianSeconds: number | null;
  };
  profileDemand: { profile: Profile; views: number }[];            // always both profiles
  checkBarriers: { code: CheckCode; count: number }[];             // counted on AI version 1
  reportReasons: { reason: ReportReason; open: number; resolved: number }[];
  openReports: {                                                   // newest 50
    id: number; deckId: string; deckTitle: string; course: string;
    elementId: string; page: number; kind: string;
    profile: Profile; reason: ReportReason; note: string; createdAt: string;
  }[];
  decks: {
    id: string; title: string; course: string; state: string;
    total: number; released: number; drafts: number; openReports: number;
    screenReaderViews: number; simplifiedViews: number;
  }[];
}
```

### `GET /review/decks/:id/crop/:elementId.png`

The source-slide crop for **any** element, including drafts and rejected items. Lecturer only.

- **200** `image/png`, `Cache-Control: private, max-age=3600`
- **404** `{ "error": "not found" }` when the blob does not exist

### `GET /review/decks/:id/page/:n.png`

The full-page render (144 DPI) used by the full-slide inspector. `n` is the 1-based page number.

- **200** `image/png`, `Cache-Control: private, max-age=3600`
- **404** `{ "error": "not found" }` for a page below 1 or a missing blob

---

## Student (public)

Every route in this section applies the [release gate](#the-release-gate).

### `GET /api/materi`

The student catalogue: decks that are `ready` **and** have at least one accepted element, sorted by course and then newest first.

**200**

```json
[
  {
    "id": "3f9a1c07",
    "title": "Penyajian Data: Tabel dan Grafik",
    "course": "Statistika Dasar",
    "pageCount": 6,
    "released": 14,
    "demo": true
  }
]
```

`demo` is `true` when the deck was converted in demo mode on the hand-written fixture. The UI must label such decks.

### `GET /api/student/decks/:id`

The released content of one deck, slide by slide.

**Query**

| Param | Values | Effect |
| --- | --- | --- |
| `profile` | `screen-reader` \| `simplified` | Records one anonymous profile view when the deck is `ready`. Any other value is ignored. |
| `preview` | `1` | Lecturer preview: no profile view is recorded |

Profiles change only how the client renders the content. The API returns the same released content for both.

**200**

```json
{
  "deck": { "id": "3f9a1c07", "title": "…", "course": "…", "ready": true, "demo": true },
  "slides": [
    {
      "page": 2,
      "title": "Jumlah mahasiswa per program studi",
      "items": [ { "id": "3f9a1c07-2-1", "content": { "kind": "table", "...": "…" } } ],
      "held": 1
    }
  ]
}
```

- `slides` is `[]` while the deck is not `ready`.
- Each page appears even when nothing on it is released yet. `held` tells the reader how many items are still waiting for verification.

**404** `{ "error": "not found" }` for an unknown deck

### `POST /api/student/decks/:id/elements/:elementId/report`

Sends an anonymous error report about one released element. The report reopens the item at the top of the lecturer's queue. The item stays released for other students until the lecturer decides again.

**Request** (JSON, `StudentReportInput`)

```ts
{
  profile: "screen-reader" | "simplified";
  reason: "wrong-number" | "missing-info" | "unclear-description" | "formatting" | "other";
  note?: string;   // trimmed, max 500 characters, default ""
}
```

| Status | Body | When |
| --- | --- | --- |
| 201 | `{ "report": StudentReport }` | Stored with `status: "open"` |
| 400 | Validation error | Body fails the schema |
| 404 | `{ "error": "not found" }` | The element does not exist, belongs to another deck, or is **not accepted** |

The 404 for unreleased items is deliberate: students cannot probe held or rejected items.

### `GET /api/student/decks/:id/export`

Downloads the released content as one offline file.

**Query**

| Param | Values | Default |
| --- | --- | --- |
| `format` | `html` \| `md` | `html` |
| `profile` | `screen-reader` \| `simplified` | `screen-reader` |

Invalid values **fall back to the default** (`.catch(...)` in the schema); they never cause a 400.

**200**

- `Content-Type: text/html; charset=utf-8` or `text/markdown; charset=utf-8`
- `Content-Disposition: attachment; filename="<slug>.<ext>"`. The slug comes from the deck title (lowercase ASCII, hyphenated, up to 64 characters), or `materi-samata` when the title gives no slug.
- `Cache-Control: no-store`

**404** `{ "error": "not found" }` when the deck is unknown, is not `ready`, or has no released content.

> **Planned, not built:** a PDF/UA-1 accessible PDF export, validated with veraPDF (with the Matterhorn Protocol as reference; PDF/UA-2 later). Today only `html` and `md` exist.

### `GET /decks/:id/crop/:elementId.png`

The source crop of an element, behind the same gate as the student API.

- **200** `image/png`, `Cache-Control: private, max-age=3600`, only when the element exists, belongs to deck `:id`, and is `accepted`
- **404** `{ "error": "not found" }` in every other case, so a held item's image never leaks

---

## Health and web pages

### `GET /healthz`

Public. Returns **200** `ok` (`text/plain`). The Docker `HEALTHCHECK` uses it.

### Web app routes

The same server serves the built web app from `apps/web/dist`:

| Path | Zone | Page |
| --- | --- | --- |
| `/` | lecturer | Deck list and upload |
| `/dashboard` | lecturer | Barrier dashboard |
| `/decks/:id/review` | lecturer | Review queue |
| `/materi` | public | Student catalogue |
| `/decks/:id/student` | public | Student reader |
| `/assets/*`, `/favicon.svg` | public | Static files |

- A known page path returns `index.html` with **200**. Any other non-`/api/` path returns `index.html` with **404**, and the client shows its not-found page.
- When the web app has not been built, page requests return **503** `The web app is not built. Run bun run build.` (plain text).

---

## Errors

| Status | Shape | Source |
| --- | --- | --- |
| 400 | `{ "error": string }` | Deck upload validation (`POST /api/decks`) |
| 400 | `{ "field": string, "message": string }` | Lecturer edit refused (`POST /api/elements/:id/edit`) |
| 400 | `{ "success": false, "error": <ZodError> }` | JSON body that fails its Zod schema, from `@hono/zod-validator`'s default hook. The exact serialization of the error object is Zod's; read `issues` from it. |
| 400 | Plain-text Hono message | Malformed JSON body on a JSON route |
| 401 | Basic Auth challenge | Lecturer route without a valid login |
| 404 | `{ "error": "not found" }` | Unknown resource, unknown `/api/*` path (after the auth check), or an item hidden by the release gate |
| 409 | `{ "error": string }` or `{ "element": Element }` | Deleting a processing deck, or a decision blocked by the guard |
| 413 | `{ "error": string }` | Upload over 50 MB |
| 422 | `{ "error": string }` | Upload with no model configured (demo mode) |
| 500 | `{ "error": "Something went wrong on the server." }` | Any unhandled error (logged server-side) |
| 503 | Plain text | Web page requested before `apps/web` is built |

Error messages are written for the person using the app. They say what happened and what to do next.

## The release gate

Nothing unverified reaches a student. The gate is implemented in one place, `releasedSlides` in `modules/student/gate.ts`, and enforced on every public route:

| Public route | Gate behaviour |
| --- | --- |
| `GET /api/materi` | Lists only `ready` decks with at least one accepted element |
| `GET /api/student/decks/:id` | Returns only `accepted` elements. Drafts are counted in `held`; rejected items are omitted. |
| `GET /api/student/decks/:id/export` | Exports only accepted elements; 404 when none are released |
| `POST …/elements/:elementId/report` | 404 unless the element is `accepted` |
| `GET /decks/:id/crop/:elementId.png` | 404 unless the element is `accepted` |

The full-slide page render (`/review/decks/:id/page/:n.png`) and the ungated crop (`/review/decks/:id/crop/…`) are lecturer-only, because a page render can show unreleased content. The blob store is private and hands out no public or presigned URLs.

Measured in the repository tests (`gate.test.ts`, `bun run e2e`): over 300 random mixes of accepted, draft and rejected elements in both profiles, students saw every accepted element and none of the others.
