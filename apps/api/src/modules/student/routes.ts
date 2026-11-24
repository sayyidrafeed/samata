import { Hono } from "hono";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { Profile } from "../../shared/domain.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement, releasedDecks } from "../decks/repository.ts";
import { catalogPage, studentPage } from "./views.ts";

// Paths students open without the lecturer login; the auth layer reads this.
export const STUDENT_PATH = /^\/(materi|decks\/\w+\/(student|crop\/[\w-]+\.png))$/;

export function studentRoutes(db: Db, store: BlobStore) {
  return (
    new Hono()
      .get("/materi", async (c) =>
        c.html(
          catalogPage(
            await releasedDecks(db),
            Profile.catch("screen-reader").parse(c.req.query("profile")),
          ),
        ),
      )
      .get("/decks/:id/student", async (c) => {
        const deck = await getDeck(db, c.req.param("id"));

        if (!deck) return c.notFound();

        return c.html(
          studentPage(
            deck,
            await deckElements(db, deck.id),
            Profile.catch("screen-reader").parse(c.req.query("profile")),
          ),
        );
      })
      // The same release gate as the student page, so a held item's image never leaks.
      .get("/decks/:id/crop/:file{[\\w-]+\\.png}", async (c) => {
        const el = await getElement(db, c.req.param("file").replace(/\.png$/, ""));

        if (!el || el.deckId !== c.req.param("id") || el.status !== "accepted") return c.notFound();

        const png = await store.get(blobKey.crop(el.deckId, el.id));

        return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
      })
  );
}
