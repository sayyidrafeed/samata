// End-to-end proof over real HTTP: sample deck in, flags shown, gate holds, review releases, axe passes.
// The API is checked directly; the pages are checked rendered in Chromium, since the web app draws them.
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { chromium, type Page } from "playwright-core";
import { z } from "zod";
import { createDeck, failInterruptedDecks, getDeck } from "../src/modules/decks/repository.ts";
import { openDb } from "../src/platform/db.ts";
import { sampleDeckPdf } from "../src/modules/conversion/extract.ts";
import { createApp } from "../src/app.ts";
import { fsStore, type BlobStore } from "../src/platform/storage.ts";

const dataDir = await mkdtemp(join(tmpdir(), "samata-e2e-"));

// E2E_DATABASE_URL runs the same flow on a real Postgres server, and that database must be empty.
// Otherwise PGlite on disk in a folder that does not exist yet, as on a fresh install.
const db = await openDb(process.env.E2E_DATABASE_URL ?? join(dataDir, "pg"));

// Each write waits like a remote bucket does, so a conversion takes seconds, as it does on R2.
const PUT_DELAY_MS = 250;
const disk = fsStore(join(dataDir, "blobs"));

const remoteLike: BlobStore = {
  ...disk,
  put: async (key, bytes, type) => {
    await Bun.sleep(PUT_DELAY_MS);
    await disk.put(key, bytes, type);
  },
};

// No live extractor: the run must not depend on, or spend, any model key that happens to be set.
const server = Bun.serve({ fetch: createApp(db, remoteLike, null).fetch, port: 0 });

const base = server.url.origin;

const LOGIN = { username: "samata", password: "samata" };

const asLecturer = (url: string, init: RequestInit = {}) =>
  fetch(url, {
    ...init,
    headers: {
      ...init.headers,
      authorization: `Basic ${btoa(`${LOGIN.username}:${LOGIN.password}`)}`,
    },
  });

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

// JSON bodies here are written in this file; the API parses them at its boundary.
const postJson = (path: string, body: Json = {}) =>
  asLecturer(base + path, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });

const Created = z.object({ id: z.string() });
const DeckState = z.object({ state: z.string() });

const Element = z.object({
  id: z.string(),
  page: z.number(),
  status: z.string(),
  author: z.string(),
  content: z.looseObject({ kind: z.string() }),
  checks: z.array(z.object({ message: z.string() })),
});

const ReviewBody = z.object({
  deck: z.object({ mode: z.string() }),
  elements: z.array(Element),
  stats: z.object({ median_seconds: z.number().nullable() }),
});

const reviewOf = async (id: string) =>
  ReviewBody.parse(await (await asLecturer(`${base}/api/decks/${id}/review`)).json());

// Students never log in: their API and pages are fetched without credentials.
const studentJson = async (path: string) => {
  const res = await fetch(base + path);

  assert.equal(res.status, 200, `${path} must open without a login`);

  return res.text();
};

async function untilSettled(deckId: string, origin = base) {
  for (let i = 0; i < 150; i++) {
    const { state } = DeckState.parse(
      await (await asLecturer(`${origin}/api/decks/${deckId}/state`)).json(),
    );

    if (state !== "processing") return state;
    await Bun.sleep(200);
  }

  throw new Error(`deck ${deckId} still processing after 30 s`);
}

const results: [string, string][] = [];
const ok = (name: string, detail = "") => results.push([name, detail]);

assert.equal((await fetch(base + "/")).status, 401);

assert.equal((await fetch(base + "/api/decks")).status, 401);

assert.equal((await fetch(base + "/api/decks/sample", { method: "POST" })).status, 401);

assert.equal((await fetch(base + "/healthz")).status, 200);

const wrong = await fetch(base + "/", { headers: { authorization: `Basic ${btoa("samata:x")}` } });

assert.equal(wrong.status, 401);

ok("lecturer side needs the login, health check does not", "401 without or with a wrong password");

const otherPdf = new FormData();

otherPdf.set("title", "x");

otherPdf.set("course", "y");

otherPdf.set(
  "pdf",
  new File([Buffer.from("%PDF-1.4 not the sample")], "other.pdf", { type: "application/pdf" }),
);

assert.equal(
  (await asLecturer(base + "/api/decks", { method: "POST", body: otherPdf })).status,
  422,
);

ok("unknown PDF without an API key is refused, not faked", "422");

const upload = new FormData();

upload.set("title", "Penyajian Data: Tabel dan Grafik");

upload.set("course", "Statistika Dasar");

upload.set(
  "pdf",
  new File([await readFile(sampleDeckPdf)], "deck.pdf", { type: "application/pdf" }),
);

const startedAt = performance.now();
const created = await asLecturer(base + "/api/decks", { method: "POST", body: upload });
const answeredMs = performance.now() - startedAt;

assert.equal(created.status, 201);

const deckId = Created.parse(await created.json()).id;
const studentApi = `/api/student/decks/${deckId}`;

assert.match(await studentJson(studentApi), /"ready":false/);

assert.equal(await untilSettled(deckId), "ready");

const convertedMs = performance.now() - startedAt;

// Production 502s came from the request waiting for the whole conversion; it must answer first.
assert.ok(
  answeredMs < 1500 && convertedMs > 4000,
  `answered ${answeredMs} ms, converted ${convertedMs} ms`,
);

ok(
  "upload answers before conversion finishes",
  `${Math.round(answeredMs)} ms to answer, ${(convertedMs / 1000).toFixed(1)} s to convert; student API says not ready meanwhile`,
);

let review = await reviewOf(deckId);
const flagged = review.elements.filter((e) => e.status === "draft" && e.checks.length > 0);
const messages = flagged.flatMap((e) => e.checks.map((c) => c.message)).join("\n");

assert.equal(flagged.length, 2);

assert.match(messages, /Not found on the source slide: 381/);

assert.match(messages, /Not found on the source slide: 74,3/);

assert.equal(review.deck.mode, "fixture");

ok("planted errors flagged", "381 in the table, 74,3 in the chart description");

let student = await studentJson(studentApi);

assert.doesNotMatch(student, /Informatika|381|Tujuan Pembelajaran/);

assert.match(student, /"held":2/);

const table = review.elements.find((e) => e.page === 3 && e.content.kind === "table")!;
const chart = review.elements.find((e) => e.page === 4 && e.content.kind === "figure")!;

assert.equal((await asLecturer(`${base}/review/decks/${deckId}/crop/${table.id}.png`)).status, 200);

assert.equal((await asLecturer(`${base}/review/decks/${deckId}/page/3.png`)).status, 200);

assert.equal((await fetch(`${base}/review/decks/${deckId}/page/3.png`)).status, 401);

assert.equal((await fetch(`${base}/decks/${deckId}/crop/${table.id}.png`)).status, 404);

assert.equal(
  (
    await fetch(`${base}/api/student/decks/${deckId}/elements/${table.id}/report`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ profile: "screen-reader", reason: "wrong-number", note: "test" }),
    })
  ).status,
  404,
);

assert.doesNotMatch(await studentJson("/api/materi"), new RegExp(deckId));

assert.equal((await fetch(`${base}/api/student/decks/${deckId}/export?format=html`)).status, 404);

ok(
  "nothing released before review",
  "student API, image route, report gate, export route and catalogue hold every item",
);

assert.equal((await postJson(`/api/decks/${deckId}/accept-clean`)).status, 200);

const shownAt = Date.now() - 12_000;

// A row with a missing cell is refused on its field and nothing is saved.
const ragged = await postJson(`/api/elements/${table.id}/edit`, {
  content: {
    kind: "table",
    caption: "Jumlah mahasiswa",
    table: {
      header: ["Program Studi", "Laki-laki", "Perempuan", "Total"],
      rows: [["Informatika", "412", "599"]],
    },
  },
});

assert.equal(ragged.status, 400);

assert.match(await ragged.text(), /"field":"grid".*Row 1 has 3 cells but the header has 4/);

assert.equal((await reviewOf(deckId)).elements.find((e) => e.id === table.id)!.status, "draft");

ok(
  "an incomplete edit is refused on its field",
  "ragged table row named, status 400, item still a draft",
);

assert.equal(
  (
    await postJson(`/api/elements/${table.id}/edit`, {
      shownAt,
      content: {
        kind: "table",
        caption: "Jumlah mahasiswa per program studi menurut jenis kelamin, 2026",
        table: {
          header: ["Program Studi", "Laki-laki", "Perempuan", "Total"],
          rows: [
            ["Informatika", "412", "187", "599"],
            ["Sistem Informasi", "268", "301", "569"],
            ["Sains Data", "154", "139", "293"],
          ],
        },
      },
    })
  ).status,
  200,
);

assert.equal(
  (
    await postJson(`/api/elements/${chart.id}/edit`, {
      shownAt,
      content: {
        kind: "figure",
        figureType: "chart",
        alt: "Grafik batang rata-rata nilai UTS empat kelas. Kelas C tertinggi, Kelas B terendah.",
        longDescription:
          "Grafik batang tegak dengan sumbu tegak bergaris 0, 25, 50, 75, dan 100. Kelas A 72,5, Kelas B 68,0, Kelas C 81,2, Kelas D 75,4.",
        data: {
          header: ["Kelas", "Rata-rata nilai UTS"],
          rows: [
            ["Kelas A", "72,5"],
            ["Kelas B", "68,0"],
            ["Kelas C", "81,2"],
            ["Kelas D", "75,4"],
          ],
        },
        unreadable: [],
      },
    })
  ).status,
  200,
);

// A second decision on an item already decided (double click, two tabs) changes nothing.
const repeat = await postJson(`/api/elements/${table.id}/decide`, { action: "reject", shownAt });

assert.equal(repeat.status, 409);

review = await reviewOf(deckId);

assert.equal(review.elements.filter((e) => e.status === "draft").length, 0);

assert.equal(review.elements.find((e) => e.id === table.id)!.status, "accepted");

assert.equal(review.elements.find((e) => e.id === table.id)!.author, "lecturer");

assert.ok(
  (review.stats.median_seconds ?? 0) >= 12,
  `median ${review.stats.median_seconds} s per item`,
);

ok(
  "lecturer fixes and accepts",
  "2 edits, bulk accept for clean items, repeat refused, review time recorded",
);

student = await studentJson(studentApi);

assert.match(student, /"301"/);

assert.doesNotMatch(student, /381|74,3/);

assert.match(student, /"held":0/);

assert.match(await studentJson("/api/materi"), new RegExp(`"id":"${deckId}"`));

const exportedHtml = await studentJson(
  `/api/student/decks/${deckId}/export?format=html&profile=screen-reader`,
);

assert.match(exportedHtml, /<html lang="id">/);

assert.match(exportedHtml, /301/);

assert.doesNotMatch(exportedHtml, /381|74,3/);

const exportedMd = await studentJson(
  `/api/student/decks/${deckId}/export?format=md&profile=simplified`,
);

assert.match(exportedMd, /Perempuan: 301/);

assert.doesNotMatch(exportedMd, /381|74,3/);

ok(
  "students get the verified version",
  "301 released, 381 and 74,3 never sent (API + HTML/MD export)",
);

// The pages, rendered.
const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const browser = await chromium.launch();
const tab = await browser.newPage({ httpCredentials: LOGIN });
const studentTab = await browser.newPage();

async function open(page: Page, path: string) {
  await page.goto(base + path);
  await page.waitForSelector("main h1");

  return page;
}

async function axe(page: Page, rules?: string[]) {
  await page.addScriptTag({ path: axePath });

  return page.evaluate(async (only) => {
    // @ts-expect-error axe is injected by the script tag above
    const r = await window.axe.run(document, {
      runOnly: only ?? ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
    });

    return r.violations.map((v: { id: string; nodes: unknown[] }) => `${v.id} (${v.nodes.length})`);
  }, rules ?? null);
}

const studentPath = `/decks/${deckId}/student`;

await open(studentTab, studentPath);

assert.equal(await studentTab.locator("td", { hasText: /^301$/ }).count(), 1);

assert.equal(await studentTab.locator('th[scope="col"]', { hasText: "Laki-laki" }).count(), 1);

assert.equal(await studentTab.evaluate(() => document.documentElement.lang), "id");

const slideList = studentTab.getByText(/^Daftar slide \(/);

await slideList.press("Enter");

await studentTab
  .getByRole("navigation", { name: "Daftar slide" })
  .getByRole("link")
  .first()
  .press("Enter");

assert.equal(await studentTab.locator("h2:focus").count(), 1);

await studentTab.getByRole("link", { name: "Kembali ke daftar slide" }).first().press("Enter");

assert.equal(await studentTab.locator("#slide-list:focus").count(), 1);

await open(studentTab, `${studentPath}?profile=simplified`);

assert.match(await studentTab.locator("main").innerText(), /Perempuan: 301/);

assert.equal(await studentTab.getByText("Penjelasan lengkap gambar").count(), 2);

await open(studentTab, "/materi?profile=simplified");

assert.equal(
  await studentTab
    .locator(`a[href="/decks/${deckId}/student?profile=simplified"]`, { hasText: "Penyajian Data" })
    .count(),
  1,
);

assert.equal(
  await studentTab.getByRole("heading", { level: 2, name: "Statistika Dasar" }).count(),
  1,
);

await studentTab.getByLabel("Cari judul atau mata kuliah").fill("tidak-ada-materi");

await studentTab.waitForSelector("text=Tidak ada materi yang cocok");

await studentTab.getByRole("button", { name: "Reset pencarian" }).click();

assert.equal(
  await studentTab
    .locator(`a[href="/decks/${deckId}/student?profile=simplified"]`, { hasText: "Penyajian Data" })
    .count(),
  1,
);

const figureSrc = await (
  await open(studentTab, studentPath)
)
  .locator('img[alt^="Diagram alur"]')
  .getAttribute("src");

assert.equal((await fetch(base + figureSrc)).status, 200);

// Student reports an issue on a verified item without logging in; it reaches the lecturer queue and dashboard.
await studentTab.getByRole("button", { name: "Laporkan kesalahan pada Slide 3" }).click();

await studentTab.getByLabel("Catatan tambahan (opsional)").fill("Mohon cek ulang judul tabel.");

await studentTab.getByRole("button", { name: "Kirim laporan" }).click();

await studentTab.waitForSelector("text=Laporan untuk Slide 3 terkirim ke dosen");

const dashBefore = z
  .object({
    totals: z.object({
      openReports: z.number(),
      profileViews: z.number(),
    }),
    checkBarriers: z.array(z.object({ code: z.string(), count: z.number() })),
  })
  .parse(await (await asLecturer(`${base}/api/dashboard`)).json());

assert.equal(dashBefore.totals.openReports, 1);

assert.ok(dashBefore.totals.profileViews >= 3, `profileViews ${dashBefore.totals.profileViews}`);

assert.ok(dashBefore.checkBarriers.length > 0, "automated check barriers recorded");

// Lecturer previewing with ?preview=1 does not inflate student reading view counts.
assert.equal((await fetch(`${base}${studentApi}?profile=screen-reader&preview=1`)).status, 200);

const dashPreview = z
  .object({ totals: z.object({ profileViews: z.number() }) })
  .parse(await (await asLecturer(`${base}/api/dashboard`)).json());

assert.equal(dashPreview.totals.profileViews, dashBefore.totals.profileViews);

ok(
  "student error report reaches the dashboard and review queue",
  "per-slide report + aggregate profile views (preview excluded)",
);

await open(tab, `/decks/${deckId}/review`);

assert.match(await tab.locator("main").innerText(), /Reported by students \(1\)/);

await tab
  .getByRole("button", { name: /^Inspect slide/ })
  .first()
  .click();

await tab.waitForSelector('dialog[open] img[alt^="Full slide"]');

await tab.getByRole("button", { name: "Close" }).click();

ok("full-slide inspect dialog opens and closes cleanly", "review page modal");

await tab.getByRole("button", { name: /^Keep as is/ }).click();

await tab.waitForSelector("text=kept as is and student report resolved");

// Edited items expose their full version history (lecturer v2 + original AI draft v1 with flags).
const versionsRes = await asLecturer(`${base}/api/elements/${table.id}/versions`);

assert.equal(versionsRes.status, 200);

const versionsBody = z
  .object({
    versions: z.array(z.object({ version: z.number(), author: z.string() })),
  })
  .parse(await versionsRes.json());

assert.deepEqual(
  versionsBody.versions.map((v) => `${v.version}:${v.author}`),
  ["2:lecturer", "1:ai"],
);

await tab.getByRole("button", { name: /^Reviewed \(/ }).click();

await tab
  .getByRole("button", { name: /^Version history/ })
  .first()
  .click();

await tab.waitForSelector("text=AI draft");

ok("version history shows lecturer edit alongside original AI draft", "v2 lecturer + v1 AI");

// Explicit revision on a verified item works while unflagged accidental repeats still return 409.
assert.equal(
  (await postJson(`/api/elements/${table.id}/decide`, { action: "reject", revise: true })).status,
  200,
);

assert.equal(
  (await postJson(`/api/elements/${table.id}/decide`, { action: "accept", revise: true })).status,
  200,
);

assert.equal(
  (await postJson(`/api/elements/${table.id}/decide`, { action: "reject" })).status,
  409,
);

ok("lecturer resolves student report and lock resumes", "report cleared, repeat returns 409");

ok("students open their pages without a login", "catalogue, student page and released images");

ok(
  "student pages render the verified version",
  "screen-reader table and simplified rows both carry 301",
);

// A fresh sample deck: the converting page, then the review with every item still a draft.
const fresh = Created.parse(await (await postJson("/api/decks/sample")).json()).id;
const draftReviewPath = `/decks/${fresh}/review`;

await open(tab, draftReviewPath);

assert.match(await tab.locator("main h1").innerText(), /Converting your deck/);

const converting = await axe(tab);

assert.deepEqual(converting, [], `converting page: ${converting.join(", ")}`);

ok("axe-core, 0 violations", "converting page");

await tab.waitForSelector("text=Verify before students see it", { timeout: 30_000 });

ok("converting page switches to the review once the deck is ready", "/decks/:id/review");

assert.equal(await tab.locator('td[data-flag="true"]', { hasText: "381" }).count(), 1);

assert.match(await tab.locator("main").innerText(), /Demo mode/);

assert.match(await tab.locator("main").innerText(), /Needs a closer look \(2\)/);

await tab.getByRole("link", { name: "Flagged, waiting" }).press("Enter");

assert.equal(await tab.locator("#flagged-h:focus").count(), 1);

ok("review page shows the flags", "381 highlighted in its cell, demo mode labelled");

const flaggedTable = tab.locator("article", { hasText: "Slide 3, table" });

assert.match(await flaggedTable.innerText(), /The slide shows 301, but the draft says 381\./);

// Releasing a flagged item takes a second step that restates the evidence; cancelling changes nothing.
await flaggedTable.locator('[data-action="accept"]').click();

assert.match(await flaggedTable.innerText(), /Release this item with its flag still open\?/);

await flaggedTable.getByRole("button", { name: "Cancel" }).click();

assert.equal(await flaggedTable.locator('[data-action="accept"]').count(), 1);

// Keyboard focus on a shared Button must draw a visible ring (a key press first, so focus counts as keyboard focus).
await tab.keyboard.press("Tab");

await flaggedTable.locator('[data-action="edit"]').focus();

assert.equal(
  await flaggedTable
    .locator('[data-action="edit"]')
    .evaluate((b) => getComputedStyle(b).outlineStyle),
  "solid",
);

ok(
  "flag evidence reads as one comparison, and a flagged release needs confirming",
  "slide 301 vs draft 381; Accept as is asks first; focus ring visible",
);

// Keyboard shortcut 'i' opens the full-slide inspector on the lifted queue item.
await tab.keyboard.press("i");

await tab.waitForSelector('dialog[open] img[alt^="Full slide"]');

await tab.keyboard.press("Escape");

await tab.waitForSelector("dialog[open]", { state: "detached" });

ok("keyboard shortcuts work on the active review item", "'i' opens inspector, Escape closes");

// The lecturer fixes the table in the cell grid; a refused save keeps the typing and names the field.
const row = tab.locator("article", { hasText: "Slide 3, table" });

await row.getByRole("button", { name: /^Edit/ }).click();

await tab.getByLabel("Caption").fill("");

await tab.getByLabel("Row 2, Perempuan, flagged").fill("301");

await tab.getByRole("button", { name: "Save and accept" }).click();

await tab.waitForSelector("[aria-invalid=true]");

assert.match(await tab.evaluate(() => document.activeElement?.id ?? ""), /caption$/);

assert.equal(await tab.getByLabel("Row 2, Perempuan, flagged").inputValue(), "301");

ok("a refused edit keeps what was typed and focuses the field", "empty caption");

await tab
  .getByLabel("Caption")
  .fill("Jumlah mahasiswa per program studi menurut jenis kelamin, 2026");

await tab.getByRole("button", { name: "Save and accept" }).click();

await tab.waitForSelector("text=Slide 3, table edited and released to students");

// Focus moves to the next item in the queue: the other flagged one.
assert.match(
  await tab.evaluate(() => document.activeElement?.getAttribute("aria-labelledby") ?? ""),
  new RegExp(`^${fresh}-4-`),
);

ok("a decision moves focus to the next item", "edit in the cell grid, then the flagged chart");

for (const path of [
  "/",
  "/dashboard",
  "/materi",
  studentPath,
  `${studentPath}?profile=simplified`,
  `/decks/${deckId}/review`,
  draftReviewPath,
]) {
  const violations = await axe(
    await open(
      path.startsWith("/decks/" + deckId + "/student") || path === "/materi" ? studentTab : tab,
      path,
    ),
  );

  assert.deepEqual(violations, [], `${path}: ${violations.join(", ")}`);
  ok(
    "axe-core, 0 violations",
    path === draftReviewPath ? "review page with items still drafts" : path.replace(deckId, ":id"),
  );
}

await studentTab.emulateMedia({ colorScheme: "dark" });

await tab.emulateMedia({ colorScheme: "dark" });

for (const [page, path] of [
  [studentTab, studentPath],
  [tab, draftReviewPath],
  [tab, "/dashboard"],
] as const) {
  const dark = await axe(await open(page, path), ["color-contrast"]);

  assert.deepEqual(dark, [], `dark mode contrast on ${path}`);
}

ok("axe-core contrast, dark mode", "student view, review page and barrier overview");

const brokenBucket: BlobStore = {
  ...disk,
  put: () => Promise.reject(new Error("bucket unreachable")),
};

const broken = Bun.serve({ fetch: createApp(db, brokenBucket, null).fetch, port: 0 });

const failedId = Created.parse(
  await (await asLecturer(`${broken.url.origin}/api/decks/sample`, { method: "POST" })).json(),
).id;

assert.equal(await untilSettled(failedId, broken.url.origin), "failed");

assert.match(await studentJson(`/api/student/decks/${failedId}`), /"ready":false/);

await broken.stop();

ok("a conversion that throws ends as failed, not stuck", "bucket write rejected");

assert.equal((await fetch(`${base}/api/decks/${failedId}`, { method: "DELETE" })).status, 401);

assert.equal((await asLecturer(`${base}/api/decks/${failedId}`, { method: "DELETE" })).status, 200);

assert.equal(await getDeck(db, failedId), null);

ok(
  "lecturer can delete a finished or failed deck",
  "401 without login, 200 with login, DB cleaned",
);

await createDeck(db, {
  id: "interrupted",
  title: "t",
  course: "c",
  pageCount: 1,
  mode: "fixture",
  model: "m",
});

await failInterruptedDecks(db);

const interrupted = await getDeck(db, "interrupted");

assert.equal(interrupted?.state, "failed");

assert.match(interrupted?.error ?? "", /restarted/);

ok("a conversion cut off by a restart is marked failed at startup");

await browser.close();

await server.stop();

await db.close();

for (const [name, detail] of results) console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
