import { Hono } from "hono";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { DeckUpload } from "../../shared/domain.ts";
import { sampleDeckPdf, type Extractor } from "../conversion/extract.ts";
import { chooseExtractor, ingest, NO_MODEL } from "../conversion/pipeline.ts";
import { getDeck, listDecks } from "./repository.ts";
import { homePage } from "./views.ts";

export function deckRoutes(db: Db, store: BlobStore, live: Extractor | null) {
  return new Hono()
    .get("/", async (c) => c.html(homePage(await listDecks(db), live !== null)))
    .post("/decks/sample", async (c) => {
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
    })
    .post("/decks", async (c) => {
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
    })
    .get("/decks/:id/state", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      return deck ? c.json({ state: deck.state }) : c.notFound();
    });
}
