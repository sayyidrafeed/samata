import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  deckElements,
  getDeck,
  getElement,
  failInterruptedDecks,
  listDecks,
  openDb,
  review,
  reviewStats,
  type Db,
} from "./db.ts";
import { llmExtractor, sampleDeckPdf, type Extractor } from "./extract.ts";
import { modelsFromEnv } from "./llm.ts";
import { blobKey, chooseExtractor, ingest, NO_MODEL } from "./pipeline.ts";
import { storeFromEnv, type BlobStore } from "./storage.ts";
import { DeckUpload, FormFields, Profile, ReviewAction } from "./domain.ts";
import { homePage, parseEdit, reviewPage, studentPage } from "./views.ts";

const PUBLIC_PATH = /^\/(healthz|decks\/\w+\/(student|crop\/[\w-]+\.png))$/;

export function createApp(db: Db, store: BlobStore, live: Extractor | null) {
  const app = new Hono();

  // A shared demo login for the lecturer side (and the model quota behind uploads). Students open
  // their pages and released images without one.
  const lecturerLogin = basicAuth({ username: "samata", password: "samata" });

  app.use("*", (c, next) => (PUBLIC_PATH.test(c.req.path) ? next() : lecturerLogin(c, next)));

  app.get("/healthz", (c) => c.text("ok"));

  app.get("/", async (c) => c.html(homePage(await listDecks(db), live !== null)));

  app.post("/decks/sample", async (c) => {
    const extractor = await chooseExtractor(sampleDeckPdf, live);

    if (!extractor) return c.text(NO_MODEL, 422);

    const { deck } = await ingest(
      db,
      store,
      sampleDeckPdf,
      { title: "Penyajian Data: Tabel dan Grafik", course: "Statistika Dasar" },
      extractor,
    );

    return c.redirect(`/decks/${deck.id}/review`, 303);
  });

  app.post("/decks", async (c) => {
    const upload = DeckUpload.safeParse(await c.req.parseBody());

    if (!upload.success) return c.text("Give a title, a course and a PDF file.", 400);

    const { title, course, pdf: file } = upload.data;
    const dir = await mkdtemp(join(tmpdir(), "samata-upload-"));
    const cleanup = () => rm(dir, { recursive: true, force: true });

    try {
      const pdf = join(dir, "upload.pdf");
      await Bun.write(pdf, file);
      const extractor = await chooseExtractor(pdf, live);

      if (!extractor) {
        await cleanup();

        return c.text(NO_MODEL, 422);
      }

      const { deck, done } = await ingest(db, store, pdf, { title, course }, extractor);
      void done.finally(cleanup);

      return c.redirect(`/decks/${deck.id}/review`, 303);
    } catch (error) {
      await cleanup();
      throw error;
    }
  });

  app.get("/decks/:id/review", async (c) => {
    const deck = await getDeck(db, c.req.param("id"));

    if (!deck) return c.notFound();

    return c.html(
      reviewPage(deck, await deckElements(db, deck.id), await reviewStats(db, deck.id)),
    );
  });

  app.get("/decks/:id/state", async (c) => {
    const deck = await getDeck(db, c.req.param("id"));

    return deck ? c.json({ state: deck.state }) : c.notFound();
  });

  app.get("/decks/:id/student", async (c) => {
    const deck = await getDeck(db, c.req.param("id"));

    if (!deck) return c.notFound();
    const p = c.req.query("profile");

    return c.html(
      studentPage(deck, await deckElements(db, deck.id), Profile.catch("screen-reader").parse(p)),
    );
  });

  const crop = (deckId: string, elementId: string) => store.get(blobKey.crop(deckId, elementId));

  // Student-facing: the same release gate as the student page, so a held item's image never leaks.
  app.get("/decks/:id/crop/:file{[\\w-]+\\.png}", async (c) => {
    const el = await getElement(db, c.req.param("file").replace(/\.png$/, ""));

    if (!el || el.deckId !== c.req.param("id") || el.status !== "accepted") return c.notFound();
    const png = await crop(el.deckId, el.id);

    return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
  });

  app.get("/review/decks/:id{\\w+}/crop/:file{[\\w-]+\\.png}", async (c) => {
    const png = await crop(c.req.param("id"), c.req.param("file").replace(/\.png$/, ""));

    return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
  });

  app.post("/decks/:id/accept-clean", async (c) => {
    const id = c.req.param("id");

    for (const el of await deckElements(db, id)) {
      if (el.status === "draft" && el.checks.length === 0) await review(db, el, "accept", null);
    }

    return c.redirect(`/decks/${id}/review`, 303);
  });

  app.post("/elements/:id/:action{accept|reject|edit}", async (c) => {
    const el = await getElement(db, c.req.param("id"));

    if (!el) return c.notFound();

    const parsed = FormFields.safeParse(await c.req.parseBody());

    if (!parsed.success) return c.text("Review forms take text fields only.", 400);

    const form = parsed.data;

    const shownAt = Number(form.shownAt);
    const seconds = shownAt > 0 ? (Date.now() - shownAt) / 1000 : null;
    const action = ReviewAction.parse(c.req.param("action"));

    if (action === "edit") {
      let content;

      try {
        content = parseEdit(el.content.kind, form);
      } catch {
        return c.text("That edit is incomplete. Go back and fill in every field.", 400);
      }

      await review(db, el, "edit", seconds, content);
    } else {
      await review(db, el, action, seconds);
    }

    return c.redirect(`/decks/${el.deckId}/review`, 303);
  });

  return app;
}

if (import.meta.main) {
  const dataDir = process.env.DATA_DIR ?? "data";
  const models = modelsFromEnv(process.env);
  const store = storeFromEnv(process.env, dataDir);
  const db = await openDb(process.env.DATABASE_URL ?? join(dataDir, "pg"));

  await failInterruptedDecks(db);

  const server = Bun.serve({
    port: Number(process.env.PORT ?? 3000),
    fetch: createApp(db, store, models && llmExtractor(models, process.env)).fetch,
  });

  console.log(
    `Samata on ${server.url}, models: ${models ? `${models.primary.label}, check ${models.check.label}` : "none (demo mode)"}, blobs: ${store.label}`,
  );
}
