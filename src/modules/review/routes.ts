import { Hono } from "hono";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { FormFields, ReviewAction } from "../../shared/domain.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement } from "../decks/repository.ts";
import { review, reviewStats } from "./repository.ts";
import { parseEdit, reviewPage } from "./views.ts";

export function reviewRoutes(db: Db, store: BlobStore) {
  return new Hono()
    .get("/decks/:id/review", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      if (!deck) return c.notFound();

      return c.html(
        reviewPage(deck, await deckElements(db, deck.id), await reviewStats(db, deck.id)),
      );
    })
    .get("/review/decks/:id{\\w+}/crop/:file{[\\w-]+\\.png}", async (c) => {
      const png = await store.get(
        blobKey.crop(c.req.param("id"), c.req.param("file").replace(/\.png$/, "")),
      );

      return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
    })
    .post("/decks/:id/accept-clean", async (c) => {
      const id = c.req.param("id");

      for (const el of await deckElements(db, id)) {
        if (el.status === "draft" && el.checks.length === 0) await review(db, el, "accept", null);
      }

      return c.redirect(`/decks/${id}/review`, 303);
    })
    .post("/elements/:id/:action{accept|reject|edit}", async (c) => {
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
}
