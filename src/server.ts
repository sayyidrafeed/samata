import { join } from "node:path";
import { createApp } from "./app.ts";
import { llmExtractor } from "./modules/conversion/extract.ts";
import { modelsFromEnv } from "./modules/conversion/llm.ts";
import { failInterruptedDecks } from "./modules/decks/repository.ts";
import { openDb } from "./platform/db.ts";
import { storeFromEnv } from "./platform/storage.ts";

const dataDir = process.env.DATA_DIR ?? "data";
const models = modelsFromEnv(process.env);
const store = storeFromEnv(process.env, dataDir);
const db = await openDb(process.env.DATABASE_URL ?? join(dataDir, "pg"));

await failInterruptedDecks(db);

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: createApp(db, store, models && llmExtractor(models, process.env)).fetch,
});

console.log(
  `Samata on ${server.url}, models: ${models ? `${models.primary.label}, check ${models.check.label}` : "none (demo mode)"}, blobs: ${store.label}`,
);
