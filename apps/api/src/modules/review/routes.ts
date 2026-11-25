import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { Content } from "../../shared/domain.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement } from "../decks/repository.ts";
import { checkEdit } from "./edit.ts";
import {
  barrierDashboard,
  openReportCountForElement,
  openReportsForDeck,
  review,
  reviewStats,
} from "./repository.ts";

// shownAt is when the item appeared on the lecturer's screen, so the time spent on it can be recorded.
const Timed = z.object({ shownAt: z.number().optional() });

const secondsSince = (shownAt?: number) =>
  shownAt && shownAt > 0 ? (Date.now() - shownAt) / 1000 : null;

async function canDecide(db: Db, status: string, elementId: string) {
  if (status === "draft") return true;

  if (status === "accepted") return (await openReportCountForElement(db, elementId)) > 0;

  return false;
}

export function reviewRoutes(db: Db, store: BlobStore) {
  return new Hono()
    .get("/api/dashboard", async (c) => c.json(await barrierDashboard(db), 200))
    .get("/api/decks/:id/review", async (c) => {
      const deck = await getDeck(db, c.req.param("id"));

      if (!deck) return c.json({ error: "not found" }, 404);

      const [elements, stats, reports] = await Promise.all([
        deckElements(db, deck.id),
        reviewStats(db, deck.id),
        openReportsForDeck(db, deck.id),
      ]);

      return c.json({ deck, elements, stats, reports }, 200);
    })
    .get("/review/decks/:id{\\w+}/crop/:file{[\\w-]+\\.png}", async (c) => {
      const png = await store.get(
        blobKey.crop(c.req.param("id"), c.req.param("file").replace(/\.png$/, "")),
      );

      return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
    })
    .get("/review/decks/:id{\\w+}/page/:file{\\d+\\.png}", async (c) => {
      const page = Number(c.req.param("file").replace(/\.png$/, ""));

      if (!Number.isInteger(page) || page < 1) return c.notFound();

      const png = await store.get(blobKey.page(c.req.param("id"), page));

      return png ? c.body(png, 200, { "content-type": "image/png" }) : c.notFound();
    })
    .post("/api/decks/:id/accept-clean", async (c) => {
      let accepted = 0;

      for (const el of await deckElements(db, c.req.param("id"))) {
        if (el.status === "draft" && el.checks.length === 0) {
          await review(db, el, "accept", null);
          accepted++;
        }
      }

      return c.json({ accepted }, 200);
    })
    .post(
      "/api/elements/:id/decide",
      zValidator("json", Timed.extend({ action: z.enum(["accept", "reject"]) })),
      async (c) => {
        const el = await getElement(db, c.req.param("id"));

        if (!el) return c.json({ error: "not found" }, 404);

        // A decision is made once unless a student report reopened an accepted item.
        if (!(await canDecide(db, el.status, el.id))) return c.json({ element: el }, 409);

        const { action, shownAt } = c.req.valid("json");

        await review(db, el, action, secondsSince(shownAt));

        return c.json({ element: (await getElement(db, el.id))! }, 200);
      },
    )
    .post(
      "/api/elements/:id/edit",
      zValidator("json", Timed.extend({ content: Content })),
      async (c) => {
        const el = await getElement(db, c.req.param("id"));

        if (!el) return c.json({ error: "not found" }, 404);

        if (!(await canDecide(db, el.status, el.id))) return c.json({ element: el }, 409);

        const { content, shownAt } = c.req.valid("json");

        if (content.kind !== el.content.kind)
          return c.json({ field: "kind", message: `This item is a ${el.content.kind}.` }, 400);

        const edit = checkEdit(content);

        if (!("content" in edit)) return c.json(edit, 400);

        await review(db, el, "edit", secondsSince(shownAt), edit.content);

        return c.json({ element: (await getElement(db, el.id))! }, 200);
      },
    );
}
