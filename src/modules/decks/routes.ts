import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { DeckUpload } from "../../shared/domain.ts";
import { sampleDeckPdf, type Extractor } from "../conversion/extract.ts";
import { chooseExtractor, ingest, NO_MODEL } from "../conversion/pipeline.ts";
import { getDeck, listDecks } from "./repository.ts";
import { homePage, MAX_PDF_MB, type UploadForm } from "./views.ts";

export function deckRoutes(db: Db, store: BlobStore, live: Extractor | null) {
  // A refused upload returns the form with what was typed, so the lecturer fixes one thing and sends again.
  const refuse = async (c: Context, form: UploadForm, status: 400 | 413 | 422) =>
    c.html(homePage(await listDecks(db), live !== null, form), status);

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
    .post(
      "/decks",
      bodyLimit({
        maxSize: MAX_PDF_MB * 1024 * 1024 + 64 * 1024,
        onError: (c) =>
          refuse(
            c,
            {
              error: `That file is larger than ${MAX_PDF_MB} MB. Split the deck or export it with compressed images.`,
            },
            413,
          ),
      }),
      async (c) => {
        const body = await c.req.parseBody();
        const typed = { title: String(body.title ?? ""), course: String(body.course ?? "") };
        const upload = DeckUpload.safeParse(body);

        if (!upload.success)
          return refuse(
            c,
            { ...typed, error: "Give the deck a title and a course, and choose a PDF file." },
            400,
          );

        const { title, course, pdf: file } = upload.data;

        if (new TextDecoder().decode(await file.slice(0, 5).arrayBuffer()) !== "%PDF-")
          return refuse(
            c,
            {
              ...typed,
              error: `${file.name} is not a PDF. Export the slides as PDF and choose that file.`,
            },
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

            return refuse(c, { ...typed, error: NO_MODEL }, 422);
          }

          const { deck, done } = await ingest(db, store, pdf, { title, course }, extractor);
          void done.finally(cleanup);

          return c.redirect(`/decks/${deck.id}/review`, 303);
        } catch (error) {
          await cleanup();
          throw error;
        }
      },
    )
    .get("/decks/:id/state", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      return deck ? c.json({ state: deck.state }) : c.notFound();
    });
}
