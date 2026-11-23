// End-to-end proof over real HTTP: sample deck in, flags shown, gate holds, review releases, axe passes.
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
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
    headers: { authorization: `Basic ${btoa(`${LOGIN.username}:${LOGIN.password}`)}` },
  });

const post = (path: string, form: Record<string, string> = {}) =>
  asLecturer(base + path, { method: "POST", body: new URLSearchParams(form), redirect: "manual" });

const text = async (path: string) => (await asLecturer(base + path)).text();

// Students never log in: their pages are fetched without credentials.
const studentText = async (path: string) => {
  const res = await fetch(base + path);

  assert.equal(res.status, 200, `${path} must open without a login`);

  return res.text();
};

const DeckStateBody = z.object({ state: z.string() });

async function untilSettled(deckId: string, origin = base) {
  for (let i = 0; i < 150; i++) {
    const { state } = DeckStateBody.parse(
      await (await asLecturer(`${origin}/decks/${deckId}/state`)).json(),
    );

    if (state !== "processing") return state;
    await Bun.sleep(200);
  }

  throw new Error(`deck ${deckId} still processing after 30 s`);
}

const results: [string, string][] = [];
const ok = (name: string, detail = "") => results.push([name, detail]);

const otherPdf = new FormData();

otherPdf.set("title", "x");

otherPdf.set("course", "y");

otherPdf.set(
  "pdf",
  new File([Buffer.from("%PDF-1.4 not the sample")], "other.pdf", { type: "application/pdf" }),
);

assert.equal((await fetch(base + "/")).status, 401);

assert.equal((await fetch(base + "/decks/sample", { method: "POST" })).status, 401);

assert.equal((await fetch(base + "/healthz")).status, 200);

const wrong = await fetch(base + "/", { headers: { authorization: `Basic ${btoa("samata:x")}` } });

assert.equal(wrong.status, 401);

ok("lecturer side needs the login, health check does not", "401 without or with a wrong password");

const refused = await asLecturer(base + "/decks", { method: "POST", body: otherPdf });

assert.equal(refused.status, 422);

ok("unknown PDF without an API key is refused, not faked", "422");

const upload = new FormData();

upload.set("title", "Penyajian Data: Tabel dan Grafik");

upload.set("course", "Statistika Dasar");

upload.set(
  "pdf",
  new File([await readFile(sampleDeckPdf)], "deck.pdf", { type: "application/pdf" }),
);

const startedAt = performance.now();

const created = await asLecturer(base + "/decks", {
  method: "POST",
  body: upload,
  redirect: "manual",
});

const answeredMs = performance.now() - startedAt;

assert.equal(created.status, 303);

const reviewPath = created.headers.get("location")!;
const deckId = reviewPath.split("/")[2]!;

assert.match(await text(reviewPath), /Converting your deck/);

assert.match(await studentText(`/decks/${deckId}/student`), /belum siap/);

assert.equal(await untilSettled(deckId), "ready");

const convertedMs = performance.now() - startedAt;

// Production 502s came from the request waiting for the whole conversion; it must answer first.
assert.ok(
  answeredMs < 1500 && convertedMs > 4000,
  `answered ${answeredMs} ms, converted ${convertedMs} ms`,
);

ok(
  "upload answers before conversion finishes",
  `${Math.round(answeredMs)} ms to answer, ${(convertedMs / 1000).toFixed(1)} s to convert; student page says not ready meanwhile`,
);

let review = await text(reviewPath);

assert.match(review, /Needs a closer look \(2\)/);

assert.match(review, /Not found on the source slide: 381/);

assert.match(review, /class="flag">381</);

assert.match(review, /Not found on the source slide: 74,3/);

assert.match(review, /Demo mode/);

ok("planted errors flagged", "381 in the table (cell highlighted), 74,3 in the chart description");

const studentPath = `/decks/${deckId}/student`;
let student = await studentText(studentPath);

assert.doesNotMatch(student, /Informatika|381|Tujuan Pembelajaran/);

assert.match(student, /menunggu verifikasi dosen/);

const draftCrop = /src="\/review(\/decks\/[\w]+\/crop\/[\w-]+\.png)"/.exec(review)![1]!;

assert.equal((await asLecturer(base + "/review" + draftCrop)).status, 200);

assert.equal((await fetch(base + draftCrop)).status, 404);

assert.doesNotMatch(await studentText("/materi"), new RegExp(deckId));

ok("nothing released before review", "student page, image route and catalogue hold every item");

const clean = await post(`/decks/${deckId}/accept-clean`);

assert.equal(clean.status, 303);

const tableId =
  /id="([\w-]+)"[^>]*>\s*<div class="source"><p class="label" id="[\w-]+-h">Slide 3, table/.exec(
    review,
  )![1]!;

const chartId =
  /id="([\w-]+)"[^>]*>\s*<div class="source"><p class="label" id="[\w-]+-h">Slide 4, figure/.exec(
    review,
  )![1]!;

const shownAt = String(Date.now() - 12_000);

// A row with a missing cell is refused on its field, with what was typed kept; nothing is saved.
const ragged = await post(`/elements/${tableId}/edit`, {
  caption: "Jumlah mahasiswa",
  grid: "Program Studi | Laki-laki | Perempuan | Total\nInformatika | 412 | 599",
});

assert.equal(ragged.status, 400);

const refusedPage = await ragged.text();

assert.match(refusedPage, /aria-invalid="true"/);

assert.match(refusedPage, /Line 2 has 3 cells but the header has 4/);

assert.match(refusedPage, /Informatika \| 412 \| 599/);

ok("an incomplete edit is refused and kept", "ragged table row named, input preserved, status 400");

await post(`/elements/${tableId}/edit`, {
  shownAt,
  caption: "Jumlah mahasiswa per program studi menurut jenis kelamin, 2026",
  grid: "Program Studi | Laki-laki | Perempuan | Total\nInformatika | 412 | 187 | 599\nSistem Informasi | 268 | 301 | 569\nSains Data | 154 | 139 | 293",
});

await post(`/elements/${chartId}/edit`, {
  shownAt,
  figureType: "chart",
  alt: "Grafik batang rata-rata nilai UTS empat kelas. Kelas C tertinggi, Kelas B terendah.",
  longDescription:
    "Grafik batang tegak dengan sumbu tegak bergaris 0, 25, 50, 75, dan 100. Kelas A 72,5, Kelas B 68,0, Kelas C 81,2, Kelas D 75,4.",
  grid: "Kelas | Rata-rata nilai UTS\nKelas A | 72,5\nKelas B | 68,0\nKelas C | 81,2\nKelas D | 75,4",
});

// A second post of a decision already made (double click, back and resubmit) changes nothing.
const repeat = await post(`/elements/${tableId}/reject`, { shownAt });

assert.equal(repeat.status, 303);

assert.doesNotMatch(repeat.headers.get("location")!, /last=/);

review = await text(reviewPath);

assert.match(review, /Needs a closer look \(0\)/);

assert.match(review, /Edited and released to students/);

assert.match(review, /median 12\.\d s per item/);

ok("lecturer fixes and accepts", "2 edits, bulk accept for clean items, review time recorded");

student = await studentText(studentPath);

assert.match(student, /<td[^>]*>301<\/td>/);

assert.doesNotMatch(student, /381|74,3|menunggu verifikasi/);

assert.match(student, /<th scope="col"[^>]*>Laki-laki<\/th>/);

const simplified = await studentText(`${studentPath}?profile=simplified`);

assert.match(simplified, /Perempuan: 301/);

const catalog = await studentText("/materi?profile=simplified");

assert.match(
  catalog,
  new RegExp(`href="/decks/${deckId}/student\\?profile=simplified">Penyajian Data`),
);

assert.match(catalog, /<h2>Statistika Dasar<\/h2>/);

ok("students open their pages without a login", "catalogue, student page and released images");

ok("students get the verified version", "screen-reader table and simplified rows both carry 301");

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const browser = await chromium.launch();
const tab = await browser.newPage({ httpCredentials: LOGIN });
const fresh = await asLecturer(base + "/decks/sample", { method: "POST", redirect: "manual" });
const draftReviewPath = fresh.headers.get("location")!;
const freshId = draftReviewPath.split("/")[2]!;

await tab.goto(base + draftReviewPath);

await tab.addScriptTag({ path: axePath });

const converting = await tab.evaluate(async () => {
  // @ts-expect-error axe is injected by the script tag above
  const r = await window.axe.run(document, {
    runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
  });

  return r.violations.map((v: { id: string }) => v.id);
});

assert.match(await tab.content(), /Converting your deck/);

assert.deepEqual(converting, [], `converting page: ${converting.join(", ")}`);

ok("axe-core, 0 violations", "converting page");

await tab.waitForSelector("text=Verify before students see it", { timeout: 30_000 });

ok(
  "converting page reloads itself once the deck is ready",
  draftReviewPath.replace(freshId, ":id"),
);

const figureCrop = /<img src="(\/decks\/[\w]+\/crop\/[\w-]+\.png)" alt="Diagram alur/.exec(
  student,
)![1]!;

assert.equal((await fetch(base + figureCrop)).status, 200);

for (const path of [
  "/materi",
  studentPath,
  `${studentPath}?profile=simplified`,
  reviewPath,
  draftReviewPath,
]) {
  await tab.goto(base + path);
  await tab.addScriptTag({ path: axePath });

  const violations = await tab.evaluate(async () => {
    // @ts-expect-error axe is injected by the script tag above
    const r = await window.axe.run(document, {
      runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"],
    });

    return r.violations.map((v: { id: string; nodes: unknown[] }) => `${v.id} (${v.nodes.length})`);
  });

  assert.deepEqual(violations, [], `${path}: ${violations.join(", ")}`);
  ok(
    "axe-core, 0 violations",
    path === draftReviewPath
      ? "review page with every item still a draft"
      : path.replace(deckId, ":id"),
  );
}

await tab.emulateMedia({ colorScheme: "dark" });

await tab.goto(base + studentPath);

await tab.addScriptTag({ path: axePath });

const dark = await tab.evaluate(async () => {
  // @ts-expect-error axe is injected by the script tag above
  return (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.length;
});

assert.equal(dark, 0, "dark mode contrast");

ok("axe-core contrast, dark mode", "student view");

const brokenBucket: BlobStore = {
  ...disk,
  put: () => Promise.reject(new Error("bucket unreachable")),
};

const broken = Bun.serve({ fetch: createApp(db, brokenBucket, null).fetch, port: 0 });

const failedPath = (
  await asLecturer(`${broken.url.origin}/decks/sample`, { method: "POST", redirect: "manual" })
).headers.get("location")!;

const failedId = failedPath.split("/")[2]!;

assert.equal(await untilSettled(failedId, broken.url.origin), "failed");

assert.match(await text(failedPath), /Conversion failed/);

assert.match(await studentText(`/decks/${failedId}/student`), /belum siap/);

await broken.stop();

ok("a conversion that throws ends as failed, not stuck", "bucket write rejected");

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
