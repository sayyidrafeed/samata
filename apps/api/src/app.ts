import { join } from "node:path";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { serveStatic } from "@hono/bun";
import { HTTPException } from "hono/http-exception";
import type { Extractor } from "./modules/conversion/extract.ts";
import { deckRoutes } from "./modules/decks/routes.ts";
import { reviewRoutes } from "./modules/review/routes.ts";
import { STUDENT_PATH, studentRoutes } from "./modules/student/routes.ts";
import type { Db } from "./platform/db.ts";
import type { BlobStore } from "./platform/storage.ts";

// The web app (apps/web), built into dist. Its pages are client routes served from one index.html.
const WEB_DIST = join(import.meta.dir, "../../web/dist");

const PAGE = /^\/(|dashboard|materi|decks\/\w+\/(review|student))$/;

async function webPage(status: 200 | 404) {
  const index = Bun.file(join(WEB_DIST, "index.html"));

  if (!(await index.exists()))
    return new Response("The web app is not built. Run bun run build.", { status: 503 });

  return new Response(index, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

export function createApp(db: Db, store: BlobStore, live: Extractor | null) {
  // A shared demo login for the lecturer side (and the model quota behind uploads).
  const lecturerLogin = basicAuth({ username: "samata", password: "samata" });

  return new Hono()
    .use("*", (c, next) =>
      c.req.path === "/healthz" || STUDENT_PATH.test(c.req.path) ? next() : lecturerLogin(c, next),
    )
    .get("/healthz", (c) => c.text("ok"))
    .route("/", deckRoutes(db, store, live))
    .route("/", reviewRoutes(db, store))
    .route("/", studentRoutes(db, store))
    .use("/assets/*", serveStatic({ root: WEB_DIST }))
    .get("/favicon.svg", serveStatic({ root: WEB_DIST }))
    .get("*", (c) =>
      PAGE.test(c.req.path)
        ? webPage(200)
        : c.req.path.startsWith("/api/")
          ? c.notFound()
          : webPage(404),
    )
    .notFound((c) => c.json({ error: "not found" }, 404))
    .onError((error, c) => {
      // The login challenge is thrown as a 401 response; it is not a failure.
      if (error instanceof HTTPException) return error.getResponse();

      console.error(error);

      return c.json({ error: "Something went wrong on the server." }, 500);
    });
}

export type AppType = ReturnType<typeof createApp>;
