import { join } from "node:path";
import { Hono } from "hono";
import { basicAuth } from "hono/basic-auth";
import { HTTPException } from "hono/http-exception";
import { serveStatic } from "hono/bun";
import type { Extractor } from "./modules/conversion/extract.ts";
import { listDecks } from "./modules/decks/repository.ts";
import { deckRoutes } from "./modules/decks/routes.ts";
import { reviewRoutes } from "./modules/review/routes.ts";
import { STUDENT_PATH, studentRoutes } from "./modules/student/routes.ts";
import type { Db } from "./platform/db.ts";
import { errorPage } from "./platform/html.ts";
import type { BlobStore } from "./platform/storage.ts";

// The React app (apps/web) is built into dist and served under /app while pages move over to it.
const WEB_DIST = join(import.meta.dir, "../../web/dist");

export function createApp(db: Db, store: BlobStore, live: Extractor | null) {
  // A shared demo login for the lecturer side (and the model quota behind uploads).
  const lecturerLogin = basicAuth({ username: "samata", password: "samata" });

  return new Hono()
    .use("*", (c, next) =>
      c.req.path === "/healthz" || STUDENT_PATH.test(c.req.path) ? next() : lecturerLogin(c, next),
    )
    .get("/healthz", (c) => c.text("ok"))
    .get("/api/decks", async (c) => c.json(await listDecks(db)))
    .use(
      "/app/*",
      serveStatic({ root: WEB_DIST, rewriteRequestPath: (p) => p.replace(/^\/app/, "") }),
    )
    .get("/app/*", serveStatic({ path: join(WEB_DIST, "index.html") }))
    .route("/", deckRoutes(db, store, live))
    .route("/", reviewRoutes(db, store))
    .route("/", studentRoutes(db, store))
    .notFound((c) => c.html(errorPage(404, STUDENT_PATH.test(c.req.path) ? "id" : "en"), 404))
    .onError((error, c) => {
      // The login challenge is thrown as a 401 response; it is not a failure.
      if (error instanceof HTTPException) return error.getResponse();

      console.error(error);

      return c.html(errorPage(500, STUDENT_PATH.test(c.req.path) ? "id" : "en"), 500);
    });
}

export type AppType = ReturnType<typeof createApp>;
