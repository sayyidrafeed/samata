import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../../platform/db.ts";
import type { BlobStore } from "../../platform/storage.ts";
import { ExportFormat, Profile, StudentReportInput } from "../../shared/domain.ts";
import { blobKey } from "../conversion/pipeline.ts";
import { deckElements, getDeck, getElement, releasedDecks } from "../decks/repository.ts";
import { createStudentReport, recordProfileView } from "../review/repository.ts";
import { exportHtml, exportMarkdown, hasReleasedContent, safeFilename } from "./export.ts";
import { releasedSlides } from "./gate.ts";

const ProfileQuery = z.object({
  profile: z.string().optional(),
  preview: z.string().optional(),
});

const ExportQuery = z.object({
  format: ExportFormat.catch("html"),
  profile: Profile.catch("screen-reader"),
});

// Paths students open without the lecturer login, the web app's pages and assets included; the auth layer reads this.
export const STUDENT_PATH =
  /^\/(materi|decks\/\w+\/(student|crop\/[\w-]+\.png)|api\/(materi|student\/decks\/\w+(?:\/(?:export|elements\/[\w-]+\/report))?)|assets\/[\w.-]+|favicon\.svg)$/;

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
            demo: d.mode === "fixture",
          })),
          200,
        ),
      )
      .get("/api/student/decks/:id", zValidator("query", ProfileQuery), async (c) => {
        const deck = await getDeck(db, c.req.param("id"));

        if (!deck) return c.json({ error: "not found" }, 404);

        const query = c.req.valid("query");
        const profile = Profile.safeParse(query.profile);

        if (deck.state === "ready" && profile.success && query.preview !== "1") {
          await recordProfileView(db, deck.id, profile.data);
        }

        const slides =
          deck.state === "ready" ? releasedSlides(deck, await deckElements(db, deck.id)) : [];

        return c.json(
          {
            deck: {
              id: deck.id,
              title: deck.title,
              course: deck.course,
              ready: deck.state === "ready",
              demo: deck.mode === "fixture",
            },
            slides,
          },
          200,
        );
      })
      .post(
        "/api/student/decks/:id/elements/:elementId/report",
        zValidator("json", StudentReportInput),
        async (c) => {
          const deckId = c.req.param("id");
          const el = await getElement(db, c.req.param("elementId"));

          // Release gate: only accepted items can be reported, so held or rejected items cannot be probed.
          if (!el || el.deckId !== deckId || el.status !== "accepted") {
            return c.json({ error: "not found" }, 404);
          }

          const report = await createStudentReport(db, deckId, el.id, c.req.valid("json"));

          return c.json({ report }, 201);
        },
      )
      .get("/api/student/decks/:id/export", zValidator("query", ExportQuery), async (c) => {
        const deck = await getDeck(db, c.req.param("id"));

        if (!deck || deck.state !== "ready") return c.json({ error: "not found" }, 404);

        const slides = releasedSlides(deck, await deckElements(db, deck.id));

        if (!hasReleasedContent(slides)) return c.json({ error: "not found" }, 404);

        const { format, profile } = c.req.valid("query");
        const filename = safeFilename(deck.title, format);

        const body =
          format === "md"
            ? exportMarkdown(deck, slides, profile)
            : exportHtml(deck, slides, profile);

        const contentType =
          format === "md" ? "text/markdown; charset=utf-8" : "text/html; charset=utf-8";

        return c.body(body, 200, {
          "content-type": contentType,
          "content-disposition": `attachment; filename="${filename}"`,
          "cache-control": "no-store",
        });
      })
      // The same release gate as the student API, so a held item's image never leaks.
      .get("/decks/:id/crop/:file{[\\w-]+\\.png}", async (c) => {
        const el = await getElement(db, c.req.param("file").replace(/\.png$/, ""));

        if (!el || el.deckId !== c.req.param("id") || el.status !== "accepted") return c.notFound();

        const png = await store.get(blobKey.crop(el.deckId, el.id));

        return png
          ? c.body(png, 200, {
              "content-type": "image/png",
              "cache-control": "private, max-age=3600",
            })
          : c.notFound();
      })
  );
}
