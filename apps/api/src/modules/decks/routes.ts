import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { DeckUpload, MAX_PDF_MB } from "../../shared/domain.ts";
import { sampleDeckPdf, type Extractor } from "../conversion/extract.ts";
import { chooseExtractor, ingest, NO_MODEL } from "../conversion/pipeline.ts";
import { deleteDeck, getDeck, listDecks } from "./repository.ts";

export function deckRoutes(db: Db, store: BlobStore, live: Extractor | null) {
  return new Hono()
    .get("/api/decks", async (c) =>
      c.json({ decks: await listDecks(db), canUpload: live !== null }, 200),
    )
    .post("/api/decks/sample", async (c) => {
      const extractor = await chooseExtractor(sampleDeckPdf, live);

      if (!extractor) return c.json({ error: NO_MODEL }, 422);

      const { deck } = await ingest(
        db,
        store,
        sampleDeckPdf,
        { title: "Penyajian Data: Tabel dan Grafik", course: "Statistika Dasar" },
        extractor,
      );

      return c.json({ id: deck.id }, 201);
    })
    .post(
      "/api/decks",
      bodyLimit({
        maxSize: MAX_PDF_MB * 1024 * 1024 + 64 * 1024,
        onError: (c) =>
          c.json(
            {
              error: `That file is larger than ${MAX_PDF_MB} MB. Split the deck or export it with compressed images.`,
            },
            413,
          ),
      }),
      async (c) => {
        const upload = DeckUpload.safeParse(await c.req.parseBody());

        if (!upload.success)
          return c.json(
            { error: "Give the deck a title and a course, and choose a PDF file." },
            400,
          );

        const { title, course, pdf: file } = upload.data;

        if (new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== "%PDF-")
          return c.json(
            { error: `${file.name} is not a PDF. Export the slides as PDF and choose that file.` },
            400,
          );

        const dir = await mkdtemp(join(tmpdir(), "samata-upload-"));
        const cleanup = () => rm(dir, { recursive: true, force: true });

        try {
          const pdf = join(dir, "upload.pdf");
          await Bun.write(pdf, file);
          const extractor = await chooseExtractor(pdf, live);

          if (!extractor) {
            await cleanup();

            return c.json({ error: NO_MODEL }, 422);
          }

          const { deck, done } = await ingest(db, store, pdf, { title, course }, extractor);
          void done.finally(cleanup);

          return c.json({ id: deck.id }, 201);
        } catch (error) {
          await cleanup();
          throw error;
        }
      },
    )
    .get("/api/decks/:id/state", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      return deck ? c.json({ state: deck.state }, 200) : c.json({ error: "not found" }, 404);
    })
    .delete("/api/decks/:id", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      if (!deck) return c.json({ error: "not found" }, 404);

      if (deck.state === "processing") {
        return c.json({ error: "Wait for conversion to finish before deleting this deck." }, 409);
      }

      await deleteDeck(db, deck.id);

      try {
        await store.removePrefix?.(`decks/${deck.id}`);
      } catch (error) {
        console.error(`blob cleanup failed for deck ${deck.id}:`, error);
      }

      return c.json({ deleted: true }, 200);
    });
}
