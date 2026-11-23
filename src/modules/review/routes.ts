import { Hono } from "hono";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { FormFields, ReviewAction } from "../../shared/domain.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement } from "../decks/repository.ts";
import { review, reviewStats } from "./repository.ts";
import { nextAnchor, parseEdit, reviewPage } from "./views.ts";

export function reviewRoutes(db: Db, store: BlobStore) {
  return new Hono()
    .get("/decks/:id/review", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      if (!deck) return c.notFound();

      const elements = await deckElements(db, deck.id);
      const last = elements.find((e) => e.id === c.req.query("last") && e.status !== "draft");

      return c.html(reviewPage(deck, elements, await reviewStats(db, deck.id), { last }));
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

      return c.redirect(`/decks/${id}/review#progress`, 303);
    })
    .post("/elements/:id/:action{accept|reject|edit}", async (c) => {
      const el = await getElement(db, c.req.param("id"));

      if (!el) return c.notFound();

      // A decision is made once. A repeated post (double click, back and resubmit) changes nothing.
      if (el.status !== "draft") return c.redirect(`/decks/${el.deckId}/review#${el.id}`, 303);

      const parsed = FormFields.safeParse(await c.req.parseBody());

      if (!parsed.success) return c.text("Review forms take text fields only.", 400);

      const form = parsed.data;

      const shownAt = Number(form.shownAt);
      const seconds = shownAt > 0 ? (Date.now() - shownAt) / 1000 : null;
      const action = ReviewAction.parse(c.req.param("action"));
      const before = await deckElements(db, el.deckId);

      if (action === "edit") {
        const edit = parseEdit(el.content.kind, form);

        if (!("content" in edit)) {
          const deck = (await getDeck(db, el.deckId))!;
          const error = { id: el.id, form, ...edit };

          return c.html(reviewPage(deck, before, await reviewStats(db, deck.id), { error }), 400);
        }

        await review(db, el, "edit", seconds, edit.content);
      } else {
        await review(db, el, action, seconds);
      }

      const after = await deckElements(db, el.deckId);

      return c.redirect(
        `/decks/${el.deckId}/review?last=${el.id}#${nextAnchor(before, after, el.id)}`,
        303,
      );
    });
}
