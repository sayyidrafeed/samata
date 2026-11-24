import { Hono } from "hono";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement, releasedDecks } from "../decks/repository.ts";
import { releasedSlides } from "./gate.ts";

// Paths students open without the lecturer login, the web app's pages and assets included; the auth layer reads this.
export const STUDENT_PATH =
  /^\/(materi|decks\/\w+\/(student|crop\/[\w-]+\.png)|api\/(materi|student\/decks\/\w+)|assets\/[\w.-]+|favicon\.svg)$/;

export function studentRoutes(db: Db, store: BlobStore) {
  return (
    new Hono()
      .get("/api/materi", async (c) =>
        c.json(
          (await releasedDecks(db)).map((d) => ({
            id: d.id,
            title: d.title,
            course: d.course,
            pageCount: d.pageCount,
            released: d.released,
          })),
          200,
        ),
      )
      .get("/api/student/decks/:id", async (c) => {
        const deck = await getDeck(db, c.req.param("id"));

        if (!deck) return c.json({ error: "not found" }, 404);

        const slides =
          deck.state === "ready" ? releasedSlides(deck, await deckElements(db, deck.id)) : [];

        return c.json(
          {
            deck: {
              id: deck.id,
              title: deck.title,
              course: deck.course,
              ready: deck.state === "ready",
            },
            slides,
          },
          200,
        );
      })
      // The same release gate as the student API, so a held item's image never leaks.
      .get("/decks/:id/crop/:file{[\\w-]+\\.png}", async (c) => {
        const el = await getElement(db, c.req.param("file").replace(/\.png$/, ""));

        if (!el || el.deckId !== c.req.param("id") || el.status !== "accepted") return c.notFound();

        const png = await store.get(blobKey.crop(el.deckId, el.id));

        return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
      })
  );
}
