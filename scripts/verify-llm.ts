// Live check of the configured models on the sample deck, through the production pipeline.
// Spends model quota, so it is not part of `verify` or the git hooks. Usage: bun run verify:llm
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deckElements, getDeck } from "../src/modules/decks/repository.ts";
import { openDb } from "../src/platform/db.ts";
import { llmExtractor, sampleDeckPdf } from "../src/modules/conversion/extract.ts";
import { modelsFromEnv } from "../src/modules/conversion/llm.ts";
import { ingest } from "../src/modules/conversion/pipeline.ts";
import { fsStore } from "../src/platform/storage.ts";

const models = modelsFromEnv(process.env);

if (!models)
  throw new Error(
    "Set NETRA_API_KEY or GEMINI_API_KEY (and optionally LLM_MODEL, LLM_CHECK_MODEL).",
  );

const dir = await mkdtemp(join(tmpdir(), "samata-llm-"));
const db = await openDb(join(dir, "pg"));
const started = performance.now();

const { deck, done } = await ingest(
  db,
  fsStore(join(dir, "blobs")),
  sampleDeckPdf,
  { title: "Penyajian Data: Tabel dan Grafik", course: "Statistika Dasar" },
  llmExtractor(models, process.env),
);

await done;

const settled = await getDeck(db, deck.id);

if (settled?.state !== "ready") throw new Error(`Conversion did not finish: ${settled?.error}`);

const seconds = ((performance.now() - started) / 1000).toFixed(1);

const elements = await deckElements(db, deck.id);

console.log(`${deck.model}: ${deck.pageCount} pages, ${elements.length} elements in ${seconds}s`);

for (const el of elements) {
  const flags = el.checks.map((c) => `${c.code}: ${c.message}`).join(" | ");
  console.log(
    `p${el.page} #${el.ord} ${el.content.kind.padEnd(9)} bbox ${JSON.stringify(el.bbox)}${flags ? `  FLAG ${flags}` : ""}`,
  );
}

console.log(`Crops for a visual bbox check: ${join(dir, "blobs", "decks", deck.id, "crop")}`);
