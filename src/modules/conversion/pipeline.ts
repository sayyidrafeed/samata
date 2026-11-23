import { $ } from "bun";
import { mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPage } from "./checks.ts";
import type { Db } from "../../platform/db.ts";
import { createDeck, failDeck, finishDeck } from "../decks/repository.ts";
import type { BBox, Deck } from "../../shared/domain.ts";
import { fixtureExtractor, fixtureFor, type Extractor } from "./extract.ts";
import type { BlobStore } from "../../platform/storage.ts";

const DPI = 144;

export const blobKey = {
  source: (deckId: string) => `decks/${deckId}/source.pdf`,
  page: (deckId: string, page: number) => `decks/${deckId}/page-${page}.png`,
  crop: (deckId: string, elementId: string) => `decks/${deckId}/crop/${elementId}.png`,
};

async function pageCount(pdf: string) {
  const info = await $`pdfinfo ${pdf}`.text();

  return Number(/^Pages:\s+(\d+)/m.exec(info)![1]);
}

async function pageSizePx(pdf: string, page: number) {
  const info = await $`pdfinfo -f ${page} -l ${page} ${pdf}`.text();
  const [, w, h] = /size:\s+([\d.]+) x ([\d.]+) pts/.exec(info)!;

  return { w: (Number(w) / 72) * DPI, h: (Number(h) / 72) * DPI };
}

async function renderPng(
  pdf: string,
  page: number,
  outBase: string,
  crop?: { x: number; y: number; w: number; h: number },
) {
  const area = crop ? ["-x", crop.x, "-y", crop.y, "-W", crop.w, "-H", crop.h] : [];
  await $`pdftoppm -f ${page} -l ${page} -r ${DPI} -png -singlefile ${area} ${pdf} ${outBase}`.quiet();

  return `${outBase}.png`;
}

export const NO_MODEL =
  "No model is configured (set NETRA_API_KEY or GEMINI_API_KEY), so only the bundled sample deck can be converted.";

// A live model when one is configured; otherwise only decks with a bundled stand-in can be converted.
export async function chooseExtractor(
  pdf: string,
  live: Extractor | null,
): Promise<Extractor | null> {
  if (live) return live;

  const fixture = await fixtureFor(pdf);

  return fixture && fixtureExtractor(fixture.dir);
}

const putFile = async (store: BlobStore, key: string, path: string, type: string) =>
  store.put(key, await Bun.file(path).bytes(), type);

// Records the deck at once and converts it in the background, so the upload request returns before
// any proxy or server idle timeout; `done` settles when the deck is ready or marked failed.
export async function ingest(
  db: Db,
  store: BlobStore,
  pdf: string,
  meta: { title: string; course: string },
  extractor: Extractor,
): Promise<{ deck: Deck; done: Promise<void> }> {
  const deck: Deck = {
    id: randomUUID().slice(0, 8),
    ...meta,
    pageCount: await pageCount(pdf),
    mode: extractor.mode,
    model: extractor.model,
    state: "processing",
    error: null,
  };

  await createDeck(db, deck);

  const done = convertOrFail(db, store, pdf, deck, extractor);

  return { deck, done };
}

async function convertOrFail(
  db: Db,
  store: BlobStore,
  pdf: string,
  deck: Deck,
  extractor: Extractor,
) {
  try {
    await convert(db, store, pdf, deck, extractor);
  } catch (error) {
    console.error(`deck ${deck.id} failed:`, error);

    try {
      await failDeck(db, deck.id, "Conversion failed. Upload the deck again or try another file.");
    } catch (recordError) {
      console.error(`deck ${deck.id}: could not record the failure:`, recordError);
    }
  }
}

async function convert(db: Db, store: BlobStore, pdf: string, deck: Deck, extractor: Extractor) {
  const work = await mkdtemp(join(tmpdir(), `samata-${deck.id}-`));

  try {
    await putFile(store, blobKey.source(deck.id), pdf, "application/pdf");
    const elements = [];

    for (let page = 1; page <= deck.pageCount; page++) {
      const png = await renderPng(pdf, page, join(work, `page-${page}`));
      await putFile(store, blobKey.page(deck.id, page), png, "image/png");
      const text = await $`pdftotext -f ${page} -l ${page} -layout ${pdf} -`.text();

      const [primary, secondary] = await Promise.all([
        extractor.extract({ number: page, png, text }, "primary"),
        extractor.extract({ number: page, png, text }, "secondary"),
      ]);

      const checks = checkPage({ text, number: page }, primary, secondary);
      const size = await pageSizePx(pdf, page);

      for (const [ord, el] of primary.entries()) {
        const id = `${deck.id}-${page}-${ord}`;
        const crop = await renderPng(pdf, page, join(work, id), cropBox(el.bbox, size));
        await putFile(store, blobKey.crop(deck.id, id), crop, "image/png");
        elements.push({ id, page, ord, bbox: el.bbox, content: el.content, checks: checks[ord]! });
      }
    }

    await finishDeck(db, deck.id, elements);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

// A little padding so the lecturer sees the element in context.
function cropBox([ymin, xmin, ymax, xmax]: BBox, size: { w: number; h: number }) {
  const pad = 12;
  const x = Math.max(0, Math.floor((xmin! / 1000) * size.w) - pad);
  const y = Math.max(0, Math.floor((ymin! / 1000) * size.h) - pad);
  const w = Math.min(size.w - x, Math.ceil(((xmax! - xmin!) / 1000) * size.w) + 2 * pad);
  const h = Math.min(size.h - y, Math.ceil(((ymax! - ymin!) / 1000) * size.h) + 2 * pad);

  return { x, y, w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) };
}
